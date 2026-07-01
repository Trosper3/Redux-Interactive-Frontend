// J.2 browser fast-loop — synchronous Edmonds-Karp max-flow in TypeScript.
// Used for instant visual feedback on pipe drag; Python slow-loop provides
// authoritative exact results in the background.

import type { WaterNetwork, WaterStepFrame } from '../../types/WaterNetwork';

// Adjacency list edge (residual graph representation).
interface REdge {
  to: string;
  cap: number;
  flow: number;
  rev: number; // index of reverse edge in adj[to]
}

function addEdge(adj: Map<string, REdge[]>, u: string, v: string, cap: number) {
  const au = adj.get(u)!;
  const av = adj.get(v)!;
  au.push({ to: v, cap, flow: 0, rev: av.length });
  av.push({ to: u, cap: 0, flow: 0, rev: au.length - 1 });
}

// BFS augmenting path; returns parent map or null if no path.
function bfsPath(
  adj: Map<string, REdge[]>,
  src: string,
  snk: string,
): Map<string, { from: string; idx: number }> | null {
  const parent = new Map<string, { from: string; idx: number }>();
  const visited = new Set([src]);
  const queue = [src];
  while (queue.length > 0) {
    const u = queue.shift()!;
    for (let i = 0; i < adj.get(u)!.length; i++) {
      const e = adj.get(u)![i];
      if (!visited.has(e.to) && e.cap - e.flow > 0) {
        visited.add(e.to);
        parent.set(e.to, { from: u, idx: i });
        if (e.to === snk) return parent;
        queue.push(e.to);
      }
    }
  }
  return null;
}

function edmondsKarp(adj: Map<string, REdge[]>, src: string, snk: string): number {
  let totalFlow = 0;
  let parent: ReturnType<typeof bfsPath>;
  while ((parent = bfsPath(adj, src, snk)) !== null) {
    // bottleneck
    let aug = Infinity;
    let v = snk;
    while (v !== src) {
      const { from, idx } = parent.get(v)!;
      aug = Math.min(aug, adj.get(from)![idx].cap - adj.get(from)![idx].flow);
      v = from;
    }
    // augment
    v = snk;
    while (v !== src) {
      const { from, idx } = parent.get(v)!;
      adj.get(from)![idx].flow += aug;
      adj.get(v)![adj.get(from)![idx].rev].flow -= aug;
      v = from;
    }
    totalFlow += aug;
  }
  return totalFlow;
}

// S-side = all nodes reachable from src on residual after max-flow.
function sourceSideBFS(adj: Map<string, REdge[]>, src: string): Set<string> {
  const side = new Set([src]);
  const q = [src];
  while (q.length > 0) {
    const u = q.shift()!;
    for (const e of adj.get(u)!) {
      if (!side.has(e.to) && e.cap - e.flow > 0) {
        side.add(e.to);
        q.push(e.to);
      }
    }
  }
  return side;
}

export function runTSMaxFlow(network: WaterNetwork): WaterStepFrame[] {
  const VSINK = '__ts_sink__';

  // Initialise adjacency list for every real node + virtual sink.
  const adj = new Map<string, REdge[]>();
  for (const n of network.nodes) adj.set(n.id, []);
  adj.set(VSINK, []);

  for (const p of network.pipes) {
    if (!adj.has(p.from)) adj.set(p.from, []);
    if (!adj.has(p.to))   adj.set(p.to, []);
    addEdge(adj, p.from, p.to, p.capacity);
  }
  // Farm → virtual super-sink edges (mirrors backend adapter).
  for (const f of network.farms) {
    if (!adj.has(f.nodeId)) adj.set(f.nodeId, []);
    addEdge(adj, f.nodeId, VSINK, f.demand);
  }

  const maxFlow = edmondsKarp(adj, network.source, VSINK);
  const sSide   = sourceSideBFS(adj, network.source);

  // Cut edges (S→T where S-side node → T-side node, positive capacity).
  const universalEdges: Array<{ from: string; to: string; weight: number }> = [];
  for (const u of sSide) {
    if (u === VSINK) continue;
    for (const e of adj.get(u)!) {
      if (e.to !== VSINK && !sSide.has(e.to) && e.cap > 0) {
        universalEdges.push({ from: u, to: e.to, weight: e.cap });
      }
    }
  }

  // Edge flows for residual hover (skip virtual sink edges).
  const edgeFlows: Record<string, number> = {};
  for (const [u, edges] of adj) {
    if (u === VSINK) continue;
    for (const e of edges) {
      if (e.to !== VSINK && e.cap > 0 && e.flow > 0) {
        edgeFlows[`${u}→${e.to}`] = e.flow;
      }
    }
  }

  const realNodes   = network.nodes.map(n => n.id);
  const sourceSideArr = realNodes.filter(id => sSide.has(id));
  const sinkSideArr   = realNodes.filter(id => !sSide.has(id));

  return [{
    action: `[fast] Max-flow = ${maxFlow} — exact solve loading…`,
    metrics: { max_flow: maxFlow, cut_capacity: maxFlow, quality: 'heuristic' },
    state: {
      nodes: realNodes,
      edges: network.pipes.map(p => ({ source: p.from, target: p.to, weight: p.capacity })),
      activeNodes: sourceSideArr,
      activeEdges: [],
      phase:       'result',
      isTerminal:  true,
      isAccepted:  true,
      sourceSide:  sourceSideArr,
      sinkSide:    sinkSideArr,
      universalEdges,
      edgeFlows,
      cutCapacity: maxFlow,
      slackUp:     null,
      nextBottleneck: null,
    },
  }];
}

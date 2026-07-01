import React, { useRef, useState, useCallback } from 'react';
import {
  Box, Paper, Button, Typography, CircularProgress, Alert,
  TextField, MenuItem, Select, FormControl, InputLabel, Divider,
  Chip,
} from '@mui/material';
import TopBanner from '../components/TopBanner';

// ─── Types ─────────────────────────────────────────────────────────────────────

type AlgorithmMode = 'standard' | 'dual-bfs';

interface FlowNode {
  id: string;
  name: string;
  x: number;
  y: number;
  role: 'source' | 'sink' | 'normal';
}

interface FlowEdge {
  id: string;
  source: string;
  target: string;
  weight: number;
  curvature: number;
}

interface FlowGraph {
  nodes: FlowNode[];
  edges: FlowEdge[];
}

interface StandardSolution {
  kind: 'standard';
  sSide: Set<string>;
  cutEdges: Array<{ from: string; to: string; weight: number }>;
  cutCapacity: number;
}

interface DualSolution {
  kind: 'dual-bfs';
  sourceSide: Set<string>;
  sinkSide: Set<string>;
  sourceCutEdges: Array<{ from: string; to: string; weight: number }>;
  sinkCutEdges: Array<{ from: string; to: string; weight: number }>;
  universalEdges: Array<{ from: string; to: string; weight: number }>;
  cutCapacity: number;
}

type SolutionData = StandardSolution | DualSolution;

interface StepFrame {
  action: string;
  metrics: Record<string, unknown>;
  state: Record<string, unknown>;
}

// ─── Default graph — parallel paths that reveal the "shifting bottleneck" ──────
// s(1)→a(2) cap 5, s(1)→b(3) cap 5, a(2)→t(4) cap 5, b(3)→t(4) cap 5
// Standard cut: either {1→2,1→3} or {2→4,3→4}; dual-BFS shows no universal edge.

const DEFAULT_GRAPH: FlowGraph = {
  nodes: [
    { id: 'n1', name: '1', x: 130, y: 240, role: 'source' },
    { id: 'n2', name: '2', x: 380, y: 110, role: 'normal' },
    { id: 'n3', name: '3', x: 380, y: 370, role: 'normal' },
    { id: 'n4', name: '4', x: 630, y: 240, role: 'sink'   },
  ],
  edges: [
    { id: 'e1', source: 'n1', target: 'n2', weight: 5, curvature: 0 },
    { id: 'e2', source: 'n1', target: 'n3', weight: 5, curvature: 0 },
    { id: 'e3', source: 'n2', target: 'n4', weight: 5, curvature: 0 },
    { id: 'e4', source: 'n3', target: 'n4', weight: 5, curvature: 0 },
  ],
};

// ─── Geometry ─────────────────────────────────────────────────────────────────

const R = 28;

function dist(ax: number, ay: number, bx: number, by: number) {
  return Math.sqrt((bx - ax) ** 2 + (by - ay) ** 2);
}

function edgeGeo(
  src: { x: number; y: number; id?: string },
  tgt: { x: number; y: number; id?: string },
  curv: number,
) {
  if (src.id !== undefined && src.id === tgt.id) {
    const cx = src.x, cy = src.y;
    const sx = cx - R * 0.55, sy = cy - R * 0.84;
    const ex = cx + R * 0.55, ey = cy - R * 0.84;
    const c1x = cx - R * 1.5, c1y = cy - R * 3.0;
    const c2x = cx + R * 1.5, c2y = cy - R * 3.0;
    return {
      path: `M ${sx} ${sy} C ${c1x} ${c1y} ${c2x} ${c2y} ${ex} ${ey}`,
      labelX: cx, labelY: cy - R * 1.4,
      handleX: cx, handleY: cy - R * 2.0,
    };
  }

  const dx = tgt.x - src.x, dy = tgt.y - src.y;
  const d = dist(src.x, src.y, tgt.x, tgt.y) || 1;
  const ux = dx / d, uy = dy / d;
  const px = -uy, py = ux;

  if (Math.abs(curv) < 0.005) {
    const sx = src.x + ux * R, sy = src.y + uy * R;
    const ex = tgt.x - ux * R, ey = tgt.y - uy * R;
    return {
      path: `M ${sx} ${sy} L ${ex} ${ey}`,
      labelX: (sx + ex) / 2, labelY: (sy + ey) / 2,
      handleX: (sx + ex) / 2, handleY: (sy + ey) / 2,
    };
  }

  const midX = (src.x + tgt.x) / 2, midY = (src.y + tgt.y) / 2;
  const cpX = midX + px * curv * d, cpY = midY + py * curv * d;
  const stDx = cpX - src.x, stDy = cpY - src.y;
  const stLen = Math.sqrt(stDx * stDx + stDy * stDy) || 1;
  const sx = src.x + (stDx / stLen) * R, sy = src.y + (stDy / stLen) * R;
  const etDx = tgt.x - cpX, etDy = tgt.y - cpY;
  const etLen = Math.sqrt(etDx * etDx + etDy * etDy) || 1;
  const ex = tgt.x - (etDx / etLen) * R, ey = tgt.y - (etDy / etLen) * R;
  const hX = 0.25 * sx + 0.5 * cpX + 0.25 * ex;
  const hY = 0.25 * sy + 0.5 * cpY + 0.25 * ey;
  return {
    path: `M ${sx} ${sy} Q ${cpX} ${cpY} ${ex} ${ey}`,
    labelX: hX, labelY: hY,
    handleX: hX, handleY: hY,
  };
}

// ─── Instance builder ─────────────────────────────────────────────────────────

function buildApiPayload(graph: FlowGraph, algorithm: AlgorithmMode) {
  const srcNode = graph.nodes.find(n => n.role === 'source');
  const snkNode = graph.nodes.find(n => n.role === 'sink');
  if (!srcNode || !snkNode) return null;

  const nmap = Object.fromEntries(graph.nodes.map(n => [n.id, n.name]));
  return {
    problem_id: 'min-st-cut-dual',
    inputs: {
      nodes: graph.nodes.map(n => n.name),
      edges: graph.edges.map(e => ({ from: nmap[e.source], to: nmap[e.target], weight: e.weight })),
      source: srcNode.name,
      sink: snkNode.name,
      algorithm,
    },
  };
}

// ─── Solution parser ──────────────────────────────────────────────────────────

function parseSteps(steps: StepFrame[], algorithm: AlgorithmMode): SolutionData | null {
  if (!steps.length) return null;
  const last = steps[steps.length - 1].state as any;

  if (algorithm === 'standard') {
    const sSide = new Set<string>((last.sourceSide as string[]) ?? []);
    const cutEdges: Array<{ from: string; to: string; weight: number }> =
      (last.sourceCutEdges as any[]) ?? [];
    return {
      kind: 'standard',
      sSide,
      cutEdges,
      cutCapacity: (last.cutCapacity as number) ?? 0,
    };
  } else {
    const sourceSide = new Set<string>((last.sourceSide as string[]) ?? []);
    const sinkSide = new Set<string>((last.sinkSide as string[]) ?? []);
    return {
      kind: 'dual-bfs',
      sourceSide,
      sinkSide,
      sourceCutEdges: (last.sourceCutEdges as any[]) ?? [],
      sinkCutEdges: (last.sinkCutEdges as any[]) ?? [],
      universalEdges: (last.universalEdges as any[]) ?? [],
      cutCapacity: (last.cutCapacity as number) ?? 0,
    };
  }
}

// ─── Legend helpers ───────────────────────────────────────────────────────────

const LegendDot: React.FC<{ color: string; border: string; label: string; textColor: string }> = ({
  color, border, label, textColor,
}) => (
  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.6 }}>
    <Box sx={{ width: 12, height: 12, borderRadius: '50%', bgcolor: color, border: `2px solid ${border}`, flexShrink: 0 }} />
    <Typography variant="caption" sx={{ color: textColor, lineHeight: 1 }}>{label}</Typography>
  </Box>
);

const LegendLine: React.FC<{ color: string; dash?: boolean; label: string; bold?: boolean }> = ({
  color, dash, label, bold,
}) => (
  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.6 }}>
    <svg width={22} height={10} style={{ flexShrink: 0 }}>
      <line
        x1={1} y1={5} x2={21} y2={5}
        stroke={color} strokeWidth={bold ? 3 : 2}
        strokeDasharray={dash ? '5 3' : undefined}
      />
    </svg>
    <Typography variant="caption" sx={{ color, lineHeight: 1, fontWeight: bold ? 700 : 400 }}>{label}</Typography>
  </Box>
);

// ─── Canvas ────────────────────────────────────────────────────────────────────

type MenuState =
  | null
  | { kind: 'createNode'; cx: number; cy: number; svgX: number; svgY: number }
  | { kind: 'editNode';   nodeId: string; cx: number; cy: number }
  | { kind: 'editEdge';   edgeId: string; cx: number; cy: number }
  | { kind: 'createEdge'; srcId: string; tgtId: string; cx: number; cy: number };

type DragState =
  | { kind: 'none' }
  | { kind: 'moveNode';   id: string; ox: number; oy: number }
  | { kind: 'createEdge'; srcId: string; x: number; y: number }
  | { kind: 'adjustEdge'; id: string };

interface FlowCanvasProps {
  graph: FlowGraph;
  onChange: (g: FlowGraph) => void;
  solution: SolutionData | null;
  height?: number;
}

const FlowCanvas: React.FC<FlowCanvasProps> = ({
  graph, onChange, solution, height = 480,
}) => {
  const svgRef = useRef<SVGSVGElement>(null);
  const [menu, setMenu]           = useState<MenuState>(null);
  const [drag, setDrag]           = useState<DragState>({ kind: 'none' });
  const [rubber, setRubber]       = useState<{ x: number; y: number } | null>(null);
  const [menuName, setMenuName]   = useState('');
  const [menuRole, setMenuRole]   = useState<'source' | 'sink' | 'normal'>('normal');
  const [menuWeight, setMenuWeight] = useState('');
  const [menuError, setMenuError] = useState('');

  const nmap = Object.fromEntries(graph.nodes.map(n => [n.id, n]));

  const effectiveCurvature = useCallback((ed: FlowEdge): number => {
    if (Math.abs(ed.curvature) >= 0.005 || ed.source === ed.target) return ed.curvature;
    return graph.edges.some(e2 => e2.source === ed.target && e2.target === ed.source) ? 0.18 : 0;
  }, [graph.edges]);

  const svgXY = (e: React.MouseEvent) => {
    const r = svgRef.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  const closeMenu = () => { setMenu(null); setMenuError(''); };

  const onMouseDown = useCallback((e: React.MouseEvent<SVGSVGElement>) => {
    if (e.button !== 0) return;
    if (menu) { closeMenu(); return; }
    const { x, y } = svgXY(e);

    for (const n of graph.nodes) {
      const r2 = dist(x, y, n.x, n.y);
      if (r2 <= R) {
        e.preventDefault();
        if (r2 <= R * 0.65) {
          setDrag({ kind: 'moveNode', id: n.id, ox: x - n.x, oy: y - n.y });
        } else {
          setDrag({ kind: 'createEdge', srcId: n.id, x, y });
          setRubber({ x, y });
        }
        return;
      }
    }

    for (const ed of graph.edges) {
      const s = nmap[ed.source], t = nmap[ed.target];
      if (!s || !t) continue;
      if (dist(x, y, edgeGeo(s, t, effectiveCurvature(ed)).handleX,
                      edgeGeo(s, t, effectiveCurvature(ed)).handleY) <= 10) {
        e.preventDefault();
        setDrag({ kind: 'adjustEdge', id: ed.id });
        return;
      }
    }
  }, [graph, menu, nmap, effectiveCurvature]);

  const onMouseMove = useCallback((e: React.MouseEvent<SVGSVGElement>) => {
    const { x, y } = svgXY(e);
    if (drag.kind === 'moveNode') {
      onChange({ ...graph, nodes: graph.nodes.map(n => n.id === drag.id ? { ...n, x: x - drag.ox, y: y - drag.oy } : n) });
    } else if (drag.kind === 'createEdge') {
      setRubber({ x, y });
    } else if (drag.kind === 'adjustEdge') {
      const ed = graph.edges.find(e2 => e2.id === drag.id);
      if (!ed) return;
      const s = nmap[ed.source], t = nmap[ed.target];
      if (!s || !t || s.id === t.id) return;
      const dx = t.x - s.x, dy = t.y - s.y;
      const d = dist(s.x, s.y, t.x, t.y) || 1;
      const ux = dx / d, uy = dy / d;
      const px2 = -uy, py2 = ux;
      const sx = s.x + ux * R, sy = s.y + uy * R;
      const ex2 = t.x - ux * R, ey2 = t.y - uy * R;
      const cpX = 2 * x - (sx + ex2) / 2;
      const cpY = 2 * y - (sy + ey2) / 2;
      const curvature = ((cpX - (s.x + t.x) / 2) * px2 + (cpY - (s.y + t.y) / 2) * py2) / d;
      onChange({ ...graph, edges: graph.edges.map(e2 => e2.id === drag.id ? { ...e2, curvature } : e2) });
    }
  }, [drag, graph, onChange, nmap]);

  const onMouseUp = useCallback((e: React.MouseEvent<SVGSVGElement>) => {
    if (drag.kind === 'createEdge') {
      const { x, y } = svgXY(e);
      const tgt = graph.nodes.find(n => dist(x, y, n.x, n.y) <= R);
      if (tgt) {
        setMenu({ kind: 'createEdge', srcId: drag.srcId, tgtId: tgt.id, cx: e.clientX, cy: e.clientY });
        setMenuWeight('');
        setMenuError('');
      }
      setRubber(null);
    }
    if (drag.kind !== 'none') setDrag({ kind: 'none' });
  }, [drag, graph]);

  const onContextMenu = useCallback((e: React.MouseEvent<SVGSVGElement>) => {
    e.preventDefault();
    const { x, y } = svgXY(e);

    const node = graph.nodes.find(n => dist(x, y, n.x, n.y) <= R);
    if (node) {
      setMenu({ kind: 'editNode', nodeId: node.id, cx: e.clientX, cy: e.clientY });
      setMenuName(node.name);
      setMenuRole(node.role);
      return;
    }

    for (const ed of graph.edges) {
      const s = nmap[ed.source], t = nmap[ed.target];
      if (!s || !t) continue;
      const { handleX, handleY } = edgeGeo(s, t, effectiveCurvature(ed));
      if (dist(x, y, handleX, handleY) <= 18) {
        setMenu({ kind: 'editEdge', edgeId: ed.id, cx: e.clientX, cy: e.clientY });
        setMenuWeight(String(ed.weight));
        setMenuError('');
        return;
      }
    }

    setMenu({ kind: 'createNode', cx: e.clientX, cy: e.clientY, svgX: x, svgY: y });
    setMenuName('');
    setMenuRole('normal');
    setMenuError('');
  }, [graph, nmap, effectiveCurvature]);

  // ── CRUD ───────────────────────────────────────────────────────────────────

  const doCreateNode = () => {
    if (menu?.kind !== 'createNode') return;
    const name = menuName.trim();
    if (!name) { setMenuError('Name is required'); return; }
    if (graph.nodes.some(n => n.name === name)) { setMenuError('Name already used'); return; }
    const id = `n${Date.now()}`;
    let nodes = [...graph.nodes];
    if (menuRole === 'source') nodes = nodes.map(n => n.role === 'source' ? { ...n, role: 'normal' as const } : n);
    if (menuRole === 'sink')   nodes = nodes.map(n => n.role === 'sink'   ? { ...n, role: 'normal' as const } : n);
    onChange({ ...graph, nodes: [...nodes, { id, name, x: menu.svgX, y: menu.svgY, role: menuRole }] });
    closeMenu();
  };

  const doUpdateNode = () => {
    if (menu?.kind !== 'editNode') return;
    const name = menuName.trim();
    if (!name) { setMenuError('Name is required'); return; }
    if (graph.nodes.some(n => n.id !== menu.nodeId && n.name === name)) { setMenuError('Name already used'); return; }
    let nodes = graph.nodes.map(n => n.id === menu.nodeId ? { ...n, name, role: menuRole } : n);
    if (menuRole === 'source') nodes = nodes.map(n => n.id !== menu.nodeId && n.role === 'source' ? { ...n, role: 'normal' as const } : n);
    if (menuRole === 'sink')   nodes = nodes.map(n => n.id !== menu.nodeId && n.role === 'sink'   ? { ...n, role: 'normal' as const } : n);
    onChange({ ...graph, nodes });
    closeMenu();
  };

  const doDeleteNode = () => {
    if (menu?.kind !== 'editNode') return;
    const { nodeId } = menu;
    onChange({
      ...graph,
      nodes: graph.nodes.filter(n => n.id !== nodeId),
      edges: graph.edges.filter(e => e.source !== nodeId && e.target !== nodeId),
    });
    closeMenu();
  };

  const doCreateEdge = () => {
    if (menu?.kind !== 'createEdge') return;
    const w = parseInt(menuWeight, 10);
    if (!menuWeight.trim() || isNaN(w) || w <= 0) { setMenuError('Enter a positive integer capacity'); return; }
    onChange({ ...graph, edges: [...graph.edges, { id: `e${Date.now()}`, source: menu.srcId, target: menu.tgtId, weight: w, curvature: 0 }] });
    closeMenu();
  };

  const doUpdateEdge = () => {
    if (menu?.kind !== 'editEdge') return;
    const w = parseInt(menuWeight, 10);
    if (!menuWeight.trim() || isNaN(w) || w <= 0) { setMenuError('Enter a positive integer capacity'); return; }
    onChange({ ...graph, edges: graph.edges.map(e => e.id === menu.edgeId ? { ...e, weight: w } : e) });
    closeMenu();
  };

  const doDeleteEdge = () => {
    if (menu?.kind !== 'editEdge') return;
    onChange({ ...graph, edges: graph.edges.filter(e => e.id !== menu.edgeId) });
    closeMenu();
  };

  // ── Edge / node classification helpers ─────────────────────────────────────

  type EdgeKind = 'source-cut' | 'sink-cut' | 'universal' | 'dimmed' | 'normal';

  const classifyEdge = (ed: FlowEdge): EdgeKind => {
    if (!solution) return 'normal';
    const srcName = nmap[ed.source]?.name;
    const tgtName = nmap[ed.target]?.name;
    if (!srcName || !tgtName) return 'normal';

    if (solution.kind === 'standard') {
      const inCut = solution.sSide.has(srcName) && !solution.sSide.has(tgtName);
      return inCut ? 'source-cut' : 'dimmed';
    }

    // dual-bfs
    const inSource = solution.sourceSide.has(srcName) && !solution.sourceSide.has(tgtName);
    const inSink   = solution.sinkSide.has(srcName)   && !solution.sinkSide.has(tgtName);

    if (inSource && inSink) return 'universal';
    if (inSource) return 'source-cut';
    if (inSink)   return 'sink-cut';
    return 'dimmed';
  };

  // Node zone for dual-bfs:
  //   "source-zone" = in R_s (source BFS reachable)
  //   "middle-zone" = NOT in R_s but in V\R_t (sink-side S)
  //   "sink-zone"   = in R_t (reachable to sink)
  const nodeColors = (n: FlowNode) => {
    if (!solution) {
      if (n.role === 'source') return { fill: '#0f766e', stroke: '#2dd4bf' };
      if (n.role === 'sink')   return { fill: '#6d28d9', stroke: '#a78bfa' };
      return { fill: '#374151', stroke: '#6b7280' };
    }

    const name = n.name;

    if (solution.kind === 'standard') {
      return solution.sSide.has(name)
        ? { fill: '#b45309', stroke: '#f59e0b' }
        : { fill: '#1f2937', stroke: '#374151' };
    }

    // dual-bfs coloring
    const inSourceSide = solution.sourceSide.has(name);
    const inSinkSide   = solution.sinkSide.has(name);

    if (inSourceSide) {
      // In R_s: amber — "source zone"
      return { fill: '#b45309', stroke: '#f59e0b' };
    }
    if (inSinkSide && !inSourceSide) {
      // In V\R_t but not R_s: middle zone — teal
      return { fill: '#0f4c75', stroke: '#2196f3' };
    }
    // In R_t: dim — "sink zone"
    return { fill: '#1f2937', stroke: '#374151' };
  };

  const EDGE_STYLES: Record<EdgeKind, { stroke: string; width: number; dash?: string; marker: string }> = {
    'source-cut': { stroke: '#f59e0b', width: 2.5, dash: '9 5',  marker: 'mstcd-arrow-source' },
    'sink-cut':   { stroke: '#2196f3', width: 2.5, dash: '9 5',  marker: 'mstcd-arrow-sink'   },
    'universal':  { stroke: '#ef4444', width: 3.5, dash: undefined, marker: 'mstcd-arrow-uni' },
    'dimmed':     { stroke: '#374151', width: 1.5, dash: undefined, marker: 'mstcd-arrow-dim'  },
    'normal':     { stroke: '#6b7280', width: 1.5, dash: undefined, marker: 'mstcd-arrow'      },
  };

  return (
    <Box sx={{ position: 'relative', width: '100%' }}>
      <svg
        ref={svgRef}
        width="100%"
        height={height}
        style={{ display: 'block', cursor: 'crosshair', background: '#0d1117', borderRadius: 8 }}
        onMouseDown={onMouseDown}
        onMouseMove={onMouseMove}
        onMouseUp={onMouseUp}
        onContextMenu={onContextMenu}
      >
        <defs>
          {(['mstcd-arrow','mstcd-arrow-source','mstcd-arrow-sink','mstcd-arrow-uni','mstcd-arrow-dim'] as const).map(id => {
            const colors: Record<string, string> = {
              'mstcd-arrow':        '#6b7280',
              'mstcd-arrow-source': '#f59e0b',
              'mstcd-arrow-sink':   '#2196f3',
              'mstcd-arrow-uni':    '#ef4444',
              'mstcd-arrow-dim':    '#374151',
            };
            return (
              <marker key={id} id={id} markerWidth="8" markerHeight="8" refX="8" refY="3" orient="auto">
                <path d="M0,0 L0,6 L8,3 z" fill={colors[id]} />
              </marker>
            );
          })}
          <marker id="mstcd-arrow-preview" markerWidth="8" markerHeight="8" refX="8" refY="3" orient="auto">
            <path d="M0,0 L0,6 L8,3 z" fill="#4b5563" />
          </marker>
        </defs>

        {/* Rubber-band preview */}
        {drag.kind === 'createEdge' && rubber && (() => {
          const src = nmap[drag.srcId];
          if (!src) return null;
          const dx = rubber.x - src.x, dy = rubber.y - src.y;
          const d = Math.sqrt(dx * dx + dy * dy) || 1;
          return (
            <line
              x1={src.x + dx / d * R} y1={src.y + dy / d * R}
              x2={rubber.x} y2={rubber.y}
              stroke="#4b5563" strokeWidth={1.5} strokeDasharray="6 4"
              markerEnd="url(#mstcd-arrow-preview)"
            />
          );
        })()}

        {/* Edges */}
        {graph.edges.map(ed => {
          const s = nmap[ed.source], t = nmap[ed.target];
          if (!s || !t) return null;
          const curv = effectiveCurvature(ed);
          const { path, labelX, labelY, handleX, handleY } = edgeGeo(s, t, curv);
          const kind = classifyEdge(ed);
          const style = EDGE_STYLES[kind];

          return (
            <g key={ed.id}>
              <path
                d={path} fill="none"
                stroke={style.stroke}
                strokeWidth={style.width}
                strokeDasharray={style.dash}
                markerEnd={`url(#${style.marker})`}
              />
              <circle cx={handleX} cy={handleY} r={8} fill="transparent" style={{ cursor: 'grab' }} />
              <rect
                x={labelX - 14} y={labelY - 11} width={28} height={22} rx={5}
                fill="#161b22"
                stroke={style.stroke}
                strokeWidth={kind === 'dimmed' ? 0.5 : 1}
              />
              <text
                x={labelX} y={labelY + 5}
                textAnchor="middle" fontSize={11} fontWeight={600}
                fill={kind === 'dimmed' ? '#4b5563' : style.stroke}
              >
                {ed.weight}
              </text>
            </g>
          );
        })}

        {/* Nodes */}
        {graph.nodes.map(n => {
          const { fill, stroke } = nodeColors(n);
          const isDimmed = solution?.kind === 'standard'
            ? !solution.sSide.has(n.name)
            : solution?.kind === 'dual-bfs'
              ? !solution.sourceSide.has(n.name) && !solution.sinkSide.has(n.name)
              : false;

          return (
            <g key={n.id}>
              <circle cx={n.x} cy={n.y} r={R} fill={fill} stroke={stroke} strokeWidth={2} />
              <text
                x={n.x} y={n.y + 5}
                textAnchor="middle" fontSize={13} fontWeight={700}
                fill={isDimmed ? '#4b5563' : '#ffffff'}
              >
                {n.name}
              </text>
              {/* Role badge (no solution) */}
              {!solution && (n.role === 'source' || n.role === 'sink') && (
                <text
                  x={n.x} y={n.y + R + 14}
                  textAnchor="middle" fontSize={10}
                  fill={n.role === 'source' ? '#2dd4bf' : '#a78bfa'}
                >
                  {n.role}
                </text>
              )}
              {/* Partition badge — standard */}
              {solution?.kind === 'standard' && (
                <text
                  x={n.x} y={n.y + R + 14}
                  textAnchor="middle" fontSize={10}
                  fill={solution.sSide.has(n.name) ? '#fbbf24' : '#4b5563'}
                >
                  {solution.sSide.has(n.name) ? 'S' : 'T'}
                </text>
              )}
              {/* Partition badge — dual-bfs */}
              {solution?.kind === 'dual-bfs' && (() => {
                const inSrc = solution.sourceSide.has(n.name);
                const inSnk = solution.sinkSide.has(n.name);
                const label = inSrc && inSnk ? 'S₁∩S₂' : inSrc ? 'S₁' : inSnk ? 'S₂' : 'T';
                const color = inSrc ? '#fbbf24' : inSnk ? '#60a5fa' : '#4b5563';
                return (
                  <text x={n.x} y={n.y + R + 14} textAnchor="middle" fontSize={9} fill={color}>
                    {label}
                  </text>
                );
              })()}
            </g>
          );
        })}

      </svg>

      {/* Legend — rendered as HTML below the canvas so it never overlaps nodes */}
      {solution && (
        <Box sx={{
          mt: 1, px: 1,
          display: 'flex', flexWrap: 'wrap', gap: 1.5, alignItems: 'center',
        }}>
          {solution.kind === 'standard' && (
            <>
              <LegendDot color="#b45309" border="#f59e0b" label="S-side (source partition)" textColor="#fbbf24" />
              <LegendDot color="#1f2937" border="#374151" label="T-side (sink partition)"   textColor="#6b7280" />
            </>
          )}
          {solution.kind === 'dual-bfs' && (
            <>
              <LegendDot color="#b45309" border="#f59e0b" label="Source BFS S-side (S₁)" textColor="#fbbf24" />
              <LegendDot color="#0f4c75" border="#2196f3" label="Middle zone (S₂ only)"  textColor="#60a5fa" />
              <LegendDot color="#1f2937" border="#374151" label="Sink T-side"             textColor="#6b7280" />
              <LegendLine color="#f59e0b" dash label="Source-side cut" />
              <LegendLine color="#2196f3" dash label="Sink-side cut" />
              {solution.universalEdges.length > 0 && (
                <LegendLine color="#ef4444" label="Universal bottleneck ★" bold />
              )}
            </>
          )}
        </Box>
      )}

      {/* Context menus */}
      {menu && (
        <Paper
          elevation={8}
          onClick={e => e.stopPropagation()}
          sx={{
            position: 'fixed', left: menu.cx + 4, top: menu.cy + 4, zIndex: 1400,
            p: 1.5, minWidth: 210, borderRadius: 2,
            border: '1px solid', borderColor: 'divider',
          }}
        >
          {menu.kind === 'createNode' && (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
              <Typography variant="caption" sx={{ fontWeight: 700, textTransform: 'uppercase', color: 'text.secondary' }}>
                Add Node
              </Typography>
              <TextField size="small" label="Name" value={menuName}
                onChange={e => setMenuName(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && doCreateNode()} autoFocus />
              <FormControl size="small">
                <InputLabel>Role</InputLabel>
                <Select value={menuRole} label="Role" onChange={e => setMenuRole(e.target.value as any)} MenuProps={{ sx: { zIndex: 1500 } }}>
                  <MenuItem value="normal">Normal</MenuItem>
                  <MenuItem value="source">Source (s)</MenuItem>
                  <MenuItem value="sink">Sink (t)</MenuItem>
                </Select>
              </FormControl>
              {menuError && <Typography variant="caption" color="error">{menuError}</Typography>}
              <Button size="small" variant="contained" onClick={doCreateNode}>Add</Button>
            </Box>
          )}

          {menu.kind === 'editNode' && (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
              <Typography variant="caption" sx={{ fontWeight: 700, textTransform: 'uppercase', color: 'text.secondary' }}>
                Edit Node
              </Typography>
              <TextField size="small" label="Name" value={menuName}
                onChange={e => setMenuName(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && doUpdateNode()} autoFocus />
              <FormControl size="small">
                <InputLabel>Role</InputLabel>
                <Select value={menuRole} label="Role" onChange={e => setMenuRole(e.target.value as any)} MenuProps={{ sx: { zIndex: 1500 } }}>
                  <MenuItem value="normal">Normal</MenuItem>
                  <MenuItem value="source">Source (s)</MenuItem>
                  <MenuItem value="sink">Sink (t)</MenuItem>
                </Select>
              </FormControl>
              {menuError && <Typography variant="caption" color="error">{menuError}</Typography>}
              <Box sx={{ display: 'flex', gap: 1 }}>
                <Button size="small" variant="contained" onClick={doUpdateNode} sx={{ flex: 1 }}>Save</Button>
                <Button size="small" variant="outlined" color="error" onClick={doDeleteNode} sx={{ flex: 1 }}>Delete</Button>
              </Box>
            </Box>
          )}

          {(menu.kind === 'createEdge' || menu.kind === 'editEdge') && (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
              <Typography variant="caption" sx={{ fontWeight: 700, textTransform: 'uppercase', color: 'text.secondary' }}>
                {menu.kind === 'createEdge' ? 'Add Edge' : 'Edit Edge'}
              </Typography>
              <TextField size="small" label="Capacity" type="number"
                value={menuWeight}
                onChange={e => setMenuWeight(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter') {
                    if (menu.kind === 'createEdge') doCreateEdge();
                    else doUpdateEdge();
                  }
                }}
                autoFocus />
              {menuError && <Typography variant="caption" color="error">{menuError}</Typography>}
              <Box sx={{ display: 'flex', gap: 1 }}>
                <Button size="small" variant="contained"
                  onClick={menu.kind === 'createEdge' ? doCreateEdge : doUpdateEdge}
                  sx={{ flex: 1 }}>
                  {menu.kind === 'createEdge' ? 'Add' : 'Save'}
                </Button>
                {menu.kind === 'editEdge' && (
                  <Button size="small" variant="outlined" color="error" onClick={doDeleteEdge} sx={{ flex: 1 }}>
                    Delete
                  </Button>
                )}
              </Box>
            </Box>
          )}
        </Paper>
      )}
    </Box>
  );
};

// ─── Algorithm explainer panels ───────────────────────────────────────────────

const AlgorithmExplainer: React.FC<{ mode: AlgorithmMode }> = ({ mode }) => {
  if (mode === 'standard') {
    return (
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.75 }}>
        <Typography variant="body2" color="text.secondary">
          <strong style={{ color: '#f59e0b' }}>Step 1 — Edmonds-Karp (1972):</strong> Use BFS-based Ford-Fulkerson to establish the maximum s-t flow and the resulting residual graph. BFS guarantees the shortest augmenting path is always chosen, giving O(VE²) time complexity.
        </Typography>
        <Typography variant="body2" color="text.secondary">
          <strong style={{ color: '#f59e0b' }}>Step 2:</strong> BFS from source in the residual graph — all reachable nodes form the <strong>S-side</strong>.
        </Typography>
        <Typography variant="body2" color="text.secondary">
          <strong style={{ color: '#f59e0b' }}>Result:</strong> Edges crossing from S → T are the minimum cut. <em>Note: if multiple minimum cuts exist, this finds the one closest to the source — other cuts have the same capacity but different edge sets, which can produce the "shifting bottleneck" problem when upgrading pipes.</em>
        </Typography>
      </Box>
    );
  }
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.75 }}>
      <Typography variant="body2" color="text.secondary">
        <strong style={{ color: '#f59e0b' }}>Step 1 — Edmonds-Karp (1972):</strong> Use BFS-based Ford-Fulkerson to establish the initial max flow and residual graph. This is the foundation every subsequent step builds on — without a correct residual graph, neither BFS search can identify the true cut structure.
      </Typography>
      <Typography variant="body2" color="text.secondary">
        <strong style={{ color: '#f59e0b' }}>Step 2 — Picard & Queyranne (1982), BFS-1 (forward):</strong> BFS from source in the residual graph → all reachable nodes form <strong style={{ color: '#fbbf24' }}>S₁</strong>, the source-side extreme minimum cut. This is the tightest possible cut from the source's perspective.
      </Typography>
      <Typography variant="body2" color="text.secondary">
        <strong style={{ color: '#2196f3' }}>Step 3 — Picard & Queyranne (1982), BFS-2 (backward):</strong> Reverse BFS from sink in the residual graph finds R_t (nodes that can still reach the sink). The sink-side extreme minimum cut S-partition is <strong style={{ color: '#60a5fa' }}>S₂ = V \ R_t</strong>. Together, S₁ and S₂ are the two extreme cuts that bound the entire space of minimum cuts — eliminating the shifting bottleneck problem by mapping all of them at once.
      </Typography>
      <Typography variant="body2" color="text.secondary">
        <strong style={{ color: '#ef4444' }}>Step 4 — Ahuja, Magnanti & Orlin (1993), Intersection + ROI:</strong> Edges in <em>both</em> S₁ and S₂ cuts are <strong style={{ color: '#ef4444' }}>universal bottlenecks</strong> — present in every minimum cut of the graph. Using the supersource/supersink framework and sensitivity analysis from AMO, upgrading a universal bottleneck edge by Δ capacity increases max flow by exactly Δ (guaranteed ROI). Upgrading a non-universal edge only shifts the bottleneck to another cut with no flow improvement.
      </Typography>
    </Box>
  );
};

// ─── Workspace page ────────────────────────────────────────────────────────────

const MinSTCutDualWorkspace: React.FC = () => {
  const [graph, setGraph]           = useState<FlowGraph>(DEFAULT_GRAPH);
  const [mode, setMode]             = useState<AlgorithmMode>('standard');
  const [solution, setSolution]     = useState<SolutionData | null>(null);
  const [steps, setSteps]           = useState<StepFrame[]>([]);
  const [isLoading, setIsLoading]   = useState(false);
  const [error, setError]           = useState<string | null>(null);

  const handleSolve = async () => {
    const payload = buildApiPayload(graph, mode);
    if (!payload) { setError('Graph must have exactly one source and one sink node.'); return; }
    if (graph.nodes.length < 2) { setError('Graph must have at least 2 nodes.'); return; }

    setIsLoading(true); setError(null); setSolution(null); setSteps([]);
    try {
      const res = await fetch('/api/solve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error(`Backend (${res.status}): ${await res.text().catch(() => '')}`);
      const frames: StepFrame[] = await res.json();
      setSteps(frames);
      const sol = parseSteps(frames, mode);
      setSolution(sol);
    } catch (e: any) {
      setError(e.message ?? 'Solver failed');
    } finally {
      setIsLoading(false);
    }
  };

  const handleReset = () => { setGraph(DEFAULT_GRAPH); setSolution(null); setSteps([]); setError(null); };

  const src = graph.nodes.find(n => n.role === 'source');
  const snk = graph.nodes.find(n => n.role === 'sink');

  return (
    <Box sx={{ bgcolor: 'background.default', minHeight: '100vh', pb: 4 }}>
      <TopBanner title="Min S-T Cut + 2 BFS" />

      <Box sx={{ maxWidth: 980, mx: 'auto', px: 2, pt: 2 }}>

        {/* Visualization */}
        <Paper elevation={0} sx={{ p: 2, mb: 2, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
          <Typography variant="subtitle2" color="primary" sx={{ mb: 0.5, fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.5 }}>
            Visualization
          </Typography>
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1.5 }}>
            Right-click canvas to add nodes · Drag from node ring to create edge · Right-click node or edge label to edit · Drag edge label to curve
          </Typography>
          <FlowCanvas
            graph={graph}
            onChange={g => { setGraph(g); setSolution(null); setSteps([]); }}
            solution={solution}
            height={480}
          />
        </Paper>

        {/* Controls */}
        <Paper elevation={0} sx={{ p: 2, mb: 2, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
          <Typography variant="subtitle2" color="primary" sx={{ mb: 1.5, fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.5 }}>
            Controls
          </Typography>
          <Box sx={{ display: 'flex', gap: 2, alignItems: 'center', flexWrap: 'wrap', mb: 1 }}>
            {/* Algorithm mode dropdown — left of Solve */}
            <FormControl size="small" sx={{ minWidth: 260 }}>
              <InputLabel>Algorithm</InputLabel>
              <Select
                value={mode}
                label="Algorithm"
                onChange={e => { setMode(e.target.value as AlgorithmMode); setSolution(null); setSteps([]); }}
              >
                <MenuItem value="standard">Minimum S-T Cut</MenuItem>
                <MenuItem value="dual-bfs">Minimum S-T Cut + 2 Breadth-First Search</MenuItem>
              </Select>
            </FormControl>

            <Button
              variant="contained"
              onClick={handleSolve}
              disabled={isLoading || !src || !snk}
              sx={{ fontWeight: 'bold', minWidth: 100 }}
            >
              {isLoading ? <CircularProgress size={20} color="inherit" /> : 'Solve'}
            </Button>
            <Button variant="outlined" onClick={handleReset} sx={{ fontWeight: 'bold' }}>
              Reset
            </Button>
          </Box>
          {(!src || !snk) ? (
            <Typography variant="caption" color="warning.main">
              {!src && !snk ? 'No source or sink defined.' : !src ? 'No source node.' : 'No sink node.'}
              {' '}Right-click a node → set role to Source or Sink.
            </Typography>
          ) : (
            <Typography variant="caption" color="text.secondary">
              Source: <strong>{src.name}</strong> · Sink: <strong>{snk.name}</strong>
              {' · '}{graph.nodes.length} nodes · {graph.edges.length} edges
            </Typography>
          )}
        </Paper>

        {/* Error */}
        {error && <Alert severity="error" sx={{ mb: 2, borderRadius: 2 }}>{error}</Alert>}

        {/* Result */}
        {solution && (
          <Paper elevation={0} sx={{ p: 2, mb: 2, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
            <Typography variant="subtitle2" color="primary" sx={{ mb: 1.5, fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.5 }}>
              Result
            </Typography>

            <Typography variant="h5" sx={{ fontWeight: 'bold', color: 'primary.main', mb: 0.5 }}>
              Min-Cut Capacity = Max Flow = {solution.cutCapacity}
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
              By the Max-Flow Min-Cut theorem, the minimum cut capacity equals the maximum s-t flow.
            </Typography>
            <Divider sx={{ mb: 1.5 }} />

            {solution.kind === 'standard' && (
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.75 }}>
                <Typography variant="body2" color="text.secondary">
                  <strong style={{ color: '#fbbf24' }}>S-side</strong> (amber): {[...solution.sSide].join(', ')}
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  <strong style={{ color: '#6b7280' }}>T-side</strong> (dim): {graph.nodes.filter(n => !solution.sSide.has(n.name)).map(n => n.name).join(', ')}
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  <strong style={{ color: '#f59e0b' }}>Cut edges</strong> (dashed):{' '}
                  {solution.cutEdges.length === 0
                    ? 'none'
                    : solution.cutEdges.map(e => `${e.from}→${e.to} (cap ${e.weight})`).join(', ')}
                </Typography>
              </Box>
            )}

            {solution.kind === 'dual-bfs' && (
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', alignItems: 'center' }}>
                  <Typography variant="body2" color="text.secondary" sx={{ mr: 0.5 }}>S₁ (source BFS):</Typography>
                  {[...solution.sourceSide].map(n => (
                    <Chip key={n} label={n} size="small" sx={{ bgcolor: '#b45309', color: '#fff', fontWeight: 700 }} />
                  ))}
                </Box>
                <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', alignItems: 'center' }}>
                  <Typography variant="body2" color="text.secondary" sx={{ mr: 0.5 }}>S₂ (sink BFS, V∖R_t):</Typography>
                  {[...solution.sinkSide].map(n => (
                    <Chip key={n} label={n} size="small" sx={{ bgcolor: '#0f4c75', color: '#fff', fontWeight: 700 }} />
                  ))}
                </Box>
                <Divider sx={{ my: 0.5 }} />
                <Typography variant="body2" color="text.secondary">
                  <strong style={{ color: '#f59e0b' }}>Source-side cut</strong> (orange dashed):{' '}
                  {solution.sourceCutEdges.length === 0 ? 'none'
                    : solution.sourceCutEdges.map(e => `${e.from}→${e.to} (cap ${e.weight})`).join(', ')}
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  <strong style={{ color: '#60a5fa' }}>Sink-side cut</strong> (blue dashed):{' '}
                  {solution.sinkCutEdges.length === 0 ? 'none'
                    : solution.sinkCutEdges.map(e => `${e.from}→${e.to} (cap ${e.weight})`).join(', ')}
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  <strong style={{ color: '#ef4444' }}>Universal bottlenecks</strong> (red solid):{' '}
                  {solution.universalEdges.length === 0
                    ? '∅ — the two cuts are completely disjoint; no edge appears in every minimum cut'
                    : solution.universalEdges.map(e => `${e.from}→${e.to} (cap ${e.weight})`).join(', ')}
                </Typography>
                {solution.universalEdges.length === 0 && (
                  <Alert severity="info" sx={{ mt: 0.5, borderRadius: 2, fontSize: '0.8rem' }}>
                    This graph has multiple minimum cuts with different edge sets. Upgrading any single cut edge just shifts the bottleneck to another cut — only upgrading a <em>universal bottleneck</em> edge is guaranteed to increase max flow.
                  </Alert>
                )}
                {solution.universalEdges.length > 0 && (
                  <Alert severity="success" sx={{ mt: 0.5, borderRadius: 2, fontSize: '0.8rem' }}>
                    The red edges appear in every minimum cut. Upgrading any of them will directly increase the max flow.
                  </Alert>
                )}
              </Box>
            )}
          </Paper>
        )}

        {/* Algorithm trace */}
        {steps.length > 0 && (
          <Paper elevation={0} sx={{ p: 2, mb: 2, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
            <Typography variant="subtitle2" color="primary" sx={{ mb: 1.5, fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.5 }}>
              Algorithm Trace
            </Typography>
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5, maxHeight: 260, overflowY: 'auto', pr: 0.5 }}>
              {steps.map((step, i) => {
                const phase = (step.state as any).phase as string | undefined;
                const color =
                  phase === 'augmenting'  ? '#fbbf24' :
                  phase === 'source-bfs'  ? '#f59e0b' :
                  phase === 'sink-bfs'    ? '#60a5fa' :
                  phase === 'result'      ? '#4ade80' :
                  '#6b7280';
                return (
                  <Box key={i} sx={{ display: 'flex', gap: 1, alignItems: 'flex-start' }}>
                    <Typography variant="caption" sx={{ color: '#374151', minWidth: 22, fontFamily: 'monospace', pt: 0.1 }}>
                      {i + 1}.
                    </Typography>
                    <Typography variant="caption" sx={{ color, lineHeight: 1.5 }}>
                      {step.action}
                    </Typography>
                  </Box>
                );
              })}
            </Box>
          </Paper>
        )}

        {/* How it works */}
        <Paper elevation={0} sx={{ p: 2, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
          <Typography variant="subtitle2" color="primary" sx={{ mb: 1.5, fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.5 }}>
            How It Works — {mode === 'standard' ? 'Minimum S-T Cut' : 'Minimum S-T Cut + 2 BFS'}
          </Typography>
          <AlgorithmExplainer mode={mode} />
          <Divider sx={{ my: 1.5 }} />
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.75 }}>
            <Typography variant="caption" color="text.secondary">
              <strong style={{ color: '#f59e0b' }}>Edmonds & Karp (1972)</strong> — "Theoretical Improvements in Algorithmic Efficiency for Network Flow Problems." Introduces BFS-guided Ford-Fulkerson (now called Edmonds-Karp), guaranteeing O(VE²) convergence and producing the residual graph that the two BFS searches operate on.
            </Typography>
            {mode === 'dual-bfs' && (
              <>
                <Typography variant="caption" color="text.secondary">
                  <strong style={{ color: '#60a5fa' }}>Picard & Queyranne (1982)</strong> — "On the Structure of All Minimum Cuts in a Network and Applications." Proves that BFS from source (S₁) and reverse BFS from sink (S₂) identify the two extreme minimum cuts that bound the entire space of minimum cuts. Their intersection — universal bottleneck edges — are the only edges guaranteed to increase max flow when upgraded.
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  <strong style={{ color: '#ef4444' }}>Ahuja, Magnanti & Orlin (1993)</strong> — "Network Flows: Theory, Algorithms, and Applications." Provides the supersource/supersink framework for extending single-source/sink analysis to multi-source/multi-sink networks, and the sensitivity analysis toolkit for computing the exact ROI (flow increase per unit of capacity added) on specific edges identified by the Picard-Queyranne intersection.
                </Typography>
              </>
            )}
          </Box>
        </Paper>

      </Box>
    </Box>
  );
};

export default MinSTCutDualWorkspace;

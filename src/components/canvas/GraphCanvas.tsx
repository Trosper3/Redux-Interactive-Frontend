import React, { useMemo, useState, useRef, useCallback } from 'react';
import { Box } from '@mui/material';
import type { CanvasProps } from './canvasRegistry';

// Computes SVG path strings for a given edge list and node list.
// Extracted so it can be re-run after drag position/curvature overrides.
type ComputedEdge = { source: string; target: string; label: string; path: string; labelX: number; labelY: number; handleX: number; handleY: number };

function computeEdgePathsForNodes(
  edgeList: { source: string; target: string; label: string }[],
  nodeList: { id: string; x: number; y: number; radius: number }[],
  shouldShowGarbage: boolean,
  c: { selfLoopH: number; selfLoopV: number; selfLoopLabel: number; reverseCurve: number },
  curveOverrides: Record<string, number> = {}
): ComputedEdge[] {
  return edgeList
    .map(edge => {
      if (!shouldShowGarbage && (edge.source === 'garbage' || edge.target === 'garbage')) return null;
      const src = nodeList.find(n => n.id === edge.source);
      const tgt = nodeList.find(n => n.id === edge.target);
      if (!src || !tgt) return null;
      const dx = tgt.x - src.x, dy = tgt.y - src.y;
      const dist = Math.sqrt(dx * dx + dy * dy) || 1;
      let path = '', labelX = 0, labelY = 0;

      if (edge.source === edge.target) {
        const sX = src.x - 12, sY = src.y - src.radius;
        const eX = src.x + 12, eY = src.y - src.radius;
        path = `M ${sX} ${sY} C ${src.x - c.selfLoopH} ${src.y - c.selfLoopV}, ${src.x + c.selfLoopH} ${src.y - c.selfLoopV}, ${eX} ${eY}`;
        labelX = src.x; labelY = src.y - c.selfLoopLabel;
      } else {
        const edgeKey = `${edge.source}@@${edge.target}`;
        const hasBidi = edgeList.some(o => o.source === edge.target && o.target === edge.source);
        const defaultOffset = hasBidi ? Math.max(c.reverseCurve, dist * 0.15) : 0;
        const offset = edgeKey in curveOverrides ? curveOverrides[edgeKey] : defaultOffset;
        const midX = (src.x + tgt.x) / 2, midY = (src.y + tgt.y) / 2;
        const nx = -dy / dist, ny = dx / dist;

        if (Math.abs(offset) < 0.5 && !hasBidi && !(edgeKey in curveOverrides)) {
          const a = Math.atan2(dy, dx);
          const sX = src.x + src.radius * Math.cos(a), sY = src.y + src.radius * Math.sin(a);
          const eX = tgt.x - tgt.radius * Math.cos(a), eY = tgt.y - tgt.radius * Math.sin(a);
          path = `M ${sX} ${sY} L ${eX} ${eY}`;
          labelX = (sX + eX) / 2; labelY = (sY + eY) / 2;
        } else {
          const cx = midX + nx * offset, cy = midY + ny * offset;
          const sA = Math.atan2(cy - src.y, cx - src.x);
          const sX = src.x + src.radius * Math.cos(sA), sY = src.y + src.radius * Math.sin(sA);
          const eA = Math.atan2(tgt.y - cy, tgt.x - cx);
          const eX = tgt.x - tgt.radius * Math.cos(eA), eY = tgt.y - tgt.radius * Math.sin(eA);
          path = `M ${sX} ${sY} Q ${cx} ${cy} ${eX} ${eY}`;
          labelX = 0.25 * sX + 0.5 * cx + 0.25 * eX;
          labelY = 0.25 * sY + 0.5 * cy + 0.25 * eY;
        }
      }
      return { source: edge.source, target: edge.target, label: edge.label || '', path, labelX, labelY, handleX: labelX, handleY: labelY };
    })
    .filter(Boolean) as ComputedEdge[];
}

/**
 * GraphCanvas - Renders state machine graphs (DFA, NFA, automata).
 * Pinned garbage states to a corner and dynamically highlights nodes 
 * in path-history blue as characters pass through them.
 */
export const GraphCanvas: React.FC<CanvasProps> = ({
  stepFrame,
  problemId,
  width = '100%',
  height = '100%',
}) => {
  const VIEWBOX_SIZE = 720;
  const CENTER = VIEWBOX_SIZE / 2;
  const BASE_RADIUS = 200;
  const NODE_SPREAD = 1.25;
  const NODE_RADIUS = 26;
  const GARBAGE_RADIUS = 22;
  const SELF_LOOP_HORIZONTAL_OFFSET = NODE_RADIUS * 1.55;
  const SELF_LOOP_VERTICAL_OFFSET = NODE_RADIUS * 3.1;
  const SELF_LOOP_LABEL_OFFSET = NODE_RADIUS * 1.4;
  const REVERSE_CURVE_OFFSET = Math.max(30, NODE_RADIUS * 1.2);
  const START_ARROW_LENGTH = Math.max(72, NODE_RADIUS + 28);

  const graphColoringView = useMemo(() => {
    // Render the graph-coloring visualization when either the problemId
    // explicitly requests it or the step frame contains a `coloring` map.
    if (!stepFrame?.state) return null;
    const stateAny: any = stepFrame.state;
    const hasColoring = stateAny && (typeof stateAny.coloring === 'object' && Object.keys(stateAny.coloring).length > 0);
    if (problemId !== 'graph-coloring' && !hasColoring) {
      return null;
    }

    const state = stepFrame.state as any;
    const vertices: string[] = Array.isArray(state.vertices) ? state.vertices : (Array.isArray(state.nodes) ? state.nodes : []);
    const edges = Array.isArray(state.edges) ? state.edges : (Array.isArray(state.edgeList) ? state.edgeList : []);
    const coloring: Record<string, number> = state.coloring || {};
    const colorPalette: string[] = Array.isArray(state.colorPalette) && state.colorPalette.length > 0
      ? state.colorPalette
      : ['#e53935', '#8e24aa', '#1e88e5', '#43a047', '#fb8c00', '#00acc1', '#fdd835', '#6d4c41'];
    const activeVertex = typeof state.activeVertex === 'string' ? state.activeVertex : null;
    const conflictNeighbor = typeof state.conflictNeighbor === 'string' ? state.conflictNeighbor : null;
    const colorCount = typeof state.colorCount === 'number' ? state.colorCount : colorPalette.length;
    const radius = 220;

    const nodes = vertices.map((vertex, index) => {
      const angle = (index / Math.max(1, vertices.length)) * Math.PI * 2 - Math.PI / 2;
      return {
        id: vertex,
        x: CENTER + radius * Math.cos(angle),
        y: CENTER + radius * Math.sin(angle),
        radius: 28,
      };
    });

    const undirectedKey = (source: string, target: string) => [source, target].sort().join('@@');
    const nodeLookup = new Map(nodes.map(node => [node.id, node]));
    const normalizedEdges = edges
      .map((edge: any) => ({ source: String(edge.source ?? ''), target: String(edge.target ?? '') }))
      .filter((edge: { source: string; target: string }) => edge.source && edge.target)
      .filter((edge: { source: string; target: string }, index: number, list: Array<{ source: string; target: string }>) => {
        const key = undirectedKey(edge.source, edge.target);
        return list.findIndex(candidate => undirectedKey(candidate.source, candidate.target) === key) === index;
      });

    return {
      nodes,
      edges: normalizedEdges
        .map((edge: { source: string; target: string }) => {
          const sourceNode = nodeLookup.get(edge.source);
          const targetNode = nodeLookup.get(edge.target);
          if (!sourceNode || !targetNode) return null;

          const isSelf = edge.source === edge.target;
          const dx = targetNode.x - sourceNode.x;
          const dy = targetNode.y - sourceNode.y;
          const dist = Math.sqrt(dx * dx + dy * dy) || 1;

          let x1 = sourceNode.x;
          let y1 = sourceNode.y;
          let x2 = targetNode.x;
          let y2 = targetNode.y;

          if (isSelf) {
            x1 = sourceNode.x - 10;
            y1 = sourceNode.y - sourceNode.radius;
            x2 = sourceNode.x + 10;
            y2 = sourceNode.y - sourceNode.radius;
          } else {
            const angle = Math.atan2(dy, dx);
            x1 = sourceNode.x + sourceNode.radius * Math.cos(angle);
            y1 = sourceNode.y + sourceNode.radius * Math.sin(angle);
            x2 = targetNode.x - targetNode.radius * Math.cos(angle);
            y2 = targetNode.y - targetNode.radius * Math.sin(angle);
          }

          const isConflictEdge = Boolean(activeVertex && conflictNeighbor && ((edge.source === activeVertex && edge.target === conflictNeighbor) || (edge.source === conflictNeighbor && edge.target === activeVertex)));
          return {
            ...edge,
            x1,
            y1,
            x2,
            y2,
            isConflictEdge,
            isSelf,
          };
        })
        .filter(Boolean),
      coloring,
      colorPalette,
      activeVertex,
      conflictNeighbor,
      colorCount,
      message: typeof state.message === 'string' ? state.message : '',
      isTerminal: Boolean(state.isTerminal),
      isAccepted: Boolean(state.isAccepted),
    };
  }, [CENTER, NODE_RADIUS, problemId, stepFrame?.state]);

  // Extract node and edge matrices from step frame state data maps
  const { nodes, rawEdges, edges, activeNodes, activeEdges, allActiveEdges, acceptStates, isTerminal, isAccepted, startState, conversionMode, acceptedEndpointStates, rejectedEndpointStates, shouldShowGarbage } = useMemo(() => {
    if (!stepFrame?.state) {
      return {
        nodes: [], rawEdges: [], edges: [], activeNodes: [], activeEdges: [],
        allActiveEdges: [], acceptStates: [], isTerminal: false, isAccepted: false, startState: null as string | null,
        conversionMode: false, acceptedEndpointStates: [] as string[], rejectedEndpointStates: [] as string[],
        shouldShowGarbage: false,
      };
    }

    const state = stepFrame.state as any;
    const rawNodeIds: string[] = state.nodes || [];
    const rawEdgeList = state.edges || [];

    // Merge parallel edges in the same direction so labels render as one edge (e.g., 0,1)
    const edgeGroups = new Map<string, { source: string; target: string; labels: string[] }>();
    rawEdgeList.forEach((edge: { source: string; target: string; label?: string }) => {
      const source = edge.source;
      const target = edge.target;
      const key = `${source}@@${target}`;
      const labels = String(edge.label || '')
        .split(',')
        .map(token => token.trim())
        .filter(Boolean);

      if (!edgeGroups.has(key)) {
        edgeGroups.set(key, { source, target, labels: [] });
      }

      const group = edgeGroups.get(key)!;
      labels.forEach(label => {
        if (!group.labels.includes(label)) {
          group.labels.push(label);
        }
      });
    });

    const edgeList = Array.from(edgeGroups.values()).map(group => ({
      source: group.source,
      target: group.target,
      label: group.labels.join(','),
    }));
    
    const currentActiveNodes: string[] = state.activeNodes || [];
    const currentActiveEdges = state.activeEdges || [];
    const historicActiveEdges = state.allActiveEdges || [];
    const acceptList = state.acceptStates || [];
    const terminalFlag = state.isTerminal || false;
    const acceptFlag = state.isAccepted || false;
    const startStateId = typeof state.startState === 'string' ? state.startState : (rawNodeIds[0] ?? null);
    const conversionEnabled = Boolean(state.conversionMode);
    const acceptedEndpoints = Array.isArray(state.acceptedEndpointStates) ? state.acceptedEndpointStates : [];
    const rejectedEndpoints = Array.isArray(state.rejectedEndpointStates) ? state.rejectedEndpointStates : [];

    // Filter out 'garbage' from the main circular layout loop
    const normalStates = rawNodeIds.filter(id => id !== 'garbage');
    const hasGarbageNode = rawNodeIds.includes('garbage');

    // Determine if the garbage state should be visible
    const isGarbageActiveCurrently = currentActiveNodes.includes('garbage');
    const shouldShowGarbage = hasGarbageNode && ((terminalFlag && !acceptFlag) || isGarbageActiveCurrently);

    // Calculate circular geometry layout for normal states only
    const n = normalStates.length;
    const radius = BASE_RADIUS * NODE_SPREAD;
    const calculatedNodes = normalStates.map((id, i) => {
      const angle = (i * 2 * Math.PI) / n - Math.PI / 2;
      return {
        id,
        x: CENTER + radius * Math.cos(angle),
        y: CENTER + radius * Math.sin(angle),
        radius: NODE_RADIUS,
      };
    });

    // Append the garbage node pinned cleanly to the top-right corner
    if (shouldShowGarbage) {
      calculatedNodes.push({
        id: 'garbage',
        x: VIEWBOX_SIZE - 80,
        y: 80,
        radius: GARBAGE_RADIUS,
      });
    }

    // Calculate curve paths with automatic bi-directional repulsion
    const calculatedEdges = edgeList
      .map((edge: { source: string; target: string; label?: string }) => {
        if (!shouldShowGarbage && (edge.source === 'garbage' || edge.target === 'garbage')) {
          return null;
        }

        const sourceNode = calculatedNodes.find(n => n.id === edge.source);
        const targetNode = calculatedNodes.find(n => n.id === edge.target);
        if (!sourceNode || !targetNode) return null;

        const dx = targetNode.x - sourceNode.x;
        const dy = targetNode.y - sourceNode.y;
        const dist = Math.sqrt(dx * dx + dy * dy);

        let path = '';
        let labelX = 0;
        let labelY = 0;

        const isSelf = edge.source === edge.target;
        
        if (isSelf) {
          const startX = sourceNode.x - 12;
          const startY = sourceNode.y - sourceNode.radius;
          const endX = sourceNode.x + 12;
          const endY = sourceNode.y - sourceNode.radius;
          const cx1 = sourceNode.x - SELF_LOOP_HORIZONTAL_OFFSET;
          const cy1 = sourceNode.y - SELF_LOOP_VERTICAL_OFFSET;
          const cx2 = sourceNode.x + SELF_LOOP_HORIZONTAL_OFFSET;
          const cy2 = sourceNode.y - SELF_LOOP_VERTICAL_OFFSET;
          path = `M ${startX} ${startY} C ${cx1} ${cy1}, ${cx2} ${cy2}, ${endX} ${endY}`;
          labelX = sourceNode.x;
          labelY = sourceNode.y - SELF_LOOP_LABEL_OFFSET;
        } else {
          const hasReverseConnection = edgeList.some(
            (other: any) => other.source === edge.target && other.target === edge.source
          );

          if (hasReverseConnection) {
            const midX = (sourceNode.x + targetNode.x) / 2;
            const midY = (sourceNode.y + targetNode.y) / 2;
            const nx = -dy / dist;
            const ny = dx / dist;

            const curvatureOffset = Math.max(REVERSE_CURVE_OFFSET, dist * 0.15);
            const cx = midX + nx * curvatureOffset;
            const cy = midY + ny * curvatureOffset;

            const startAngle = Math.atan2(cy - sourceNode.y, cx - sourceNode.x);
            const startX = sourceNode.x + sourceNode.radius * Math.cos(startAngle);
            const startY = sourceNode.y + sourceNode.radius * Math.sin(startAngle);

            const endAngle = Math.atan2(targetNode.y - cy, targetNode.x - cx);
            const endX = targetNode.x - targetNode.radius * Math.cos(endAngle);
            const endY = targetNode.y - targetNode.radius * Math.sin(endAngle);

            path = `M ${startX} ${startY} Q ${cx} ${cy} ${endX} ${endY}`;
            
            labelX = 0.25 * startX + 0.5 * cx + 0.25 * endX;
            labelY = 0.25 * startY + 0.5 * cy + 0.25 * endY;
          } else {
            const angle = Math.atan2(dy, dx);
            const startX = sourceNode.x + sourceNode.radius * Math.cos(angle);
            const startY = sourceNode.y + sourceNode.radius * Math.sin(angle);
            const endX = targetNode.x - targetNode.radius * Math.cos(angle);
            const endY = targetNode.y - targetNode.radius * Math.sin(angle);
            
            path = `M ${startX} ${startY} L ${endX} ${endY}`;
            labelX = (sourceNode.x + targetNode.x) / 2;
            labelY = (sourceNode.y + targetNode.y) / 2;
          }
        }

        return {
          source: edge.source,
          target: edge.target,
          label: edge.label || '',
          path,
          labelX,
          labelY,
        };
      })
      .filter(Boolean);

    return {
      nodes: calculatedNodes,
      rawEdges: edgeList,
      edges: calculatedEdges,
      activeNodes: currentActiveNodes,
      activeEdges: currentActiveEdges,
      allActiveEdges: historicActiveEdges,
      acceptStates: acceptList,
      isTerminal: terminalFlag,
      isAccepted: acceptFlag,
      startState: startStateId,
      conversionMode: conversionEnabled,
      acceptedEndpointStates: acceptedEndpoints,
      rejectedEndpointStates: rejectedEndpoints,
      shouldShowGarbage,
    };
  }, [stepFrame?.state]);

  // ── drag support ──────────────────────────────────────────────────────────────
  const svgRef = useRef<SVGSVGElement>(null);
  const [nodePosOverride, setNodePosOverride] = useState<Record<string, { x: number; y: number }>>({});
  const [dragState, setDragState] = useState<{ nodeId: string; ox: number; oy: number } | null>(null);
  const [edgeCurveOverride, setEdgeCurveOverride] = useState<Record<string, number>>({});
  const [edgeDragState, setEdgeDragState] = useState<{ edgeKey: string; srcId: string; tgtId: string } | null>(null);

  const pathConst = {
    selfLoopH:    SELF_LOOP_HORIZONTAL_OFFSET,
    selfLoopV:    SELF_LOOP_VERTICAL_OFFSET,
    selfLoopLabel: SELF_LOOP_LABEL_OFFSET,
    reverseCurve:  REVERSE_CURVE_OFFSET,
  };

  const finalNodes = useMemo(
    () => nodes.map(n => ({ ...n, ...(nodePosOverride[n.id] ?? {}) })),
    [nodes, nodePosOverride]
  );

  // Always use computeEdgePathsForNodes so handles are always present
  const finalEdges = useMemo(
    () => computeEdgePathsForNodes(rawEdges, finalNodes, shouldShowGarbage, pathConst, edgeCurveOverride),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rawEdges, finalNodes, shouldShowGarbage, edgeCurveOverride]
  );

  const toSvgCoords = useCallback((e: React.MouseEvent): { x: number; y: number } => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0 };
    const pt = svg.createSVGPoint();
    pt.x = e.clientX; pt.y = e.clientY;
    const m = svg.getScreenCTM();
    if (!m) return { x: 0, y: 0 };
    const svgPt = pt.matrixTransform(m.inverse());
    return { x: svgPt.x, y: svgPt.y };
  }, []);

  const onSvgMouseDown = useCallback((e: React.MouseEvent<SVGSVGElement>) => {
    if (e.button !== 0) return;
    const { x, y } = toSvgCoords(e);
    // Check edge handles first (smaller targets, higher priority)
    for (const edge of finalEdges) {
      if ((edge as any).source === (edge as any).target) continue; // skip self-loops
      const hx = (edge as any).handleX, hy = (edge as any).handleY;
      const ddx = x - hx, ddy = y - hy;
      if (Math.sqrt(ddx * ddx + ddy * ddy) <= 8) {
        e.preventDefault();
        setEdgeDragState({ edgeKey: `${(edge as any).source}@@${(edge as any).target}`, srcId: (edge as any).source, tgtId: (edge as any).target });
        return;
      }
    }
    // Then check nodes
    for (const node of finalNodes) {
      const ddx = x - node.x, ddy = y - node.y;
      if (Math.sqrt(ddx * ddx + ddy * ddy) <= node.radius) {
        e.preventDefault();
        setDragState({ nodeId: node.id, ox: x - node.x, oy: y - node.y });
        return;
      }
    }
  }, [finalEdges, finalNodes, toSvgCoords]);

  const onSvgMouseMove = useCallback((e: React.MouseEvent<SVGSVGElement>) => {
    const { x, y } = toSvgCoords(e);
    if (edgeDragState) {
      const { edgeKey, srcId, tgtId } = edgeDragState;
      const src = finalNodes.find(n => n.id === srcId);
      const tgt = finalNodes.find(n => n.id === tgtId);
      if (src && tgt) {
        const midX = (src.x + tgt.x) / 2, midY = (src.y + tgt.y) / 2;
        const ddx = tgt.x - src.x, ddy = tgt.y - src.y;
        const d = Math.sqrt(ddx * ddx + ddy * ddy) || 1;
        const nx = -ddy / d, ny = ddx / d;
        const offset = (x - midX) * nx + (y - midY) * ny;
        setEdgeCurveOverride(prev => ({ ...prev, [edgeKey]: offset }));
      }
    } else if (dragState) {
      setNodePosOverride(prev => ({
        ...prev,
        [dragState.nodeId]: { x: x - dragState.ox, y: y - dragState.oy },
      }));
    }
  }, [dragState, edgeDragState, finalNodes, toSvgCoords]);

  const onSvgMouseUp = useCallback(() => { setDragState(null); setEdgeDragState(null); }, []);

  if (graphColoringView) {
    return (
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, width, height, p: 1 }}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 2, flexWrap: 'wrap' }}>
          <Box>
            <Box sx={{ color: '#cbd5e1', fontSize: 12, fontWeight: 'bold', letterSpacing: 1, textTransform: 'uppercase' }}>Graph Coloring</Box>
            <Box sx={{ color: '#fff', fontSize: 16, fontWeight: 'bold' }}>{graphColoringView.message || 'Coloring the graph'}</Box>
          </Box>
          <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', alignItems: 'center' }}>
            <Box sx={{ px: 1.25, py: 0.5, borderRadius: 1.5, bgcolor: 'rgba(255,255,255,0.08)', color: '#e5e7eb', fontSize: 12 }}>Vertices: {graphColoringView.nodes.length}</Box>
            <Box sx={{ px: 1.25, py: 0.5, borderRadius: 1.5, bgcolor: 'rgba(255,255,255,0.08)', color: '#e5e7eb', fontSize: 12 }}>Colors: {graphColoringView.colorCount}</Box>
            <Box sx={{ px: 1.25, py: 0.5, borderRadius: 1.5, bgcolor: graphColoringView.isAccepted ? 'rgba(76,175,80,0.15)' : 'rgba(244,67,54,0.15)', color: graphColoringView.isAccepted ? '#4caf50' : '#f44336', fontSize: 12, fontWeight: 'bold' }}>
              {graphColoringView.isTerminal ? (graphColoringView.isAccepted ? 'COLORABLE' : 'NOT COLORABLE') : 'SEARCHING'}
            </Box>
          </Box>
        </Box>

        <Box sx={{ flexGrow: 1, minHeight: 420, borderRadius: 2, border: '1px solid', borderColor: 'divider', bgcolor: '#1a1a1a', overflow: 'hidden' }}>
          <svg viewBox={`0 0 ${VIEWBOX_SIZE} ${VIEWBOX_SIZE}`} preserveAspectRatio="xMidYMid meet" style={{ display: 'block', width: '100%', height: '100%' }}>
            <defs>
              <marker id="graph-coloring-edge" markerWidth="10" markerHeight="7" refX="10" refY="3.5" orient="auto">
                <polygon points="0 0, 10 3.5, 0 7" fill="#94a3b8" />
              </marker>
            </defs>

            {graphColoringView.edges.map((edge: any, index: number) => (
              <line
                key={`${edge.source}-${edge.target}-${index}`}
                x1={edge.x1}
                y1={edge.y1}
                x2={edge.x2}
                y2={edge.y2}
                stroke={edge.isConflictEdge ? '#f44336' : '#64748b'}
                strokeWidth={edge.isConflictEdge ? 4 : 2}
                opacity={edge.isConflictEdge ? 1 : 0.7}
              />
            ))}

            {graphColoringView.nodes.map((node: any) => {
              const assignedColor = graphColoringView.coloring[node.id];
              const fill = assignedColor !== undefined ? (graphColoringView.colorPalette[assignedColor] ?? '#111827') : '#111827';
              const isActive = graphColoringView.activeVertex === node.id;
              const isConflict = graphColoringView.conflictNeighbor === node.id;
              return (
                <g key={node.id}>
                  <circle
                    cx={node.x}
                    cy={node.y}
                    r={isActive ? 31 : node.radius}
                    fill={fill}
                    stroke={isConflict ? '#f44336' : (isActive ? '#fdd835' : '#e5e7eb')}
                    strokeWidth={isActive || isConflict ? 4 : 2}
                  />
                  <text x={node.x} y={node.y + 5} textAnchor="middle" fill="#fff" fontSize="14" fontWeight="bold">
                    {node.id}
                  </text>
                </g>
              );
            })}
          </svg>
        </Box>

        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
          {graphColoringView.colorPalette.slice(0, graphColoringView.colorCount).map((color, index) => (
            <Box key={`palette-${index}`} sx={{ display: 'flex', alignItems: 'center', gap: 0.75, px: 1, py: 0.5, borderRadius: 999, bgcolor: 'rgba(255,255,255,0.06)', border: '1px solid', borderColor: 'divider' }}>
              <Box sx={{ width: 14, height: 14, borderRadius: '50%', bgcolor: color }} />
              <Box sx={{ color: '#e5e7eb', fontSize: 12 }}>Color {index + 1}</Box>
            </Box>
          ))}
        </Box>
      </Box>
    );
  }

  if (!finalNodes.length) {

    // Fallback: try to extract schedule vector and plots from the page outputs
    try {
      const paras = Array.from(document.querySelectorAll('p')).map(p => p.textContent || '');
      const idx = paras.findIndex(t => /schedule assignment vector/i.test(t));
      if (idx >= 0 && paras[idx+1]) {
        const arrText = paras[idx+1].trim();
        const match = arrText.match(/\[.*\]/);
        if (match) {
          const schedule = JSON.parse(match[0]);
          // try to find plots textarea value
          const textareas = Array.from(document.querySelectorAll('textarea')) as HTMLTextAreaElement[];
          let nodesFromInputs: string[] = [];
          for (const ta of textareas) {
            const label = ta.previousElementSibling ? (ta.previousElementSibling.textContent || '') : '';
            if (/plots/i.test(label)) { nodesFromInputs = ta.value.split(/[\n,]+/).map(s=>s.trim()).filter(Boolean); break; }
          }
          if (!nodesFromInputs.length) nodesFromInputs = schedule.map((_: any, i: number) => `F${i+1}`);
          const conflictsTA = textareas.find(ta => /conflicts/i.test((ta.previousElementSibling?.textContent||'')));
          const edges = conflictsTA ? conflictsTA.value.split(/\n+/).map(line => {
            const sep = line.includes('->') ? '->' : (line.includes('-') ? '-' : (line.includes(',') ? ',' : null));
            if (!sep) return null; const parts = line.split(sep); return { source: parts[0].trim(), target: parts[1].trim() };
          }).filter(Boolean) as any[] : [];

          const coloring: Record<string, number> = {};
          for (let i = 0; i < Math.min(nodesFromInputs.length, schedule.length); ++i) coloring[nodesFromInputs[i]] = schedule[i];

          return (
            <Box sx={{ display: 'flex', flexDirection: 'column', width, height }}>
              <Box sx={{ flexGrow: 1 }}>
                <svg viewBox={`0 0 ${VIEWBOX_SIZE} ${VIEWBOX_SIZE}`} preserveAspectRatio="xMidYMid meet" style={{ display: 'block', width: '100%', height: '100%' }}>
                  {/** render simple nodes in a circle and lines for edges **/}
                  {nodesFromInputs.map((id, i) => {
                    const angle = (i / Math.max(1, nodesFromInputs.length)) * Math.PI * 2 - Math.PI/2;
                    const x = CENTER + 220 * Math.cos(angle);
                    const y = CENTER + 220 * Math.sin(angle);
                    return (
                      <g key={id}>
                        <circle cx={x} cy={y} r={28} fill={(coloring[id] !== undefined) ? (['#e53935','#8e24aa','#1e88e5','#43a047','#fb8c00','#00acc1','#fdd835'][coloring[id] % 7]) : '#111827'} stroke="#e5e7eb" strokeWidth={2} />
                        <text x={x} y={y+5} textAnchor="middle" fill="#fff" fontSize="14" fontWeight="bold">{id}</text>
                      </g>
                    );
                  })}
                  {edges.map((e:any, idx:number)=>{
                    const si = nodesFromInputs.indexOf(e.source);
                    const ti = nodesFromInputs.indexOf(e.target);
                    if (si < 0 || ti < 0) return null;
                    const ax = CENTER + 220 * Math.cos((si / nodesFromInputs.length) * Math.PI*2 - Math.PI/2);
                    const ay = CENTER + 220 * Math.sin((si / nodesFromInputs.length) * Math.PI*2 - Math.PI/2);
                    const bx = CENTER + 220 * Math.cos((ti / nodesFromInputs.length) * Math.PI*2 - Math.PI/2);
                    const by = CENTER + 220 * Math.sin((ti / nodesFromInputs.length) * Math.PI*2 - Math.PI/2);
                    return <line key={`edge-${idx}`} x1={ax} y1={ay} x2={bx} y2={by} stroke="#64748b" strokeWidth={2} opacity={0.8} />;
                  })}
                </svg>
              </Box>
            </Box>
          );
        }
      }
    } catch (e) {
      // ignore parse errors
    }

    return (
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width, height, color: 'text.secondary' }}>
        No graph metadata payload to draw
      </Box>
    );

  }

  return (
    <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width, height }}>
      <svg
        ref={svgRef}
        viewBox={`0 0 ${VIEWBOX_SIZE} ${VIEWBOX_SIZE}`}
        preserveAspectRatio="xMidYMid meet"
        style={{ display: 'block', width: '100%', height: '100%', cursor: (dragState || edgeDragState) ? 'grabbing' : 'default' }}
        onMouseDown={onSvgMouseDown}
        onMouseMove={onSvgMouseMove}
        onMouseUp={onSvgMouseUp}
        onMouseLeave={onSvgMouseUp}
      >
        <defs>
          <marker id="arrow-default" markerWidth="9" markerHeight="6" refX="9" refY="3" orient="auto">
            <polygon points="0 0, 9 3, 0 6" fill="#ff9800" />
          </marker>
          <marker id="arrow-active" markerWidth="9" markerHeight="6" refX="9" refY="3" orient="auto">
            <polygon points="0 0, 9 3, 0 6" fill="#2196f3" />
          </marker>
          <marker id="arrow-history" markerWidth="9" markerHeight="6" refX="9" refY="3" orient="auto">
            <polygon points="0 0, 9 3, 0 6" fill="#0288d1" />
          </marker>
          <marker id="arrow-start" markerWidth="9" markerHeight="6" refX="9" refY="3" orient="auto">
            <polygon points="0 0, 9 3, 0 6" fill="#2196f3" />
          </marker>
        </defs>

        {/* 1. Edges Layout Layer */}
        {finalEdges.map((edge: any, idx: number) => {
          const edgeMatches = (activeEdge: any) => {
            if (!activeEdge) return false;
            if (edge.source !== activeEdge.source || edge.target !== activeEdge.target) return false;
            const edgeLabels = String(edge.label || '').split(',').map((s: string) => s.trim()).filter(Boolean);
            const activeLabel = String(activeEdge.label || '').trim();
            return edgeLabels.includes(activeLabel) || String(edge.label || '').trim() === activeLabel;
          };

          const isLiveActive = activeEdges.some(
            (ae: any) => edgeMatches(ae)
          );

          const isHistoricalPath = allActiveEdges.some(
            (ae: any) => edgeMatches(ae)
          );
          const terminalPathColor = isAccepted ? '#4caf50' : '#f44336';

          let strokeColor = '#ff9800'; 
          let markerElement = 'url(#arrow-default)';
          let strokeWidth = 2;

          if (isLiveActive) {
            strokeColor = '#2196f3';
            markerElement = 'url(#arrow-active)';
            strokeWidth = 4;
          } else if (isHistoricalPath) {
            strokeColor = '#0288d1';
            markerElement = 'url(#arrow-history)';
            strokeWidth = 2.5;
          }

          return (
            <g key={`edge-wrapper-${idx}`}>
              <path
                d={edge.path}
                fill="transparent"
                stroke={strokeColor}
                strokeWidth={strokeWidth}
                markerEnd={markerElement}
                style={{ transition: 'stroke 0.25s, stroke-width 0.25s' }}
              />
              {/* edge drag handle dot (non-self-loop only) — rendered BEFORE label so label stays on top */}
              {edge.source !== edge.target && (
                <circle
                  cx={edge.handleX}
                  cy={edge.handleY}
                  r={4}
                  fill="rgba(255,152,0,0.55)"
                  stroke="#ff9800"
                  strokeWidth={1}
                  style={{ cursor: 'crosshair' }}
                />
              )}
              {edge.label && (
                <g transform={`translate(${edge.labelX}, ${edge.labelY})`} style={{ pointerEvents: 'none' }}>
                  <rect
                    x={-Math.max(11, String(edge.label).length * 7 + 4) / 2}
                    y="-7"
                    width={Math.max(11, String(edge.label).length * 7 + 4)}
                    height="14"
                    rx="2"
                    fill="rgba(0,0,0,0.85)"
                  />
                  <text
                    x="0"
                    y="0"
                    fill="#d1d5db"
                    fontSize="12"
                    fontWeight="bold"
                    textAnchor="middle"
                    dominantBaseline="central"
                  >
                    {edge.label}
                  </text>
                </g>
              )}
            </g>
          );
        })}

        {/* 2. Nodes Layout Layer */}
        {finalNodes.map((node: any) => {
          const isCurrentActive = activeNodes.includes(node.id);
          const isConfiguredAccept = acceptStates.includes(node.id);
          const isGarbage = node.id === 'garbage';

          // Scan edge sequence history to determine if a path passed through this state
          const hasPassedThroughNode = allActiveEdges.some(
            (ae: any) => ae.source === node.id || ae.target === node.id
          );
          const acceptedEndpointSet = new Set<string>(acceptedEndpointStates);
          const rejectedEndpointSet = new Set<string>(rejectedEndpointStates.filter((id: string) => !acceptedEndpointSet.has(id)));
          const hasConversionEndpoints = acceptedEndpointSet.size > 0 || rejectedEndpointSet.size > 0;
          const isTerminalEndpoint = isTerminal && (
            hasConversionEndpoints
              ? (acceptedEndpointSet.has(node.id) || rejectedEndpointSet.has(node.id))
              : isCurrentActive
          );
          const isAcceptedEndpoint = isTerminalEndpoint && (hasConversionEndpoints ? acceptedEndpointSet.has(node.id) : isConfiguredAccept);
          const isRejectedEndpoint = isTerminalEndpoint && (hasConversionEndpoints ? rejectedEndpointSet.has(node.id) : !isConfiguredAccept);

          let nodeStroke = '#ffffff';
          let nodeStrokeWidth = 2;
          let nodeFill = '#1e1e1e';

          if (isCurrentActive) {
            if (isTerminal) {
              // For terminal state, prioritize endpoint status over overall acceptance
              if (hasConversionEndpoints) {
                // Use specific endpoint coloring if available
                if (acceptedEndpointSet.has(node.id)) {
                  nodeStroke = '#4caf50';
                  nodeFill = 'rgba(76, 175, 80, 0.15)';
                } else if (rejectedEndpointSet.has(node.id)) {
                  nodeStroke = '#f44336';
                  nodeFill = 'rgba(244, 67, 54, 0.15)';
                } else {
                  nodeStroke = isAccepted ? '#4caf50' : '#f44336';
                  nodeFill = isAccepted ? 'rgba(76, 175, 80, 0.15)' : 'rgba(244, 67, 54, 0.15)';
                }
              } else {
                // No conversion endpoints, use overall acceptance
                nodeStroke = isAccepted ? '#4caf50' : '#f44336'; 
                nodeFill = isAccepted ? 'rgba(76, 175, 80, 0.15)' : 'rgba(244, 67, 54, 0.15)';
              }
              nodeStrokeWidth = 4;
            } else {
              // Live actively running tracking configuration
              nodeStroke = '#2196f3'; 
              nodeStrokeWidth = 3.5;
            }
          } else if (isTerminal && isAcceptedEndpoint) {
            nodeStroke = '#4caf50';
            nodeFill = 'rgba(76, 175, 80, 0.12)';
            nodeStrokeWidth = 3;
          } else if (isTerminal && isRejectedEndpoint) {
            nodeStroke = '#f44336';
            nodeFill = 'rgba(244, 67, 54, 0.12)';
            nodeStrokeWidth = 3;
          } else if (hasPassedThroughNode) {
            // Node has been passed through historically, but is not the current active cursor node
            nodeStroke = '#0288d1';
            nodeStrokeWidth = 2.5;
          } else if (isConfiguredAccept) {
            nodeStroke = '#9ca3af'; 
          }

          // Strict rule mapping for Garbage Sink nodes
          if (isGarbage) {
            if (isTerminal && isRejectedEndpoint) {
              nodeStroke = '#f44336';
              nodeFill = 'rgba(244, 67, 54, 0.25)';
            } else if (!isCurrentActive) {
              nodeStroke = '#ffffff';
            }
          }

          return (
            <g key={`node-wrapper-${node.id}`}>
              <circle
                cx={node.x}
                cy={node.y}
                r={node.radius}
                fill={nodeFill}
                stroke={nodeStroke}
                strokeWidth={nodeStrokeWidth}
                style={{ transition: 'stroke 0.25s, fill 0.25s, stroke-width 0.25s' }}
              />

              {isConfiguredAccept && !isGarbage && (
                <circle
                  cx={node.x}
                  cy={node.y}
                  r={Math.max(node.radius - 4, 0)}
                  fill="transparent"
                  stroke={nodeStroke}
                  strokeWidth={1.25}
                  style={{ transition: 'stroke 0.25s' }}
                />
              )}

              <text
                x={node.x}
                y={node.y}
                textAnchor="middle"
                dy=".3em"
                fill="#ffffff"
                fontSize={isGarbage ? '11' : '16'}
                fontWeight="bold"
              >
                {isGarbage ? 'Garbage' : node.id}
              </text>
            </g>
          );
        })}

        {/* 3. Start State Indicator Arrow (drawn above nodes so the tail stays visible) */}
        {(() => {
          if (!startState) return null;
          const startNode = finalNodes.find((n: any) => n.id === startState);
          if (!startNode) return null;

          const dx = 1 / Math.sqrt(2);
          const dy = 1 / Math.sqrt(2);
          const arrowLength = START_ARROW_LENGTH;
          const startX = startNode.x - arrowLength * dx;
          const startY = startNode.y - arrowLength * dy;
          const endX = startNode.x - startNode.radius * dx;
          const endY = startNode.y - startNode.radius * dy;

          return (
            <line
              x1={startX}
              y1={startY}
              x2={endX}
              y2={endY}
              stroke="#2196f3"
              strokeWidth={2.5}
              markerEnd="url(#arrow-start)"
              opacity={0.95}
            />
          );
        })()}
      </svg>
    </Box>
  );
};
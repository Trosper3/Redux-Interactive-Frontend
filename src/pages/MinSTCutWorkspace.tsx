import React, { useRef, useState, useCallback } from 'react';
import {
  Box, Paper, Button, Typography, CircularProgress, Alert,
  TextField, MenuItem, Select, FormControl, InputLabel, Divider,
} from '@mui/material';
import TopBanner from '../components/TopBanner';

// ─── Types ─────────────────────────────────────────────────────────────────────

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

interface SolutionData {
  sSide: Set<string>;
  raw: string;
  cutCapacity: number;
}

// ─── Default graph — matches C# default instance ───────────────────────────────
// ({1,2,3,4},{((1,2),10),((1,3),2),((2,4),3),((3,4),5)},1,4)

const DEFAULT_GRAPH: FlowGraph = {
  nodes: [
    { id: 'n1', name: '1', x: 150, y: 240, role: 'source' },
    { id: 'n2', name: '2', x: 390, y: 110, role: 'normal' },
    { id: 'n3', name: '3', x: 390, y: 370, role: 'normal' },
    { id: 'n4', name: '4', x: 620, y: 240, role: 'sink'   },
  ],
  edges: [
    { id: 'e1', source: 'n1', target: 'n2', weight: 10, curvature: 0 },
    { id: 'e2', source: 'n1', target: 'n3', weight: 2,  curvature: 0 },
    { id: 'e3', source: 'n2', target: 'n4', weight: 3,  curvature: 0 },
    { id: 'e4', source: 'n3', target: 'n4', weight: 5,  curvature: 0 },
  ],
};

// ─── Geometry (bezier / straight edges with arrowheads) ────────────────────────

const R = 28;

function dist(ax: number, ay: number, bx: number, by: number) {
  return Math.sqrt((bx - ax) ** 2 + (by - ay) ** 2);
}

function edgeGeo(
  src: { x: number; y: number; id?: string },
  tgt: { x: number; y: number; id?: string },
  curv: number,
) {
  // Self-loop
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

// ─── Instance / solution helpers ───────────────────────────────────────────────

function buildInstance(graph: FlowGraph): string | null {
  const src = graph.nodes.find(n => n.role === 'source');
  const snk = graph.nodes.find(n => n.role === 'sink');
  if (!src || !snk) return null;

  const nodeStr = `{${graph.nodes.map(n => n.name).join(',')}}`;
  const nmap = Object.fromEntries(graph.nodes.map(n => [n.id, n.name]));
  const edgeStr = `{${graph.edges
    .map(e => `((${nmap[e.source]},${nmap[e.target]}),${e.weight})`)
    .join(',')}}`;
  return `(${nodeStr},${edgeStr},${src.name},${snk.name})`;
}

function parseSolution(sol: string): Set<string> {
  return new Set(
    sol.trim().replace(/^\{/, '').replace(/\}$/, '')
      .split(',').map(s => s.trim()).filter(Boolean),
  );
}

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

  // ── drag interactions ───────────────────────────────────────────────────────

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

  // ── CRUD ────────────────────────────────────────────────────────────────────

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

  // ── visual helpers ──────────────────────────────────────────────────────────

  const sSide = solution?.sSide ?? null;

  const nodeColors = (n: FlowNode) => {
    if (sSide) return sSide.has(n.name)
      ? { fill: '#b45309', stroke: '#f59e0b' }   // amber — S-side
      : { fill: '#1f2937', stroke: '#374151' };   // dim — T-side
    if (n.role === 'source') return { fill: '#0f766e', stroke: '#2dd4bf' };  // teal
    if (n.role === 'sink')   return { fill: '#6d28d9', stroke: '#a78bfa' };  // violet
    return { fill: '#374151', stroke: '#6b7280' };
  };

  const isCutEdge = (ed: FlowEdge) => {
    if (!sSide) return false;
    const srcName = nmap[ed.source]?.name;
    const tgtName = nmap[ed.target]?.name;
    return !!(srcName && tgtName && sSide.has(srcName) && !sSide.has(tgtName));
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
          <marker id="mstc-arrow" markerWidth="8" markerHeight="8" refX="8" refY="3" orient="auto">
            <path d="M0,0 L0,6 L8,3 z" fill="#6b7280" />
          </marker>
          <marker id="mstc-arrow-cut" markerWidth="8" markerHeight="8" refX="8" refY="3" orient="auto">
            <path d="M0,0 L0,6 L8,3 z" fill="#f59e0b" />
          </marker>
          <marker id="mstc-arrow-dim" markerWidth="8" markerHeight="8" refX="8" refY="3" orient="auto">
            <path d="M0,0 L0,6 L8,3 z" fill="#374151" />
          </marker>
          <marker id="mstc-arrow-preview" markerWidth="8" markerHeight="8" refX="8" refY="3" orient="auto">
            <path d="M0,0 L0,6 L8,3 z" fill="#4b5563" />
          </marker>
        </defs>

        {/* Rubber-band preview while dragging to create an edge */}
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
              markerEnd="url(#mstc-arrow-preview)"
            />
          );
        })()}

        {/* Edges */}
        {graph.edges.map(ed => {
          const s = nmap[ed.source], t = nmap[ed.target];
          if (!s || !t) return null;
          const curv = effectiveCurvature(ed);
          const { path, labelX, labelY, handleX, handleY } = edgeGeo(s, t, curv);
          const cut = isCutEdge(ed);
          // Dim non-cut edges when solution is shown
          const dimmed = !!sSide && !cut;
          const stroke = cut ? '#f59e0b' : dimmed ? '#374151' : '#6b7280';
          const marker = cut ? 'mstc-arrow-cut' : dimmed ? 'mstc-arrow-dim' : 'mstc-arrow';

          return (
            <g key={ed.id}>
              <path
                d={path} fill="none" stroke={stroke}
                strokeWidth={cut ? 2.5 : 1.5}
                strokeDasharray={cut ? '9 5' : undefined}
                markerEnd={`url(#${marker})`}
              />
              {/* Invisible wider hit area for curvature drag handle */}
              <circle cx={handleX} cy={handleY} r={8} fill="transparent" style={{ cursor: 'grab' }} />
              {/* Capacity label */}
              <rect
                x={labelX - 14} y={labelY - 11} width={28} height={22} rx={5}
                fill="#161b22"
                stroke={cut ? '#f59e0b' : dimmed ? '#1f2937' : '#374151'}
                strokeWidth={1}
              />
              <text
                x={labelX} y={labelY + 5}
                textAnchor="middle" fontSize={11} fontWeight={600}
                fill={cut ? '#fbbf24' : dimmed ? '#4b5563' : '#9ca3af'}
              >
                {ed.weight}
              </text>
            </g>
          );
        })}

        {/* Nodes */}
        {graph.nodes.map(n => {
          const { fill, stroke } = nodeColors(n);
          const dimmed = !!sSide && !sSide.has(n.name);
          return (
            <g key={n.id}>
              <circle cx={n.x} cy={n.y} r={R} fill={fill} stroke={stroke} strokeWidth={2} />
              <text
                x={n.x} y={n.y + 5}
                textAnchor="middle" fontSize={13} fontWeight={700}
                fill={dimmed ? '#4b5563' : '#ffffff'}
              >
                {n.name}
              </text>
              {/* Role badge shown when no solution */}
              {!sSide && (n.role === 'source' || n.role === 'sink') && (
                <text
                  x={n.x} y={n.y + R + 14}
                  textAnchor="middle" fontSize={10}
                  fill={n.role === 'source' ? '#2dd4bf' : '#a78bfa'}
                >
                  {n.role}
                </text>
              )}
              {/* S / T badge shown when solution is active */}
              {sSide && (
                <text
                  x={n.x} y={n.y + R + 14}
                  textAnchor="middle" fontSize={10}
                  fill={sSide.has(n.name) ? '#fbbf24' : '#4b5563'}
                >
                  {sSide.has(n.name) ? 'S' : 'T'}
                </text>
              )}
            </g>
          );
        })}

        {/* Legend */}
        {sSide && (
          <g>
            <rect x={8} y={8} width={168} height={56} rx={6} fill="rgba(0,0,0,0.72)" />
            <circle cx={24} cy={26} r={7} fill="#b45309" stroke="#f59e0b" strokeWidth={1.5} />
            <text x={37} y={30} fontSize={11} fill="#fbbf24">S-side (source partition)</text>
            <circle cx={24} cy={48} r={7} fill="#1f2937" stroke="#374151" strokeWidth={1.5} />
            <text x={37} y={52} fontSize={11} fill="#6b7280">T-side (sink partition)</text>
          </g>
        )}
      </svg>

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
              <TextField
                size="small" label="Name" value={menuName}
                onChange={e => setMenuName(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && doCreateNode()}
                autoFocus
              />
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
              <TextField
                size="small" label="Name" value={menuName}
                onChange={e => setMenuName(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && doUpdateNode()}
                autoFocus
              />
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
              <TextField
                size="small" label="Capacity" type="number"
                value={menuWeight}
                onChange={e => setMenuWeight(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter') {
                    if (menu.kind === 'createEdge') doCreateEdge();
                    else doUpdateEdge();
                  }
                }}
                autoFocus
              />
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

// ─── Workspace page ────────────────────────────────────────────────────────────

const MinSTCutWorkspace: React.FC = () => {
  const [graph, setGraph]       = useState<FlowGraph>(DEFAULT_GRAPH);
  const [solution, setSolution] = useState<SolutionData | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError]         = useState<string | null>(null);

  const handleSolve = async () => {
    const instance = buildInstance(graph);
    if (!instance) { setError('Graph must have exactly one source and one sink node.'); return; }
    if (graph.nodes.length < 2) { setError('Graph must have at least 2 nodes.'); return; }

    setIsLoading(true); setError(null); setSolution(null);
    try {
      const res = await fetch('/csharp-api/ProblemProvider/solve?solver=MinSTCutSolver', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(instance),
      });
      if (!res.ok) throw new Error(`C# backend (${res.status}): ${await res.text().catch(() => '')}`);
      const raw: string = await res.json();

      const sSide = parseSolution(raw);
      const nmap  = Object.fromEntries(graph.nodes.map(n => [n.id, n.name]));
      let cutCapacity = 0;
      graph.edges.forEach(e => {
        const s = nmap[e.source], t = nmap[e.target];
        if (s && t && sSide.has(s) && !sSide.has(t)) cutCapacity += e.weight;
      });

      setSolution({ sSide, raw, cutCapacity });
    } catch (e: any) {
      setError(e.message ?? 'Solver failed');
    } finally {
      setIsLoading(false);
    }
  };

  const handleReset = () => { setGraph(DEFAULT_GRAPH); setSolution(null); setError(null); };

  const src = graph.nodes.find(n => n.role === 'source');
  const snk = graph.nodes.find(n => n.role === 'sink');

  const cutEdges = solution
    ? graph.edges.filter(e => {
        const nm = Object.fromEntries(graph.nodes.map(n => [n.id, n.name]));
        return solution.sSide.has(nm[e.source]) && !solution.sSide.has(nm[e.target]);
      })
    : [];

  const nm = Object.fromEntries(graph.nodes.map(n => [n.id, n.name]));

  return (
    <Box sx={{ bgcolor: 'background.default', minHeight: '100vh', pb: 4 }}>
      <TopBanner title="Minimum S-T Cut" />

      <Box sx={{ maxWidth: 940, mx: 'auto', px: 2, pt: 2 }}>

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
            onChange={g => { setGraph(g); setSolution(null); }}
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
          <Paper elevation={0} sx={{ p: 2, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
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
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.75 }}>
              <Typography variant="body2" color="text.secondary">
                <strong style={{ color: '#fbbf24' }}>S-side</strong> (amber): {[...solution.sSide].join(', ')}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                <strong style={{ color: '#6b7280' }}>T-side</strong> (dim): {graph.nodes.filter(n => !solution.sSide.has(n.name)).map(n => n.name).join(', ')}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                <strong style={{ color: '#f59e0b' }}>Cut edges</strong> (dashed):{' '}
                {cutEdges.length === 0
                  ? 'none'
                  : cutEdges.map(e => `${nm[e.source]}→${nm[e.target]} (cap ${e.weight})`).join(', ')}
              </Typography>
            </Box>
            <Typography variant="caption" color="text.disabled" sx={{ display: 'block', mt: 1.5, fontFamily: 'monospace' }}>
              Certificate: {solution.raw}
            </Typography>
          </Paper>
        )}

      </Box>
    </Box>
  );
};

export default MinSTCutWorkspace;

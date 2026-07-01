import React, { useRef, useState, useCallback, useEffect } from 'react';
import { Box, Paper, Typography, TextField, Button, Switch, FormControlLabel } from '@mui/material';
import type { ANode, AEdge, AutomatonData, StepState } from './automatonTypes';

const R = 28;

function dist(ax: number, ay: number, bx: number, by: number) {
  return Math.sqrt((bx - ax) ** 2 + (by - ay) ** 2);
}

// Compute bezier path and label/handle positions.
// For curved edges, start/end points use the actual tangent angle so arrowheads
// land exactly on the node boundary regardless of curvature amount.
function edgeGeo(src: { x: number; y: number; id?: string }, tgt: { x: number; y: number; id?: string }, curv: number) {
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
  const px = -uy, py = ux; // perpendicular (for label offset)

  if (Math.abs(curv) < 0.005) {
    // Straight edge: path ends exactly at node boundary, marker tip (refX=8) is at boundary
    const sx = src.x + ux * R, sy = src.y + uy * R;
    const ex = tgt.x - ux * R,  ey = tgt.y - uy * R;
    return {
      path: `M ${sx} ${sy} L ${ex} ${ey}`,
      labelX: (sx + ex) / 2,
      labelY: (sy + ey) / 2,
      handleX: (sx + ex) / 2,
      handleY: (sy + ey) / 2,
    };
  }

  // Curved edge — compute control point from midpoint + perpendicular offset
  const midX = (src.x + tgt.x) / 2, midY = (src.y + tgt.y) / 2;
  const cpX = midX + px * curv * d, cpY = midY + py * curv * d;

  // Start: depart along direction from src → control point
  const stDx = cpX - src.x, stDy = cpY - src.y;
  const stLen = Math.sqrt(stDx * stDx + stDy * stDy) || 1;
  const sx = src.x + (stDx / stLen) * R, sy = src.y + (stDy / stLen) * R;

  // End: arrive along direction from control point → tgt (approach angle)
  const etDx = tgt.x - cpX, etDy = tgt.y - cpY;
  const etLen = Math.sqrt(etDx * etDx + etDy * etDy) || 1;
  const ex = tgt.x - (etDx / etLen) * R, ey = tgt.y - (etDy / etLen) * R;

  // Bezier midpoint (t=0.5) for label / handle positions
  const hX = 0.25 * sx + 0.5 * cpX + 0.25 * ex;
  const hY = 0.25 * sy + 0.5 * cpY + 0.25 * ey;
  return {
    path: `M ${sx} ${sy} Q ${cpX} ${cpY} ${ex} ${ey}`,
    labelX: hX,
    labelY: hY,
    handleX: hX,
    handleY: hY,
  };
}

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

export interface AutomatonCanvasProps {
  data: AutomatonData;
  onChange: (d: AutomatonData) => void;
  alphabet: string[];
  allowEpsilon?: boolean;
  dfa?: boolean;
  readOnly?: boolean;
  stepOverlay?: StepState | null;
  canvasHeight?: number;
}

const AutomatonCanvas: React.FC<AutomatonCanvasProps> = ({
  data, onChange, alphabet, allowEpsilon = false, dfa = false, readOnly = false, stepOverlay = null, canvasHeight = 480,
}) => {
  const svgRef = useRef<SVGSVGElement>(null);
  const [svgWidth, setSvgWidth]     = useState(900);
  const [menu, setMenu]             = useState<MenuState>(null);
  const [drag, setDrag]             = useState<DragState>({ kind: 'none' });
  const [rubber, setRubber]         = useState<{ x: number; y: number } | null>(null);
  const [menuName, setMenuName]     = useState('');
  const [menuLabel, setMenuLabel]   = useState('');
  const [menuAccept, setMenuAccept] = useState(false);
  const [menuError, setMenuError]   = useState('');

  // Track SVG pixel width so garbage node can be anchored to the bottom-right corner
  useEffect(() => {
    if (!svgRef.current) return;
    const obs = new ResizeObserver(([entry]) => setSvgWidth(entry.contentRect.width));
    obs.observe(svgRef.current);
    return () => obs.disconnect();
  }, []);

  const nmap: Record<string, ANode> = Object.fromEntries(data.nodes.map(n => [n.id, n]));

  // Garbage node — anchored at the top-right corner (matches GraphCanvas convention)
  const garbagePos = { x: Math.max(160, svgWidth - 72), y: 58 };

  const garbageVisible = !!(stepOverlay && (
    stepOverlay.activeNodes.includes('garbage') ||
    (stepOverlay.rejectedEndpointStates ?? []).includes('garbage')
  ));

  // Both edges in a bidirectional pair get the same +0.18 curvature.
  // Their perpendicular vectors already point in opposite directions (A→B vs B→A),
  // so the control points land on opposite sides — one arc curves up, the other down.
  const effectiveCurvature = useCallback((ed: AEdge): number => {
    if (Math.abs(ed.curvature) >= 0.005 || ed.source === ed.target) return ed.curvature;
    const hasReverse = data.edges.some(e2 => e2.source === ed.target && e2.target === ed.source);
    return hasReverse ? 0.18 : 0;
  }, [data.edges]);

  const svgXY = (e: React.MouseEvent) => {
    const r = svgRef.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  const closeMenu = () => { setMenu(null); setMenuError(''); };

  const validateLabel = useCallback((raw: string): string | null => {
    if (alphabet.length === 0) return null;
    const bad = raw.split(',').map(s => s.trim()).filter(s => s && !alphabet.includes(s));
    return bad.length ? `Not in alphabet: ${bad.join(', ')}` : null;
  }, [alphabet]);

  const normalizeLabel = (raw: string) => {
    const t = raw.trim();
    if (!t || ['epsilon', 'eps', 'ε'].includes(t.toLowerCase())) return 'ε';
    return t;
  };

  // ── drag / interaction ──────────────────────────────────────────────────────

  const onMouseDown = useCallback((e: React.MouseEvent<SVGSVGElement>) => {
    if (e.button !== 0) return;
    if (menu) { closeMenu(); return; }
    if (readOnly) return;
    const { x, y } = svgXY(e);

    for (const n of data.nodes) {
      const r = dist(x, y, n.x, n.y);
      if (r <= R) {
        e.preventDefault();
        if (r <= R * 0.65) {
          setDrag({ kind: 'moveNode', id: n.id, ox: x - n.x, oy: y - n.y });
        } else {
          setDrag({ kind: 'createEdge', srcId: n.id, x, y });
          setRubber({ x, y });
        }
        return;
      }
    }

    for (const ed of data.edges) {
      const s = nmap[ed.source], t = nmap[ed.target];
      if (!s || !t) continue;
      const { handleX, handleY } = edgeGeo(s, t, effectiveCurvature(ed));
      if (dist(x, y, handleX, handleY) <= 10) {
        e.preventDefault();
        setDrag({ kind: 'adjustEdge', id: ed.id });
        return;
      }
    }
  }, [data, menu, readOnly, nmap, effectiveCurvature]);

  const onMouseMove = useCallback((e: React.MouseEvent<SVGSVGElement>) => {
    const { x, y } = svgXY(e);
    if (drag.kind === 'moveNode') {
      onChange({ ...data, nodes: data.nodes.map(n => n.id === drag.id ? { ...n, x: x - drag.ox, y: y - drag.oy } : n) });
    } else if (drag.kind === 'createEdge') {
      setRubber({ x, y });
    } else if (drag.kind === 'adjustEdge') {
      const ed = data.edges.find(e2 => e2.id === drag.id);
      if (!ed) return;
      const s = nmap[ed.source], t = nmap[ed.target];
      if (!s || !t || s.id === t.id) return;
      const dx = t.x - s.x, dy = t.y - s.y;
      const d = dist(s.x, s.y, t.x, t.y) || 1;
      const ux = dx / d, uy = dy / d;
      const px = -uy, py = ux;
      const sx = s.x + ux * R, sy = s.y + uy * R;
      const ex2 = t.x - ux * R,  ey2 = t.y - uy * R;
      // (sx+ex2)/2 = (s.x+t.x)/2 = midpoint between centers, which is the cp reference
      const cpX = 2 * x - (sx + ex2) / 2;
      const cpY = 2 * y - (sy + ey2) / 2;
      const midX = (s.x + t.x) / 2, midY = (s.y + t.y) / 2;
      const curvature = ((cpX - midX) * px + (cpY - midY) * py) / d;
      onChange({ ...data, edges: data.edges.map(e2 => e2.id === drag.id ? { ...e2, curvature } : e2) });
    }
  }, [drag, data, onChange, nmap]);

  const onMouseUp = useCallback((e: React.MouseEvent<SVGSVGElement>) => {
    if (drag.kind === 'createEdge') {
      const { x, y } = svgXY(e);
      const tgt = data.nodes.find(n => dist(x, y, n.x, n.y) <= R);
      if (tgt) {
        setMenu({ kind: 'createEdge', srcId: drag.srcId, tgtId: tgt.id, cx: e.clientX, cy: e.clientY });
        setMenuLabel('');
        setMenuError('');
      }
      setRubber(null);
    }
    if (drag.kind !== 'none') setDrag({ kind: 'none' });
  }, [drag, data]);

  const onContextMenu = useCallback((e: React.MouseEvent<SVGSVGElement>) => {
    e.preventDefault();
    if (readOnly) return;
    const { x, y } = svgXY(e);

    const node = data.nodes.find(n => dist(x, y, n.x, n.y) <= R);
    if (node) {
      setMenu({ kind: 'editNode', nodeId: node.id, cx: e.clientX, cy: e.clientY });
      setMenuName(node.name);
      setMenuAccept(node.isAccept);
      return;
    }

    for (const ed of data.edges) {
      const s = nmap[ed.source], t = nmap[ed.target];
      if (!s || !t) continue;
      const { handleX, handleY } = edgeGeo(s, t, effectiveCurvature(ed));
      if (dist(x, y, handleX, handleY) <= 18) {
        setMenu({ kind: 'editEdge', edgeId: ed.id, cx: e.clientX, cy: e.clientY });
        setMenuLabel(ed.label);
        setMenuError('');
        return;
      }
    }

    setMenu({ kind: 'createNode', cx: e.clientX, cy: e.clientY, svgX: x, svgY: y });
    setMenuName('');
    setMenuError('');
  }, [data, readOnly, nmap, effectiveCurvature]);

  // ── CRUD actions ─────────────────────────────────────────────────────────────

  const doCreateNode = () => {
    if (menu?.kind !== 'createNode') return;
    const name = menuName.trim();
    if (!name) { setMenuError('Name is required'); return; }
    if (data.nodes.some(n => n.name === name)) { setMenuError('Name already used'); return; }
    const id = `n${Date.now()}`;
    onChange({ ...data, nodes: [...data.nodes, { id, name, x: menu.svgX, y: menu.svgY, isAccept: false }], startId: data.startId ?? id });
    closeMenu();
  };

  const doUpdateNode = () => {
    if (menu?.kind !== 'editNode') return;
    const name = menuName.trim();
    if (!name) { setMenuError('Name is required'); return; }
    if (data.nodes.some(n => n.id !== menu.nodeId && n.name === name)) { setMenuError('Name already used'); return; }
    onChange({ ...data, nodes: data.nodes.map(n => n.id === menu.nodeId ? { ...n, name, isAccept: menuAccept } : n) });
    closeMenu();
  };

  const doDeleteNode = () => {
    if (menu?.kind !== 'editNode') return;
    const { nodeId } = menu;
    if (nodeId === data.startId) return;
    onChange({ ...data, nodes: data.nodes.filter(n => n.id !== nodeId), edges: data.edges.filter(e => e.source !== nodeId && e.target !== nodeId) });
    closeMenu();
  };

  const doCreateEdge = () => {
    if (menu?.kind !== 'createEdge') return;
    const label = normalizeLabel(menuLabel);
    if (label === 'ε' && !allowEpsilon) { setMenuError('Epsilon not allowed in DFA'); return; }
    if (label !== 'ε') { const err = validateLabel(label); if (err) { setMenuError(err); return; } }

    const { srcId, tgtId } = menu;
    const srcName = nmap[srcId]?.name ?? srcId;
    const tgtName = nmap[tgtId]?.name ?? tgtId;

    // DFA: one outgoing transition per symbol per source state
    if (dfa) {
      const dfaConflict = data.edges.find(e =>
        e.source === srcId && e.target !== tgtId &&
        e.label.split(',').map(l => l.trim()).includes(label)
      );
      if (dfaConflict) {
        const cName = nmap[dfaConflict.target]?.name ?? dfaConflict.target;
        setMenuError(`DFA: "${srcName}" already transitions on "${label}" → "${cName}"`);
        return;
      }
    }

    // Parallel edge from same src → same tgt: merge or error
    const parallel = data.edges.find(e => e.source === srcId && e.target === tgtId);
    if (parallel) {
      const existing = parallel.label.split(',').map(l => l.trim());
      if (existing.includes(label)) {
        setMenuError(`"${srcName}" → "${tgtName}" on "${label}" already exists`);
        return;
      }
      // Merge: combine labels on the existing edge
      onChange({ ...data, edges: data.edges.map(e => e.id === parallel.id ? { ...e, label: [...existing, label].join(',') } : e) });
      closeMenu();
      return;
    }

    onChange({ ...data, edges: [...data.edges, { id: `e${Date.now()}`, source: srcId, target: tgtId, label, curvature: 0 }] });
    closeMenu();
  };

  const doUpdateEdge = () => {
    if (menu?.kind !== 'editEdge') return;
    const ed = data.edges.find(e => e.id === menu.edgeId);
    if (!ed) { closeMenu(); return; }

    // Parse: user may enter a comma-separated list (e.g. "0,1") or a single label
    const parts = menuLabel.split(',').map(s => s.trim()).filter(s => s.length > 0).map(s => normalizeLabel(s));
    if (parts.length === 0) { setMenuError('Label is required'); return; }

    for (const lbl of parts) {
      if (lbl === 'ε' && !allowEpsilon) { setMenuError('Epsilon not allowed in DFA'); return; }
      if (lbl !== 'ε' && alphabet.length > 0 && !alphabet.includes(lbl)) { setMenuError(`Not in alphabet: ${lbl}`); return; }
    }

    const finalLabel = parts.join(',');
    const srcName = nmap[ed.source]?.name ?? ed.source;
    const tgtName = nmap[ed.target]?.name ?? ed.target;

    // DFA: each new label must not appear in any other edge from the same source
    if (dfa) {
      for (const lbl of parts) {
        const conflict = data.edges.find(e =>
          e.id !== ed.id && e.source === ed.source &&
          e.label.split(',').map(l => l.trim()).includes(lbl)
        );
        if (conflict) {
          const cName = nmap[conflict.target]?.name ?? conflict.target;
          setMenuError(`DFA: "${srcName}" already transitions on "${lbl}" → "${cName}"`);
          return;
        }
      }
    }

    // Parallel edge conflict: no other edge from same src → tgt may share any label
    for (const lbl of parts) {
      const conflict = data.edges.find(e =>
        e.id !== ed.id && e.source === ed.source && e.target === ed.target &&
        e.label.split(',').map(l => l.trim()).includes(lbl)
      );
      if (conflict) {
        setMenuError(`"${srcName}" → "${tgtName}" on "${lbl}" already exists in another edge`);
        return;
      }
    }

    onChange({ ...data, edges: data.edges.map(e => e.id === menu.edgeId ? { ...e, label: finalLabel } : e) });
    closeMenu();
  };

  const doDeleteEdge = () => {
    if (menu?.kind !== 'editEdge') return;
    onChange({ ...data, edges: data.edges.filter(e => e.id !== menu.edgeId) });
    closeMenu();
  };

  // ── coloring ─────────────────────────────────────────────────────────────────

  const edgeColor = (ed: AEdge): string => {
    if (!stepOverlay) return '#ff9800';
    const s = nmap[ed.source], t = nmap[ed.target];
    if (!s || !t) return '#ff9800';
    const { activeEdges, allActiveEdges } = stepOverlay;
    // Split merged labels (e.g. "0,1") so coloring matches single-label simulation steps
    const edLabels = ed.label.split(',').map(l => l.trim());
    if (activeEdges.some(ae => ae.source === s.name && ae.target === t.name && edLabels.includes(ae.label))) return '#2196f3';
    if (allActiveEdges.some(ae => ae.source === s.name && ae.target === t.name && edLabels.includes(ae.label))) return '#0288d1';
    return '#ff9800';
  };

  const nodeStyle = (node: ANode) => {
    if (!stepOverlay) return { stroke: '#ff9800', fill: '#1e1e1e', sw: 2 };
    const { activeNodes, allActiveEdges, acceptedEndpointStates = [], rejectedEndpointStates = [], isTerminal } = stepOverlay;
    const nm2 = node.name;
    const isActive = activeNodes.includes(nm2);
    const passed = allActiveEdges.some(ae => ae.source === nm2 || ae.target === nm2);
    if (isActive && isTerminal) {
      if (acceptedEndpointStates.includes(nm2)) return { stroke: '#4caf50', fill: 'rgba(76,175,80,0.2)', sw: 4 };
      if (rejectedEndpointStates.includes(nm2)) return { stroke: '#f44336', fill: 'rgba(244,67,54,0.2)', sw: 4 };
    }
    if (isActive) return { stroke: '#2196f3', fill: 'rgba(33,150,243,0.15)', sw: 3.5 };
    if (passed)   return { stroke: '#0288d1', fill: 'rgba(2,136,209,0.1)',   sw: 2.5 };
    return { stroke: '#9ca3af', fill: '#1e1e1e', sw: 1.5 };
  };

  // Garbage is always a rejection trap — always show red when visible
  const garbageStyle = (): { stroke: string; fill: string; sw: number } => {
    if (!stepOverlay) return { stroke: '#6b7280', fill: '#1e1e1e', sw: 1.5 };
    const { activeNodes } = stepOverlay;
    const isActive = activeNodes.includes('garbage');
    return isActive
      ? { stroke: '#f44336', fill: 'rgba(244,67,54,0.25)', sw: 4 }
      : { stroke: '#f44336', fill: 'rgba(244,67,54,0.12)', sw: 2.5 };
  };

  const markerFor = (color: string) =>
    color === '#2196f3' ? 'url(#arr-blue)' : color === '#0288d1' ? 'url(#arr-dkblue)' : 'url(#arr-orange)';

  const startNode  = data.startId ? nmap[data.startId] : null;
  const noStart    = data.nodes.length > 0 && !data.startId;
  const isAnimating = !!stepOverlay;

  // ── render ───────────────────────────────────────────────────────────────────

  return (
    <Box sx={{ position: 'relative', width: '100%', height: canvasHeight, bgcolor: 'background.default', border: '1px solid', borderColor: 'divider', borderRadius: 2, overflow: 'hidden', userSelect: 'none' }}>
      {noStart && (
        <Box sx={{ position: 'absolute', top: 8, left: '50%', transform: 'translateX(-50%)', zIndex: 10, bgcolor: 'error.dark', color: 'white', px: 2, py: 0.5, borderRadius: 1, fontSize: 13, whiteSpace: 'nowrap' }}>
          No start state — right-click a node → Set as Start State
        </Box>
      )}
      {data.nodes.length === 0 && !readOnly && (
        <Box sx={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', pointerEvents: 'none' }}>
          <Typography color="text.secondary">Right-click to add a state</Typography>
        </Box>
      )}

      <svg
        ref={svgRef}
        width="100%"
        height="100%"
        style={{ cursor: drag.kind === 'moveNode' ? 'grabbing' : 'default' }}
        onMouseDown={onMouseDown}
        onMouseMove={onMouseMove}
        onMouseUp={onMouseUp}
        onMouseLeave={() => { setDrag({ kind: 'none' }); setRubber(null); }}
        onContextMenu={onContextMenu}
      >
        <defs>
          {/* refX=8 places the marker tip exactly at the path endpoint (node boundary) */}
          {[['arr-orange','#ff9800'],['arr-blue','#2196f3'],['arr-dkblue','#0288d1'],['arr-gray','#9ca3af'],['arr-start','#aaaaaa']].map(([id, fill]) => (
            <marker key={id} id={id} markerWidth="8" markerHeight="6" refX="8" refY="3" orient="auto">
              <path d="M0,0 L0,6 L8,3 Z" fill={fill as string} />
            </marker>
          ))}
        </defs>

        {/* rubber-band edge while dragging */}
        {drag.kind === 'createEdge' && rubber && (() => {
          const src = nmap[drag.srcId];
          if (!src) return null;
          return <line x1={src.x} y1={src.y} x2={rubber.x} y2={rubber.y} stroke="#9ca3af" strokeWidth={1.5} strokeDasharray="5,3" markerEnd="url(#arr-gray)" />;
        })()}

        {/* regular edges */}
        {data.edges.map(ed => {
          const s = nmap[ed.source], t = nmap[ed.target];
          if (!s || !t) return null;
          const curv  = effectiveCurvature(ed);
          const geo   = edgeGeo(s, t, curv);
          const color = edgeColor(ed);
          return (
            <g key={ed.id}>
              {/* wide invisible hit-test path */}
              <path d={geo.path} fill="none" stroke="transparent" strokeWidth={18} style={{ cursor: 'pointer' }}
                onContextMenu={e => { e.preventDefault(); e.stopPropagation(); setMenu({ kind: 'editEdge', edgeId: ed.id, cx: e.clientX, cy: e.clientY }); setMenuLabel(ed.label); setMenuError(''); }} />
              <path d={geo.path} fill="none" stroke={color} strokeWidth={2} markerEnd={markerFor(color)} style={{ transition: 'stroke 0.2s', pointerEvents: 'none' }} />
              <g style={{ pointerEvents: 'none' }}>
                <rect x={geo.labelX - (ed.label.length * 7 + 6) / 2} y={geo.labelY - 7} width={ed.label.length * 7 + 6} height={14} rx={2} fill="rgba(0,0,0,0.85)" />
                <text x={geo.labelX} y={geo.labelY} textAnchor="middle" dominantBaseline="central" fill="#d1d5db" fontSize={12} fontWeight="bold">{ed.label}</text>
              </g>
              {!readOnly && !isAnimating && (
                <circle cx={geo.handleX} cy={geo.handleY} r={5} fill="#2a2a2a" stroke="#666" strokeWidth={1} style={{ cursor: 'grab' }} />
              )}
            </g>
          );
        })}

        {/* start-state arrow — always blue, approaches from top-left at 45° */}
        {startNode && (() => {
          const arrowLen = R + 32;
          const d = 1 / Math.sqrt(2);
          return (
            <line
              x1={startNode.x - arrowLen * d} y1={startNode.y - arrowLen * d}
              x2={startNode.x - R * d}        y2={startNode.y - R * d}
              stroke="#2196f3"
              strokeWidth={2}
              markerEnd="url(#arr-blue)"
            />
          );
        })()}

        {/* user-defined nodes */}
        {data.nodes.map(node => {
          const { stroke, fill, sw } = nodeStyle(node);
          return (
            <g key={node.id} style={{ cursor: readOnly ? 'default' : 'pointer' }}>
              {node.isAccept && (
                <circle cx={node.x} cy={node.y} r={R + 5} fill="none" stroke={stroke} strokeWidth={sw * 0.5} style={{ transition: 'stroke 0.2s', pointerEvents: 'none' }} />
              )}
              <circle cx={node.x} cy={node.y} r={R} fill={fill} stroke={stroke} strokeWidth={sw} style={{ transition: 'stroke 0.2s, fill 0.2s' }} />
              <text x={node.x} y={node.y} textAnchor="middle" dominantBaseline="central" fill="#ffffff" fontSize={13} fontWeight="bold" style={{ pointerEvents: 'none', userSelect: 'none' }}>{node.name}</text>
            </g>
          );
        })}

        {/* garbage node — visible only when a trace path reached it */}
        {garbageVisible && (() => {
          const { stroke, fill, sw } = garbageStyle();
          const gx = garbagePos.x, gy = garbagePos.y;
          return (
            <g style={{ pointerEvents: 'none' }}>
              <circle cx={gx} cy={gy} r={R} fill={fill} stroke={stroke} strokeWidth={sw} strokeDasharray="5,3" style={{ transition: 'stroke 0.2s, fill 0.2s' }} />
              <text x={gx} y={gy} textAnchor="middle" dominantBaseline="central" fill="#ffffff" fontSize={11} fontWeight="bold">Garbage</text>
            </g>
          );
        })()}
      </svg>

      {/* ── context menus ───────────────────────────────────────────────────── */}

      {menu?.kind === 'createNode' && (
        <Paper elevation={8} sx={menuSx(menu.cx, menu.cy)}>
          <Typography variant="caption" sx={{ fontWeight: 700, mb: 1, display: 'block', color: 'text.primary' }}>New State</Typography>
          <TextField size="small" label="Name" value={menuName} onChange={e => setMenuName(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && doCreateNode()} autoFocus fullWidth sx={{ mb: 1 }} />
          {menuError && <Typography variant="caption" color="error" sx={{ display: 'block', mb: 1 }}>{menuError}</Typography>}
          <Box sx={{ display: 'flex', gap: 1 }}>
            <Button size="small" variant="contained" onClick={doCreateNode}>Create</Button>
            <Button size="small" onClick={closeMenu}>Cancel</Button>
          </Box>
        </Paper>
      )}

      {menu?.kind === 'editNode' && (() => {
        const isStart = menu.nodeId === data.startId;
        return (
          <Paper elevation={8} sx={menuSx(menu.cx, menu.cy)}>
            <Typography variant="caption" sx={{ fontWeight: 700, mb: 1, display: 'block', color: 'text.primary' }}>Edit State</Typography>
            <TextField size="small" label="Name" value={menuName} onChange={e => setMenuName(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && doUpdateNode()} autoFocus fullWidth sx={{ mb: 1 }} />
            <FormControlLabel control={<Switch size="small" checked={menuAccept} onChange={e => setMenuAccept(e.target.checked)} />}
              label={<Typography variant="caption" color="text.primary">Accept State</Typography>} sx={{ display: 'block', mb: 0.5 }} />
            {!isStart
              ? <Button size="small" fullWidth variant="outlined" sx={{ mb: 1, justifyContent: 'flex-start' }}
                  onClick={() => { onChange({ ...data, startId: menu.nodeId }); closeMenu(); }}>Set as Start State</Button>
              : <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>★ Start state</Typography>}
            {menuError && <Typography variant="caption" color="error" sx={{ display: 'block', mb: 1 }}>{menuError}</Typography>}
            <Box sx={{ display: 'flex', gap: 1 }}>
              <Button size="small" variant="contained" onClick={doUpdateNode}>Save</Button>
              {!isStart && <Button size="small" color="error" variant="outlined" onClick={doDeleteNode}>Delete</Button>}
              <Button size="small" onClick={closeMenu}>Cancel</Button>
            </Box>
          </Paper>
        );
      })()}

      {menu?.kind === 'createEdge' && (
        <Paper elevation={8} sx={menuSx(menu.cx, menu.cy)}>
          <Typography variant="caption" sx={{ fontWeight: 700, mb: 1, display: 'block', color: 'text.primary' }}>
            New Transition: {nmap[menu.srcId]?.name} → {nmap[menu.tgtId]?.name}
          </Typography>
          <TextField size="small" label="Label" value={menuLabel} onChange={e => setMenuLabel(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && doCreateEdge()} autoFocus fullWidth sx={{ mb: 1 }}
            helperText={allowEpsilon ? 'ε / epsilon / eps for epsilon' : undefined} />
          {menuError && <Typography variant="caption" color="error" sx={{ display: 'block', mb: 1 }}>{menuError}</Typography>}
          <Box sx={{ display: 'flex', gap: 1 }}>
            <Button size="small" variant="contained" onClick={doCreateEdge}>Add</Button>
            <Button size="small" onClick={closeMenu}>Cancel</Button>
          </Box>
        </Paper>
      )}

      {menu?.kind === 'editEdge' && (() => {
        const ed = data.edges.find(e => e.id === menu.edgeId);
        const s = ed ? nmap[ed.source] : null, t = ed ? nmap[ed.target] : null;
        return (
          <Paper elevation={8} sx={menuSx(menu.cx, menu.cy)}>
            <Typography variant="caption" sx={{ fontWeight: 700, mb: 1, display: 'block', color: 'text.primary' }}>
              Edit Transition{s && t ? `: ${s.name} → ${t.name}` : ''}
            </Typography>
            <TextField size="small" label="Label" value={menuLabel} onChange={e => setMenuLabel(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && doUpdateEdge()} autoFocus fullWidth sx={{ mb: 1 }}
              helperText={allowEpsilon ? 'ε/epsilon for epsilon; comma-separate multiple' : 'Comma-separate multiple (e.g. 0,1)'} />
            {menuError && <Typography variant="caption" color="error" sx={{ display: 'block', mb: 1 }}>{menuError}</Typography>}
            <Box sx={{ display: 'flex', gap: 1 }}>
              <Button size="small" variant="contained" onClick={doUpdateEdge}>Save</Button>
              <Button size="small" color="error" variant="outlined" onClick={doDeleteEdge}>Delete</Button>
              <Button size="small" onClick={closeMenu}>Cancel</Button>
            </Box>
          </Paper>
        );
      })()}
    </Box>
  );
};

function menuSx(cx: number, cy: number) {
  return {
    position: 'fixed' as const,
    left: cx + 4,
    top: cy + 4,
    p: 1.5,
    zIndex: 9999,
    minWidth: 210,
    bgcolor: 'background.paper',
    border: '1px solid',
    borderColor: 'divider',
  };
}

export default AutomatonCanvas;

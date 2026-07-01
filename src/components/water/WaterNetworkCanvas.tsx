import React, { useRef, useEffect, useCallback, useState } from 'react';
import type { WaterNetwork } from '../../types/WaterNetwork';

// Switch the network panel to Canvas when node+edge count exceeds this.
// SVG is fine below it; Canvas scales better above it (no per-element DOM nodes).
export const CANVAS_NODE_THRESHOLD = 80;

const VB_W = 880;
const VB_H = 640;
const NODE_R = 26;

const C = {
  aquifer:  '#22c55e',
  junction: '#64748b',
  farm:     '#94a3b8',
  sSide:    '#1d4ed8',
  tSide:    '#92400e',
  universal:'#ef4444',
  srcCut:   '#f59e0b',
  snkCut:   '#3b82f6',
  active:   '#facc15',
  selected: '#a855f7',
  normal:   '#475569',
};

function nodeBaseColor(
  id: string, kind: string,
  sourceSide: string[], sinkSide: string[], hasCut: boolean,
): string {
  if (!hasCut) {
    if (kind === 'aquifer' || kind === 'source') return C.aquifer;
    if (kind === 'farm'    || kind === 'sink')   return C.farm;
    return C.junction;
  }
  if (sourceSide.includes(id)) return C.sSide;
  if (sinkSide.includes(id))   return C.tSide;
  return C.junction;
}

export interface WaterNetworkCanvasProps {
  allNodes: Array<{ id: string; kind: string; x?: number; y?: number }>;
  allEdges: Array<{ from: string; to: string; capacity: number; isVirtual: boolean }>;
  network: WaterNetwork;
  universalSet: Set<string>;
  srcCutSet:    Set<string>;
  snkCutSet:    Set<string>;
  activeSet:    Set<string>;
  sourceSide:   string[];
  sinkSide:     string[];
  hasCut:       boolean;
  phase:        string;
  bbSelectedNodeIds: Set<string>;
  hasBB:        boolean;
  getSchedFarmColor: (nodeId: string) => string | null;
  activeFarmsAtT: Set<string> | null;
  selectedPipe: { from: string; to: string } | null;
  hoveredFarmId: string | null;
  edgeFlows:    Record<string, number>;
  formalismLevel: 'kid' | 'student' | 'pro';
  onSelectPipe: (from: string, to: string) => void;
  onHoverFarm:  (farmId: string | null) => void;
  nodeToFarmId: Map<string, string>;
  width?:  number;
  height?: number;
}

export const WaterNetworkCanvas: React.FC<WaterNetworkCanvasProps> = ({
  allNodes, allEdges, network,
  universalSet, srcCutSet, snkCutSet, activeSet,
  sourceSide, sinkSide, hasCut, phase,
  bbSelectedNodeIds, hasBB,
  getSchedFarmColor, activeFarmsAtT,
  selectedPipe, hoveredFarmId, edgeFlows, formalismLevel,
  onSelectPipe, onHoverFarm, nodeToFarmId,
  width = 470, height = 340,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [hoveredEdge, setHoveredEdge] = useState<{ from: string; to: string } | null>(null);

  const sx = width  / VB_W;
  const sy = height / VB_H;
  const scale = Math.min(sx, sy);

  const toC = useCallback((x: number, y: number): [number, number] => [x * sx, y * sy], [sx, sy]);
  const fromC = useCallback((cx: number, cy: number): [number, number] => [cx / sx, cy / sy], [sx, sy]);

  // ── hit-test helpers ──────────────────────────────────────────────────────

  const nodeAt = useCallback((lx: number, ly: number) =>
    allNodes.find(n => {
      const dx = (n.x ?? 0) - lx, dy = (n.y ?? 0) - ly;
      return dx * dx + dy * dy <= NODE_R * NODE_R;
    }), [allNodes]);

  const edgeAt = useCallback((lx: number, ly: number) => {
    for (const e of allEdges) {
      if (e.isVirtual) continue;
      const aN = allNodes.find(n => n.id === e.from);
      const bN = allNodes.find(n => n.id === e.to);
      if (!aN || !bN) continue;
      const ax = aN.x ?? 0, ay = aN.y ?? 0;
      const bx = bN.x ?? 0, by = bN.y ?? 0;
      const dx = bx - ax, dy = by - ay;
      const lenSq = dx * dx + dy * dy;
      if (lenSq < 1) continue;
      const t = Math.max(0, Math.min(1, ((lx - ax) * dx + (ly - ay) * dy) / lenSq));
      const px = ax + t * dx, py = ay + t * dy;
      if ((lx - px) ** 2 + (ly - py) ** 2 <= 100) return e; // 10 px logical tolerance
    }
    return null;
  }, [allNodes, allEdges]);

  // ── draw ─────────────────────────────────────────────────────────────────

  const draw = useCallback((t: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, width, height);

    const r = NODE_R * scale;
    const arrowLen = 8 * scale;

    // ── edges ──
    for (const e of allEdges) {
      const aN = allNodes.find(n => n.id === e.from);
      const bN = allNodes.find(n => n.id === e.to);
      if (!aN || !bN) continue;

      const [ax, ay] = toC(aN.x ?? 0, aN.y ?? 0);
      const [bx, by] = toC(bN.x ?? 0, bN.y ?? 0);
      const dx = bx - ax, dy = by - ay;
      const d = Math.sqrt(dx * dx + dy * dy) || 1;
      const ux = dx / d, uy = dy / d;
      const sx2 = ax + ux * r, sy2 = ay + uy * r;
      const ex = bx - ux * r, ey = by - uy * r;

      const key = `${e.from}|${e.to}`;
      const isSelected  = selectedPipe?.from === e.from && selectedPipe?.to === e.to;
      const isUniversal = universalSet.has(key);
      const isSrcCut    = srcCutSet.has(key);
      const isSnkCut    = snkCutSet.has(key);
      const isActive    = activeSet.has(key) && phase === 'augmenting';
      const isCut       = isSrcCut || isSnkCut || isUniversal;
      const isEHovered  = hoveredEdge?.from === e.from && hoveredEdge?.to === e.to;

      let stroke = e.isVirtual ? '#374151' : C.normal;
      if (isSelected)  stroke = C.selected;
      else if (isUniversal) stroke = C.universal;
      else if (isSrcCut)    stroke = C.srcCut;
      else if (isSnkCut)    stroke = C.snkCut;
      else if (isActive)    stroke = C.active;

      let sw = Math.max(1.5, Math.min(6, e.capacity * 0.5)) * scale;
      if (isUniversal)        sw = 5 * scale;
      else if (isCut)         sw = 3 * scale;

      ctx.save();
      ctx.strokeStyle = stroke;
      ctx.lineWidth = sw;

      if (isActive) {
        ctx.setLineDash([8 * scale, 4 * scale]);
        ctx.lineDashOffset = -(t * 53) % (12 * scale); // ~0.45 s per repeat
      } else if (isCut) {
        ctx.setLineDash([6 * scale, 3 * scale]);
        ctx.globalAlpha = 0.7 + 0.3 * Math.sin(t * Math.PI * 2 * 0.833); // 1.2 s period
      } else {
        ctx.setLineDash([]);
      }

      ctx.beginPath();
      ctx.moveTo(sx2, sy2);
      ctx.lineTo(ex, ey);
      ctx.stroke();

      // arrowhead
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
      const angle = Math.atan2(ey - sy2, ex - sx2);
      ctx.fillStyle = stroke;
      ctx.beginPath();
      ctx.moveTo(ex, ey);
      ctx.lineTo(ex - arrowLen * Math.cos(angle - 0.4), ey - arrowLen * Math.sin(angle - 0.4));
      ctx.lineTo(ex - arrowLen * Math.cos(angle + 0.4), ey - arrowLen * Math.sin(angle + 0.4));
      ctx.closePath();
      ctx.fill();

      // edge label
      const mx = (sx2 + ex) / 2, my = (sy2 + ey) / 2;
      const flowVal = !e.isVirtual && isEHovered && hasCut && key in edgeFlows && formalismLevel !== 'kid'
        ? edgeFlows[key] : null;
      const label = flowVal !== null
        ? `${flowVal}/${e.capacity}`
        : e.isVirtual
          ? (formalismLevel === 'kid' ? '' : (e.capacity < 0 ? '∞' : `${e.capacity}`))
          : `${e.capacity}`;

      if (label) {
        const fs = isEHovered ? 12 : 11;
        ctx.font = `${fs}px sans-serif`;
        if (isEHovered && flowVal !== null) {
          const tw = ctx.measureText(label).width;
          ctx.fillStyle = '#1e293b';
          ctx.globalAlpha = 0.88;
          ctx.fillRect(mx - tw / 2 - 4, my - 22, tw + 8, 16);
          ctx.globalAlpha = 1;
          ctx.fillStyle = '#fbbf24';
        } else {
          ctx.fillStyle = isSelected ? C.selected : e.isVirtual ? '#4b5563' : stroke;
        }
        ctx.textAlign = 'center';
        ctx.fillText(label, mx, my - 9);
      }

      ctx.restore();
    }

    // ── nodes ──
    for (const n of allNodes) {
      const isSink   = n.id === network.sink;
      const isVSrc   = n.id === 'virtual_source';
      const farmId   = (n.kind === 'farm' || n.kind === 'sink') ? nodeToFarmId.get(n.id) : null;
      const isHov    = farmId !== null && farmId === hoveredFarmId;
      const [cx, cy] = toC(n.x ?? 0, n.y ?? 0);
      const nr = (isHov ? NODE_R + 3 : NODE_R) * scale;

      const schedColor  = (n.kind === 'farm' || n.kind === 'sink') ? getSchedFarmColor(n.id) : null;
      const bbOverlay   = hasBB && (n.kind === 'farm' || n.kind === 'sink')
        ? (bbSelectedNodeIds.has(n.id) ? '#15803d' : '#1c2333') : null;
      const scrubActive = activeFarmsAtT?.has(n.id) ? '#facc15' : null;

      const fill   = isSink ? '#1f2937'
        : isVSrc ? '#052e16'
        : scrubActive ?? schedColor ?? bbOverlay
          ?? nodeBaseColor(n.id, n.kind, sourceSide, sinkSide, hasCut);

      const stroke = isHov ? '#facc15'
        : isVSrc ? '#16a34a'
        : hasBB && (n.kind === 'farm' || n.kind === 'sink')
          ? (bbSelectedNodeIds.has(n.id) ? '#4ade80' : '#374151')
          : (n.kind === 'aquifer' || n.kind === 'source') ? '#16a34a'
          : sourceSide.includes(n.id) ? '#3b82f6'
          : sinkSide.includes(n.id) ? '#f59e0b' : '#64748b';

      ctx.save();

      if (isHov) {
        const glow = 4 + 4 * Math.sin(t * Math.PI * 2 * 1.11); // ~0.9 s
        ctx.shadowColor = '#facc15';
        ctx.shadowBlur  = glow;
      }

      ctx.fillStyle   = fill;
      ctx.strokeStyle = stroke;
      ctx.lineWidth   = (isHov ? 3.5 : 2.5) * scale;
      ctx.beginPath();
      ctx.arc(cx, cy, nr, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.shadowBlur = 0;

      // node id label
      const rawLabel = n.id === network.sink ? 'sink'
        : isVSrc ? 'vsrc'
        : n.id.length > 8 ? n.id.replace('_', '\n') : n.id;
      const lines = rawLabel.split('\n');
      ctx.fillStyle  = '#f1f5f9';
      ctx.font       = '10px sans-serif';
      ctx.textAlign  = 'center';
      lines.forEach((line, i) => {
        ctx.fillText(line, cx, cy + 4 + (i - (lines.length - 1) / 2) * 12);
      });

      // kind label below
      ctx.fillStyle = stroke;
      ctx.font      = '9px sans-serif';
      ctx.fillText(isSink ? '(sink)' : isVSrc ? '(vsrc)' : n.kind, cx, cy + nr + 14 * scale);

      // S/T badge above
      if (hasCut && !isSink) {
        ctx.fillStyle = sourceSide.includes(n.id) ? '#93c5fd' : '#fcd34d';
        ctx.font      = '10px sans-serif';
        ctx.fillText(sourceSide.includes(n.id) ? 'S' : 'T', cx, cy - nr - 6 * scale);
      }

      ctx.restore();
    }
  }, [
    allNodes, allEdges, network, universalSet, srcCutSet, snkCutSet, activeSet,
    sourceSide, sinkSide, hasCut, phase, bbSelectedNodeIds, hasBB,
    getSchedFarmColor, activeFarmsAtT, selectedPipe, hoveredFarmId, edgeFlows,
    formalismLevel, hoveredEdge, nodeToFarmId, toC, scale, width, height,
  ]);

  // ── animation loop ────────────────────────────────────────────────────────
  useEffect(() => {
    let id = 0;
    let running = true;
    const start = performance.now();

    function frame(now: number) {
      if (!running) return;
      draw((now - start) / 1000);
      id = requestAnimationFrame(frame);
    }
    id = requestAnimationFrame(frame);
    return () => { running = false; cancelAnimationFrame(id); };
  }, [draw]);

  // ── mouse handlers ────────────────────────────────────────────────────────

  const handleMouseMove = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const [lx, ly] = fromC(e.clientX - rect.left, e.clientY - rect.top);

    const node = nodeAt(lx, ly);
    const fid = (node?.kind === 'farm' || node?.kind === 'sink') ? (nodeToFarmId.get(node.id) ?? null) : null;
    onHoverFarm(fid);

    const edge = edgeAt(lx, ly);
    setHoveredEdge(edge ? { from: edge.from, to: edge.to } : null);
  }, [fromC, nodeAt, edgeAt, nodeToFarmId, onHoverFarm]);

  const handleMouseLeave = useCallback(() => {
    onHoverFarm(null);
    setHoveredEdge(null);
  }, [onHoverFarm]);

  const handleClick = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const [lx, ly] = fromC(e.clientX - rect.left, e.clientY - rect.top);
    const edge = edgeAt(lx, ly);
    if (edge && !edge.isVirtual) onSelectPipe(edge.from, edge.to);
  }, [fromC, edgeAt, onSelectPipe]);

  return (
    <canvas
      ref={canvasRef}
      width={width}
      height={height}
      style={{ display: 'block', cursor: 'pointer' }}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      onClick={handleClick}
    />
  );
};

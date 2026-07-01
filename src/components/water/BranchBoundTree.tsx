import React, { useMemo } from 'react';
import { Box, Paper, Typography } from '@mui/material';
import type { BBTreeNode, BBFrame } from '../../types/WaterNetwork';
import { useWaterCoordination } from './WaterCoordinationContext';

interface Props {
  frames: BBFrame[];
  stepIdx: number;
  incumbentFarms: string[];
}

const NODE_R = 22;
const X_STEP = 88;
const Y_STEP = 100;
const PAD = 44;

function buildPositions(nodes: BBTreeNode[]): Map<string, { x: number; y: number }> {
  if (nodes.length === 0) return new Map();

  const children = new Map<string, string[]>();
  const nodeMap = new Map<string, BBTreeNode>();

  for (const n of nodes) {
    nodeMap.set(n.id, n);
    if (!children.has(n.id)) children.set(n.id, []);
    if (n.parent) {
      if (!children.has(n.parent)) children.set(n.parent, []);
      children.get(n.parent)!.push(n.id);
    }
  }

  const pos = new Map<string, { x: number; y: number }>();
  let col = 0;

  function inorder(id: string): void {
    const kids = children.get(id) ?? [];
    if (kids[0]) inorder(kids[0]);
    const n = nodeMap.get(id)!;
    pos.set(id, { x: col * X_STEP + PAD, y: n.depth * Y_STEP + PAD });
    col++;
    if (kids[1]) inorder(kids[1]);
  }

  for (const n of nodes) {
    if (!n.parent) inorder(n.id);
  }

  return pos;
}

function nodeLabel(n: BBTreeNode): string {
  if (n.included.length === 0) return '∅';
  return n.included.join(',');
}

const LEGEND = [
  { color: '#4c1d95', stroke: '#a855f7', label: 'Current node' },
  { color: '#0f172a', stroke: '#3b82f6', label: 'Explored' },
  { color: '#14532d', stroke: '#4ade80', label: 'Incumbent' },
  { color: '#450a0a', stroke: '#ef4444', label: 'Pruned' },
];

// CSS keyframes injected once into the SVG defs.
const BB_ANIM_CSS = `
  @keyframes bbNodeIn {
    from { transform: scale(0); opacity: 0; }
    to   { transform: scale(1); opacity: 1; }
  }
  @keyframes bbNodePrune {
    0%   { transform: scale(1);    opacity: 1; }
    40%  { transform: scale(1.15); opacity: 0.9; }
    100% { transform: scale(0.55); opacity: 0.45; }
  }
  .bb-node-in {
    transform-box: fill-box;
    transform-origin: center;
    animation: bbNodeIn 0.28s cubic-bezier(0.175, 0.885, 0.32, 1.275) both;
  }
  .bb-node-prune {
    transform-box: fill-box;
    transform-origin: center;
    animation: bbNodePrune 0.42s ease-out forwards;
  }
  .bb-node-hover {
    filter: drop-shadow(0 0 5px rgba(250,204,21,0.7));
  }
`;

export default function BranchBoundTree({ frames, stepIdx, incumbentFarms }: Props) {
  const { hoveredFarmId, setHoveredFarmId } = useWaterCoordination();

  const frame = frames[stepIdx];
  const visibleTree: BBTreeNode[] = frame?.state.tree ?? [];

  const finalTree: BBTreeNode[] = (frames[frames.length - 1])?.state.tree ?? [];
  const stablePos = useMemo(() => buildPositions(finalTree), [finalTree]);

  const visibleIds = new Set(visibleTree.map(n => n.id));
  const prevTree: BBTreeNode[] = (frames[stepIdx - 1]?.state.tree ?? []);
  const prevIds = new Set(prevTree.map(n => n.id));
  const prevPrunedIds = new Set(prevTree.filter(n => n.pruned).map(n => n.id));

  const currentId = [...visibleTree].reverse().find(n => !prevIds.has(n.id))?.id;
  const newlyPrunedIds = new Set(visibleTree.filter(n => n.pruned && !prevPrunedIds.has(n.id)).map(n => n.id));

  const incumbentSet = new Set(incumbentFarms);
  const visibleNodeMap = new Map(visibleTree.map(n => [n.id, n]));

  const svgW = stablePos.size > 0
    ? Math.max(...Array.from(stablePos.values()).map(p => p.x)) + PAD * 2
    : 300;
  const svgH = stablePos.size > 0
    ? Math.max(...Array.from(stablePos.values()).map(p => p.y)) + PAD * 2
    : 180;

  function getNodeFill(n: BBTreeNode): string {
    if (n.id === currentId) return '#4c1d95';
    if (n.pruned) return '#450a0a';
    if (
      frame?.state.isTerminal &&
      n.included.length === incumbentFarms.length &&
      n.included.every(id => incumbentSet.has(id))
    ) return '#14532d';
    return '#0f172a';
  }

  function getNodeStroke(n: BBTreeNode, isHovered: boolean): string {
    if (isHovered) return '#facc15';
    if (n.id === currentId) return '#a855f7';
    if (n.pruned) return '#ef4444';
    if (
      frame?.state.isTerminal &&
      n.included.length === incumbentFarms.length &&
      n.included.every(id => incumbentSet.has(id))
    ) return '#4ade80';
    return '#3b82f6';
  }

  // A tree node is "hover-relevant" if it includes the currently hovered farm.
  function isNodeHighlighted(n: BBTreeNode): boolean {
    return hoveredFarmId !== null && n.included.includes(hoveredFarmId);
  }

  if (frames.length === 0) {
    return (
      <Typography variant="body2" color="text.secondary" sx={{ p: 2 }}>
        Run Phase 2 to see the Branch & Bound tree.
      </Typography>
    );
  }

  const hoveredNode = hoveredFarmId
    ? null  // hover is farm-based; detail shown via highlight, not tooltip
    : null;
  void hoveredNode;

  return (
    <Box sx={{ position: 'relative' }}>
      <Box sx={{ overflowX: 'auto', overflowY: 'auto', maxHeight: 360 }}>
        <svg width={svgW} height={svgH} style={{ display: 'block' }}>
          <defs>
            <style>{BB_ANIM_CSS}</style>
          </defs>

          {/* Edges */}
          {finalTree.map(n => {
            if (!n.parent || !visibleIds.has(n.id)) return null;
            const a = stablePos.get(n.id);
            const b = stablePos.get(n.parent);
            if (!a || !b) return null;
            const vn = visibleNodeMap.get(n.id);
            const isPruned = vn?.pruned ?? false;
            return (
              <line key={`e-${n.id}`}
                x1={b.x} y1={b.y} x2={a.x} y2={a.y}
                stroke={isPruned ? '#7f1d1d' : '#1e3a5f'}
                strokeWidth={isPruned ? 1 : 1.5}
                strokeDasharray={isPruned ? '4 3' : undefined}
                style={{ opacity: 0.8, transition: 'stroke 0.3s' }}
              />
            );
          })}

          {/* Nodes */}
          {finalTree.map(n => {
            if (!visibleIds.has(n.id)) return null;
            const p = stablePos.get(n.id);
            if (!p) return null;
            const vn = visibleNodeMap.get(n.id) ?? n;
            const isHov = isNodeHighlighted(vn);
            const fill = getNodeFill(vn);
            const stroke = getNodeStroke(vn, isHov);
            const label = nodeLabel(vn);
            const isCurrent = n.id === currentId;
            const isNewlyPruned = newlyPrunedIds.has(n.id);

            const animClass = isCurrent ? 'bb-node-in'
              : isNewlyPruned ? 'bb-node-prune'
              : undefined;

            return (
              <g key={n.id}
                className={isHov ? 'bb-node-hover' : undefined}
                onMouseEnter={() => {
                  // Hover a tree node → broadcast the first farm in its set
                  if (vn.included.length > 0) setHoveredFarmId(vn.included[0]);
                }}
                onMouseLeave={() => setHoveredFarmId(null)}
                style={{ cursor: 'pointer' }}>
                <g className={animClass}>
                  {vn.pruned && (
                    <line
                      x1={p.x - NODE_R * 0.8} y1={p.y}
                      x2={p.x + NODE_R * 0.8} y2={p.y}
                      stroke="#ef4444" strokeWidth={2.5}
                    />
                  )}
                  <circle
                    cx={p.x} cy={p.y} r={NODE_R}
                    fill={fill} stroke={stroke}
                    strokeWidth={isCurrent ? 2.5 : isHov ? 2.5 : 1.5}
                    style={{ transition: 'fill 0.3s, stroke 0.3s, stroke-width 0.2s' }}
                  />
                  <text x={p.x} y={p.y - 5} textAnchor="middle" fontSize={8}
                    fill="#e2e8f0" style={{ pointerEvents: 'none', userSelect: 'none' }}>
                    {label.length > 10 ? label.slice(0, 9) + '…' : label}
                  </text>
                  <text x={p.x} y={p.y + 9} textAnchor="middle" fontSize={7.5}
                    fill="#94a3b8" style={{ pointerEvents: 'none', userSelect: 'none' }}>
                    b={vn.bound}
                  </text>
                </g>

                {/* Prune tooltip on hover */}
                {vn.pruned && isHov && (
                  <foreignObject x={p.x + NODE_R + 4} y={p.y - 24} width={160} height={48}>
                    <div style={{
                      background: '#2a2a2a', border: '1px solid #ef4444',
                      borderRadius: 4, padding: '2px 6px', fontSize: 10, color: '#fca5a5',
                      lineHeight: 1.4,
                    }}>
                      bound {vn.bound} ≤ incumbent → pruned
                    </div>
                  </foreignObject>
                )}
              </g>
            );
          })}
        </svg>
      </Box>

      {/* Legend */}
      <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', mt: 1, px: 1 }}>
        {LEGEND.map(({ color, stroke, label }) => (
          <Box key={label} sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
            <Box sx={{
              width: 14, height: 14, borderRadius: '50%',
              bgcolor: color, border: `2px solid ${stroke}`,
            }} />
            <Typography variant="caption" color="text.secondary">{label}</Typography>
          </Box>
        ))}
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
          <Box sx={{
            width: 14, height: 14, borderRadius: '50%',
            bgcolor: '#0f172a', border: '2px solid #facc15',
          }} />
          <Typography variant="caption" color="text.secondary">Hover highlight</Typography>
        </Box>
      </Box>
    </Box>
  );
}

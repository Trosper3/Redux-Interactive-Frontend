import React, { useMemo } from 'react';
import type { CanvasProps } from './canvasRegistry';

export const GraphBuilderCanvas: React.FC<CanvasProps> = ({ stepFrame, width = '100%', height = '100%' }) => {
  const state = (stepFrame?.state ?? {}) as any;
  const nodes: string[] = Array.isArray(state.nodes) ? state.nodes : [];
  const edges: Array<{ source: string; target: string }> = Array.isArray(state.edges) ? state.edges : [];
  const coloring: Record<string, number> = state.coloring || {};
  const lockedNodes: string[] = Array.isArray(state.lockedNodes) ? state.lockedNodes : [];
  const palette: string[] = Array.isArray(state.colorPalette) && state.colorPalette.length > 0
    ? state.colorPalette
    : ['#e53935', '#8e24aa', '#1e88e5', '#43a047', '#fb8c00', '#00acc1'];

  const layout = useMemo(() => {
    const radius = 180;
    const center = 220;
    return nodes.map((node, index) => {
      const angle = (index / Math.max(1, nodes.length)) * Math.PI * 2 - Math.PI / 2;
      return {
        id: node,
        x: center + radius * Math.cos(angle),
        y: center + radius * Math.sin(angle),
      };
    });
  }, [nodes]);

  const lookup = new Map(layout.map(node => [node.id, node]));

  return (
    <div style={{ width, height, minHeight: 360, borderRadius: 16, overflow: 'hidden', border: '1px solid rgba(255,255,255,0.12)', background: 'linear-gradient(180deg, rgba(17,24,39,0.98), rgba(8,15,26,0.98))', color: 'white' }}>
      <div style={{ padding: '14px 16px', borderBottom: '1px solid rgba(255,255,255,0.08)', display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
        <div>
          <div style={{ fontSize: 12, letterSpacing: 1.1, textTransform: 'uppercase', color: '#90caf9', fontWeight: 700 }}>Graph Builder</div>
          <div style={{ fontSize: 15, fontWeight: 700 }}>{state.message || 'Color nodes while staying inside the palette limit.'}</div>
        </div>
        <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.78)' }}>
          {lockedNodes.length > 0 ? `Locked: ${lockedNodes.join(', ')}` : 'No nodes locked yet'}
        </div>
      </div>
      <svg viewBox="0 0 440 440" width="100%" height="calc(100% - 58px)" preserveAspectRatio="xMidYMid meet">
        <defs>
          <marker id="arrow-head" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
            <path d="M 0 0 L 10 5 L 0 10 z" fill="rgba(255,255,255,0.35)" />
          </marker>
        </defs>
        {edges.map((edge, index) => {
          const source = lookup.get(edge.source);
          const target = lookup.get(edge.target);
          if (!source || !target) return null;
          return (
            <line
              key={`${edge.source}-${edge.target}-${index}`}
              x1={source.x}
              y1={source.y}
              x2={target.x}
              y2={target.y}
              stroke="rgba(255,255,255,0.22)"
              strokeWidth={2}
              markerEnd="url(#arrow-head)"
            />
          );
        })}
        {layout.map(node => {
          const colorIndex = coloring[node.id] ?? 0;
          const fill = palette[colorIndex % palette.length];
          const locked = lockedNodes.includes(node.id);
          return (
            <g key={node.id} transform={`translate(${node.x}, ${node.y})`}>
              <circle r={28} fill={locked ? 'rgba(255,255,255,0.12)' : fill} stroke={locked ? '#ffd54f' : 'rgba(255,255,255,0.75)'} strokeWidth={locked ? 4 : 2} />
              <text textAnchor="middle" y={5} fontSize={12} fontWeight={700} fill="white">
                {node.id}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
};

export default GraphBuilderCanvas;

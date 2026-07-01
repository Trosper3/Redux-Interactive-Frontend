import React from 'react';
import { Box, Typography } from '@mui/material';
import type { ScheduleFrame, ScheduleBin } from '../../types/WaterNetwork';
import { useWaterCoordination } from './WaterCoordinationContext';

interface Props {
  frame: ScheduleFrame | null;
  prevFrame?: ScheduleFrame | null;
}

const SCALE_H = 260;
const BIN_W   = 80;
const BIN_GAP = 20;
const PAD_L   = 48;
const PAD_B   = 36;
const PAD_T   = 24;
const PAD_GAP = 60;

const FARM_COLORS = [
  '#1e88e5', '#43a047', '#fb8c00', '#8e24aa',
  '#00acc1', '#e53935', '#fdd835', '#6d4c41',
];

const BIN_ANIM_CSS = `
  @keyframes binBlockIn {
    from { opacity: 0; transform: scaleY(0.1); }
    to   { opacity: 1; transform: scaleY(1);   }
  }
  .bin-block-in {
    transform-origin: bottom;
    transform-box: fill-box;
    animation: binBlockIn 0.32s cubic-bezier(0.25, 0.46, 0.45, 0.94) both;
  }
  .bin-block-hover {
    filter: drop-shadow(0 0 4px rgba(250,204,21,0.8));
  }
`;

export default function BinView({ frame, prevFrame }: Props) {
  const { hoveredFarmId, setHoveredFarmId } = useWaterCoordination();

  if (!frame) {
    return (
      <Box sx={{ p: 2, color: 'text.secondary', fontSize: 13 }}>
        Run Phase 3 (bin-packing) to see the daily quota view.
      </Box>
    );
  }

  const { bins = [], dailyQuota = 1, activeFarmId, activeBinIndex } = frame.state;
  const quota = Math.max(dailyQuota, 1);
  const numBins = Math.max(bins.length, 1);
  const svgW = PAD_L + numBins * (BIN_W + BIN_GAP) + PAD_GAP;
  const svgH = PAD_T + SCALE_H + PAD_B;

  // Stable farm-color map.
  const allFarmIds: string[] = [];
  const seen = new Set<string>();
  for (const b of bins) {
    for (const item of b.farms) {
      if (!seen.has(item.id)) { allFarmIds.push(item.id); seen.add(item.id); }
    }
  }
  const farmColor = (id: string) =>
    FARM_COLORS[allFarmIds.indexOf(id) % FARM_COLORS.length];

  // Detect farms that are new in this frame vs prevFrame (for E.3 animation).
  const prevFarmSet = new Set<string>();
  for (const b of prevFrame?.state.bins ?? []) {
    for (const item of b.farms) prevFarmSet.add(item.id);
  }

  const pxPerUnit = SCALE_H / quota;

  return (
    <Box>
      <svg width={svgW} height={svgH} style={{ display: 'block', overflow: 'visible' }}>
        <defs>
          <style>{BIN_ANIM_CSS}</style>
        </defs>

        {/* Quota reference line */}
        <line
          x1={PAD_L - 4} y1={PAD_T}
          x2={PAD_L + numBins * (BIN_W + BIN_GAP)} y2={PAD_T}
          stroke="#ef4444" strokeWidth={2} strokeDasharray="6 3"
        />
        <text x={PAD_L - 8} y={PAD_T + 4} textAnchor="end" fontSize={10} fill="#ef4444">
          {quota}
        </text>
        <text x={PAD_L - 8} y={PAD_T + SCALE_H + 4} textAnchor="end" fontSize={10} fill="#94a3b8">
          0
        </text>

        {bins.map((bin: ScheduleBin, bi: number) => {
          const bx = PAD_L + bi * (BIN_W + BIN_GAP);
          const isActive = activeBinIndex === bi;

          let yOffset = 0;
          const blocks: React.ReactNode[] = [];
          for (const item of bin.farms) {
            const itemH = Math.max(item.demand * pxPerUnit, 14);
            const by = PAD_T + SCALE_H - yOffset - itemH;
            const active = activeFarmId === item.id && isActive;
            const isNew = !prevFarmSet.has(item.id);
            const isHovered = hoveredFarmId === item.id;

            blocks.push(
              <g key={item.id}
                className={isHovered ? 'bin-block-hover' : undefined}
                onMouseEnter={() => setHoveredFarmId(item.id)}
                onMouseLeave={() => setHoveredFarmId(null)}
                style={{ cursor: 'default' }}>
                <rect
                  x={bx} y={by} width={BIN_W} height={itemH}
                  fill={farmColor(item.id)}
                  stroke={isHovered ? '#facc15' : active ? '#facc15' : 'rgba(0,0,0,0.3)'}
                  strokeWidth={isHovered || active ? 2.5 : 1}
                  rx={2}
                  className={isNew ? 'bin-block-in' : undefined}
                  style={{ transition: 'fill 0.3s' }}
                />
                {itemH >= 16 && (
                  <text
                    x={bx + BIN_W / 2} y={by + itemH / 2 + 4}
                    textAnchor="middle" fontSize={10} fill="#fff"
                    style={{ pointerEvents: 'none', userSelect: 'none' }}>
                    {item.id} ({item.demand})
                  </text>
                )}
              </g>
            );
            yOffset += itemH;
          }

          const binH = Math.min(bin.usedCapacity * pxPerUnit, SCALE_H);
          return (
            <g key={bin.index}>
              <rect
                x={bx} y={PAD_T} width={BIN_W} height={SCALE_H}
                fill="rgba(30,41,59,0.6)" stroke={isActive ? '#a855f7' : '#334155'}
                strokeWidth={isActive ? 2 : 1} rx={3}
              />
              {blocks}
              <text
                x={bx + BIN_W / 2} y={PAD_T + SCALE_H - binH - 4}
                textAnchor="middle" fontSize={9} fill="#94a3b8">
                {bin.usedCapacity}/{quota}
              </text>
              <text
                x={bx + BIN_W / 2} y={PAD_T + SCALE_H + 16}
                textAnchor="middle" fontSize={11} fill={isActive ? '#a855f7' : '#64748b'}>
                Day {bi}
              </text>
            </g>
          );
        })}

        <text
          x={PAD_L + numBins * (BIN_W + BIN_GAP) + 6}
          y={PAD_T + 4} fontSize={10} fill="#ef4444">
          quota
        </text>
      </svg>

      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mt: 1 }}>
        {allFarmIds.map(id => (
          <Box key={id}
            sx={{ display: 'flex', alignItems: 'center', gap: 0.5, cursor: 'default' }}
            onMouseEnter={() => setHoveredFarmId(id)}
            onMouseLeave={() => setHoveredFarmId(null)}>
            <Box sx={{
              width: 12, height: 12, bgcolor: farmColor(id), borderRadius: 0.5,
              outline: hoveredFarmId === id ? '2px solid #facc15' : undefined,
            }} />
            <Typography variant="caption" color="text.secondary">{id}</Typography>
          </Box>
        ))}
      </Box>
    </Box>
  );
}

import React from 'react';
import { Box, Typography } from '@mui/material';
import type { ScheduleFrame, ScheduleEntry } from '../../types/WaterNetwork';
import { useWaterCoordination } from './WaterCoordinationContext';

interface Props {
  frame: ScheduleFrame | null;
  prevFrame?: ScheduleFrame | null;
  scrubberT?: number;  // optional time-scrubber value (hrs) for D.3 highlight
}

const SLOT_H   = 40;
const SLOT_GAP = 8;
const PAD_L    = 52;
const PAD_T    = 28;
const PAD_B    = 16;
const PAD_R    = 24;
const CANVAS_W = 580;

const FARM_COLORS = [
  '#1e88e5', '#43a047', '#fb8c00', '#8e24aa',
  '#00acc1', '#e53935', '#fdd835', '#6d4c41',
];

const GANTT_ANIM_CSS = `
  @keyframes ganttBlockIn {
    from { opacity: 0; transform: scaleX(0); }
    to   { opacity: 1; transform: scaleX(1); }
  }
  .gantt-block-in {
    transform-origin: left;
    transform-box: fill-box;
    animation: ganttBlockIn 0.3s ease-out both;
  }
  .gantt-block-hover {
    filter: drop-shadow(0 0 4px rgba(250,204,21,0.8));
  }
  @keyframes ganttScrubLine {
    0%,100% { opacity: 0.8; }
    50%      { opacity: 1;   }
  }
  .gantt-scrub-line {
    animation: ganttScrubLine 1.2s ease-in-out infinite;
  }
`;

export default function GanttView({ frame, prevFrame, scrubberT }: Props) {
  const { hoveredFarmId, setHoveredFarmId } = useWaterCoordination();

  if (!frame) {
    return (
      <Box sx={{ p: 2, color: 'text.secondary', fontSize: 13 }}>
        Run Phase 3 (job-shop) to see the Gantt chart.
      </Box>
    );
  }

  const { schedule = [], horizon = 24, activeFarmId } = frame.state;
  const h = Math.max(horizon, 1);

  const maxSlot = schedule.length > 0 ? Math.max(...schedule.map(e => e.slot)) : 0;
  const numSlots = maxSlot + 1;
  const plotW = CANVAS_W - PAD_L - PAD_R;
  const pxPerHr = plotW / h;

  // Stable farm color order.
  const farmOrder: string[] = [];
  const seenFarms = new Set<string>();
  for (const e of schedule) {
    if (!seenFarms.has(e.farmId)) { farmOrder.push(e.farmId); seenFarms.add(e.farmId); }
  }
  const farmColor = (id: string) =>
    FARM_COLORS[farmOrder.indexOf(id) % FARM_COLORS.length];

  // Detect new entries for E.3 animation.
  const prevFarmIds = new Set((prevFrame?.state.schedule ?? []).map(e => e.farmId));

  const svgH = PAD_T + numSlots * (SLOT_H + SLOT_GAP) + PAD_B;

  const tickStep = h <= 12 ? 1 : h <= 24 ? 4 : 8;
  const ticks: number[] = [];
  for (let t = 0; t <= h; t += tickStep) ticks.push(t);

  // D.3: farms active at scrubberT.
  const activatAtT = scrubberT !== undefined
    ? new Set(schedule.filter(e => e.startHr <= scrubberT && scrubberT < e.endHr).map(e => e.farmId))
    : null;

  return (
    <Box>
      <svg width={CANVAS_W} height={svgH} style={{ display: 'block', overflow: 'visible' }}>
        <defs>
          <style>{GANTT_ANIM_CSS}</style>
        </defs>

        {/* Time axis */}
        {ticks.map(t => {
          const tx = PAD_L + t * pxPerHr;
          return (
            <g key={t}>
              <line x1={tx} y1={PAD_T - 4} x2={tx} y2={PAD_T + numSlots * (SLOT_H + SLOT_GAP)}
                stroke="#1e293b" strokeWidth={1} />
              <text x={tx} y={PAD_T - 8} textAnchor="middle" fontSize={9} fill="#64748b">
                {t}h
              </text>
            </g>
          );
        })}

        {/* Slot rows */}
        {Array.from({ length: numSlots }, (_, slot) => {
          const sy = PAD_T + slot * (SLOT_H + SLOT_GAP);
          const entries = schedule.filter(e => e.slot === slot);
          return (
            <g key={slot}>
              <rect x={PAD_L} y={sy} width={plotW} height={SLOT_H}
                fill="rgba(30,41,59,0.5)" rx={3} />
              <text x={PAD_L - 6} y={sy + SLOT_H / 2 + 4}
                textAnchor="end" fontSize={11} fill="#94a3b8">
                Slot {slot}
              </text>
              {entries.map((e: ScheduleEntry) => {
                const bx = PAD_L + e.startHr * pxPerHr;
                const bw = Math.max((e.endHr - e.startHr) * pxPerHr - 2, 4);
                const isActive = activeFarmId === e.farmId;
                const isNew = !prevFarmIds.has(e.farmId);
                const isHovered = hoveredFarmId === e.farmId;
                const isAtT = activatAtT?.has(e.farmId) ?? false;

                return (
                  <g key={e.farmId}
                    className={isHovered ? 'gantt-block-hover' : undefined}
                    onMouseEnter={() => setHoveredFarmId(e.farmId)}
                    onMouseLeave={() => setHoveredFarmId(null)}
                    style={{ cursor: 'default' }}>
                    <rect
                      x={bx} y={sy + 4} width={bw} height={SLOT_H - 8}
                      fill={isAtT ? '#facc15' : farmColor(e.farmId)}
                      stroke={isHovered ? '#facc15' : isActive ? '#facc15' : 'rgba(0,0,0,0.25)'}
                      strokeWidth={isHovered || isActive ? 2.5 : 1}
                      rx={3}
                      className={isNew ? 'gantt-block-in' : undefined}
                      style={{ transition: 'fill 0.3s' }}
                    />
                    {bw >= 30 && (
                      <text x={bx + bw / 2} y={sy + SLOT_H / 2 + 4}
                        textAnchor="middle" fontSize={10}
                        fill={isAtT ? '#1e293b' : '#fff'}
                        style={{ pointerEvents: 'none', userSelect: 'none' }}>
                        {e.farmId}
                      </text>
                    )}
                    <text x={bx + bw / 2} y={sy + SLOT_H - 2}
                      textAnchor="middle" fontSize={8} fill="rgba(255,255,255,0.6)"
                      style={{ pointerEvents: 'none' }}>
                      {e.startHr.toFixed(1)}–{e.endHr.toFixed(1)}
                    </text>
                  </g>
                );
              })}
            </g>
          );
        })}

        {/* Horizon end line */}
        <line x1={PAD_L + plotW} y1={PAD_T - 4}
          x2={PAD_L + plotW} y2={PAD_T + numSlots * (SLOT_H + SLOT_GAP)}
          stroke="#ef4444" strokeWidth={1.5} strokeDasharray="4 3" />
        <text x={PAD_L + plotW + 4} y={PAD_T + 10} fontSize={9} fill="#ef4444">
          {h}h
        </text>

        {/* D.3: time scrubber line */}
        {scrubberT !== undefined && (
          <line
            x1={PAD_L + scrubberT * pxPerHr}
            y1={PAD_T - 4}
            x2={PAD_L + scrubberT * pxPerHr}
            y2={PAD_T + numSlots * (SLOT_H + SLOT_GAP)}
            stroke="#22d3ee" strokeWidth={2}
            className="gantt-scrub-line"
          />
        )}
      </svg>

      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mt: 0.5 }}>
        {farmOrder.map(id => (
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
        {scrubberT !== undefined && (
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, ml: 1 }}>
            <Box sx={{ width: 12, height: 12, bgcolor: '#22d3ee', borderRadius: 0.5 }} />
            <Typography variant="caption" color="text.secondary">watering at t={scrubberT.toFixed(1)}h</Typography>
          </Box>
        )}
      </Box>
    </Box>
  );
}

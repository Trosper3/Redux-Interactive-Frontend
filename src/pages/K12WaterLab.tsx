import React, { useState } from 'react';
import {
  Box, Button, Chip, Paper, Slider, Step, StepButton, Stepper,
  Typography,
} from '@mui/material';
import { Link } from 'react-router-dom';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import TopBanner from '../components/TopBanner';

// ─── Shared visual helpers ────────────────────────────────────────────────────

const ACCENT = '#22d3ee';
const WIN_GREEN = '#4ade80';
const PENDING = '#94a3b8';

function WinBanner({ children }: { children: React.ReactNode }) {
  return (
    <Box sx={{
      mt: 2, p: 2, borderRadius: 2,
      bgcolor: '#052e16', border: `2px solid ${WIN_GREEN}`,
      display: 'flex', gap: 1, alignItems: 'flex-start',
    }}>
      <CheckCircleIcon sx={{ color: WIN_GREEN, mt: 0.2 }} />
      <Typography variant="body1" sx={{ color: WIN_GREEN, fontWeight: 600 }}>
        {children}
      </Typography>
    </Box>
  );
}

// ─── Exercise 1 ── Find the narrowest pipe ────────────────────────────────────
//
// A simple 4-node network. The user drags one pipe capacity to see how the
// total water flow changes. Only ONE pipe is the real bottleneck; dragging the
// others does nothing past a point. Goal: discover which pipe matters by
// experimenting.

const EX1_PIPES = [
  { id: 'p0', from: 'Aquifer', to: 'Canal A', cap: 7,  x1: 80,  y1: 120, x2: 240, y2: 60  },
  { id: 'p1', from: 'Aquifer', to: 'Canal B', cap: 10, x1: 80,  y1: 120, x2: 240, y2: 180 },
  { id: 'p2', from: 'Canal A', to: 'Farm',    cap: 5,  x1: 240, y1: 60,  x2: 400, y2: 120 },
  { id: 'p3', from: 'Canal B', to: 'Farm',    cap: 6,  x1: 240, y1: 180, x2: 400, y2: 120 },
];

const NODES_EX1 = [
  { id: 'Aquifer', x: 80,  y: 120 },
  { id: 'Canal A', x: 240, y: 60  },
  { id: 'Canal B', x: 240, y: 180 },
  { id: 'Farm',    x: 400, y: 120 },
];

function simpleFlow(caps: Record<string, number>): number {
  // Aquifer → Canal A (cap[p0]) → Farm (cap[p2])
  // Aquifer → Canal B (cap[p1]) → Farm (cap[p3])
  // Two parallel paths
  const pathA = Math.min(caps.p0, caps.p2);
  const pathB = Math.min(caps.p1, caps.p3);
  return pathA + pathB;
}

function Exercise1() {
  const [caps, setCaps] = useState<Record<string, number>>({ p0: 7, p1: 10, p2: 5, p3: 6 });
  const [selected, setSelected] = useState<string | null>(null);
  const [revealed, setRevealed] = useState(false);

  const BASE_FLOW = simpleFlow({ p0: 7, p1: 10, p2: 5, p3: 6 });
  const currentFlow = simpleFlow(caps);
  const flowChange = currentFlow - BASE_FLOW;

  // The real bottleneck is p2 (Canal A → Farm, cap 5) — upgrading it first
  // unlocks additional flow from path A. p3 (cap 6) is next after that.
  const isWinner = flowChange >= 3 && (caps.p2 > 5 || caps.p3 > 6);

  return (
    <Box>
      <Typography variant="h6" sx={{ fontWeight: 700, mb: 0.5 }}>
        Exercise 1 — Find the narrowest pipe
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        This aquifer feeds two canals that both lead to a farm. The farm receives{' '}
        <strong style={{ color: ACCENT }}>{currentFlow} units</strong> of water right now.
        Drag a pipe's slider to make it wider — can you raise the total flow by at least 3?
        Which pipes actually matter?
      </Typography>

      {/* SVG network */}
      <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', alignItems: 'flex-start' }}>
        <svg viewBox="0 0 490 240" width="370" height="180" style={{ display: 'block' }}>
          {EX1_PIPES.map(p => {
            const isSelected = selected === p.id;
            const changed = caps[p.id] !== { p0: 7, p1: 10, p2: 5, p3: 6 }[p.id as keyof typeof caps];
            return (
              <g key={p.id} onClick={() => setSelected(p.id === selected ? null : p.id)}
                style={{ cursor: 'pointer' }}>
                <line x1={p.x1} y1={p.y1} x2={p.x2} y2={p.y2}
                  stroke="transparent" strokeWidth={20} />
                <line x1={p.x1} y1={p.y1} x2={p.x2} y2={p.y2}
                  stroke={isSelected ? ACCENT : changed ? WIN_GREEN : '#475569'}
                  strokeWidth={Math.max(2, caps[p.id] * 0.5)}
                  style={{ transition: 'stroke-width 0.3s, stroke 0.2s' }}
                />
                <text x={(p.x1 + p.x2) / 2} y={(p.y1 + p.y2) / 2 - 8}
                  textAnchor="middle" fontSize={11} fill={changed ? WIN_GREEN : '#94a3b8'}>
                  {caps[p.id]}
                </text>
              </g>
            );
          })}
          {NODES_EX1.map(n => (
            <g key={n.id}>
              <circle cx={n.x} cy={n.y} r={22}
                fill={n.id === 'Aquifer' ? '#166534' : n.id === 'Farm' ? '#92400e' : '#1e3a5f'}
                stroke="#334155" strokeWidth={2} />
              <text x={n.x} y={n.y + 4} textAnchor="middle" fontSize={10} fill="#f1f5f9">
                {n.id}
              </text>
            </g>
          ))}
          {/* Flow indicator */}
          <text x={490 / 2} y={222} textAnchor="middle" fontSize={13} fill={flowChange > 0 ? WIN_GREEN : ACCENT} fontWeight="bold">
            Total flow: {currentFlow}{flowChange > 0 ? ` (+${flowChange})` : ''}
          </text>
        </svg>

        {/* Sliders */}
        <Box sx={{ flex: 1, minWidth: 180 }}>
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>
            Click a pipe on the map, then drag to widen it:
          </Typography>
          {EX1_PIPES.map(p => (
            <Box key={p.id} sx={{ mb: 1.5 }}>
              <Typography variant="caption"
                sx={{ color: selected === p.id ? ACCENT : 'text.secondary' }}>
                {p.from} → {p.to} (width: {caps[p.id]})
              </Typography>
              <Slider
                value={caps[p.id]}
                min={1}
                max={18}
                step={1}
                disabled={selected !== p.id}
                onChange={(_, v) => setCaps(prev => ({ ...prev, [p.id]: v as number }))}
                sx={{
                  color: selected === p.id ? ACCENT : '#334155',
                  mt: 0,
                }}
              />
            </Box>
          ))}
          <Button size="small" variant="outlined" sx={{ mt: 0.5, color: '#64748b', borderColor: '#334155' }}
            onClick={() => { setCaps({ p0: 7, p1: 10, p2: 5, p3: 6 }); setSelected(null); setRevealed(false); }}>
            Reset
          </Button>
        </Box>
      </Box>

      {isWinner && (
        <WinBanner>
          You found it! Widening the smallest pipes (Canal A → Farm, or Canal B → Farm)
          raises the flow. The widest pipe in the whole system can't help if a narrow one
          is downstream. That narrow point is called the <em>bottleneck</em>.
        </WinBanner>
      )}

      {!isWinner && (
        <Box sx={{ mt: 1 }}>
          <Button size="small" onClick={() => setRevealed(v => !v)} sx={{ color: ACCENT, fontSize: 11 }}>
            {revealed ? 'Hide hint' : 'Show hint'}
          </Button>
          {revealed && (
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
              Hint: look for the pipe with the <em>smallest</em> number on each path from
              Aquifer to Farm. Widening a wide pipe won't help if something narrow is in
              the way.
            </Typography>
          )}
        </Box>
      )}
    </Box>
  );
}

// ─── Exercise 2 ── Which farms get water? ─────────────────────────────────────
//
// 4 farms with demands 3, 4, 5, 6. Only 13 units of water available (aquifer).
// User toggles farms on/off. They must figure out which subset fits within the
// quota while maximizing total "crop value".

const FARMS_EX2 = [
  { id: 'f1', name: 'Sun Farm',  demand: 3, value: 60  },
  { id: 'f2', name: 'River Farm', demand: 5, value: 80 },
  { id: 'f3', name: 'Hill Farm',  demand: 6, value: 110 },
  { id: 'f4', name: 'Mesa Farm',  demand: 4, value: 90  },
];

const QUOTA_EX2 = 13;
const BEST_VALUE_EX2 = 60 + 90 + 110; // f1 + f4 + f3 = 260, demand = 13 ✓

function Exercise2() {
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const totalDemand = FARMS_EX2.filter(f => selected.has(f.id)).reduce((s, f) => s + f.demand, 0);
  const totalValue  = FARMS_EX2.filter(f => selected.has(f.id)).reduce((s, f) => s + f.value, 0);
  const overQuota = totalDemand > QUOTA_EX2;
  const isOptimal = totalValue >= BEST_VALUE_EX2 && !overQuota;

  function toggle(id: string) {
    setSelected(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }

  return (
    <Box>
      <Typography variant="h6" sx={{ fontWeight: 700, mb: 0.5 }}>
        Exercise 2 — Which farms get water?
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        Your aquifer can supply <strong style={{ color: ACCENT }}>{QUOTA_EX2} units</strong> of
        water today. Each farm needs a different amount and produces a different crop value.
        Click farms to include them in today's schedule. Fill the quota without going over —
        and try to make as much crop value as possible!
      </Typography>

      {/* Farm cards */}
      <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap', mb: 2 }}>
        {FARMS_EX2.map(f => {
          const on = selected.has(f.id);
          return (
            <Paper key={f.id}
              onClick={() => toggle(f.id)}
              sx={{
                p: 1.5, borderRadius: 2, cursor: 'pointer', minWidth: 120,
                border: `2px solid ${on ? (overQuota ? '#ef4444' : WIN_GREEN) : '#334155'}`,
                bgcolor: on ? (overQuota ? '#1c0a0a' : '#052e16') : '#1e293b',
                transition: 'all 0.2s',
                '&:hover': { borderColor: ACCENT },
              }}>
              <Typography variant="subtitle2" sx={{ fontWeight: 700, color: on ? (overQuota ? '#fca5a5' : WIN_GREEN) : '#94a3b8' }}>
                {f.name}
              </Typography>
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                Water needed: {f.demand}
              </Typography>
              <Typography variant="caption" sx={{ color: '#facc15' }}>
                Crop value: ${f.value}
              </Typography>
            </Paper>
          );
        })}
      </Box>

      {/* Quota bar */}
      <Box sx={{ mb: 1 }}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5 }}>
          <Typography variant="caption" color="text.secondary">Water used: {totalDemand} / {QUOTA_EX2}</Typography>
          <Typography variant="caption" sx={{ color: '#facc15' }}>Crop value: ${totalValue}</Typography>
        </Box>
        <Box sx={{ bgcolor: '#1e293b', borderRadius: 1, height: 16, overflow: 'hidden', position: 'relative' }}>
          <Box sx={{
            height: '100%', borderRadius: 1,
            bgcolor: overQuota ? '#ef4444' : WIN_GREEN,
            width: `${Math.min(100, (totalDemand / QUOTA_EX2) * 100)}%`,
            transition: 'width 0.3s, background-color 0.2s',
          }} />
        </Box>
        {overQuota && (
          <Typography variant="caption" sx={{ color: '#ef4444', mt: 0.25, display: 'block' }}>
            Over quota! Remove a farm to bring it back under {QUOTA_EX2}.
          </Typography>
        )}
      </Box>

      {isOptimal && (
        <WinBanner>
          Perfect! You picked the three farms with the most crop value that still fit within
          {QUOTA_EX2} units. A computer finds this automatically — but it has to try combinations
          like you just did. For thousands of farms, that&apos;s a hard job!
        </WinBanner>
      )}

      {!isOptimal && totalValue > 0 && !overQuota && (
        <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
          Good start — but can you earn more crop value and still stay within {QUOTA_EX2}?
        </Typography>
      )}
    </Box>
  );
}

// ─── Exercise 3 ── Wait, same problem? ────────────────────────────────────────
//
// The "aha" reduction moment. Show the pipe network problem and the farm-quota
// problem side by side and let the user discover they are the same math.

const REDUCTION_STEPS = [
  {
    title: 'The pipe network',
    desc: 'Water flows from the aquifer through canals to farms. The narrowest pipe decides how much can flow.',
    leftLabel: 'Flow problem',
    rightLabel: '',
  },
  {
    title: 'Now look at the farm quota',
    desc: 'You have a fixed daily quota. Each farm uses some of it. You pick which farms run so the total fits.',
    leftLabel: 'Selection problem',
    rightLabel: '',
  },
  {
    title: 'Wait — these are the same math!',
    desc: 'Both problems are asking: how do you pack items into a limited container? The "capacity" is just the quota (or the pipe width). The math is identical — so the same computer code solves both!',
    leftLabel: 'Flow / min-cut',
    rightLabel: '= Farm selection',
  },
];

function ReductionDiagram({ step }: { step: number }) {
  const colors = ['#3b82f6', '#a855f7', '#22d3ee'];
  const c = colors[step] || colors[0];

  if (step === 0) {
    // Pipe network sketch
    return (
      <svg viewBox="0 0 280 120" width="280" height="120">
        {[
          { x1: 30, y1: 60, x2: 110, y2: 30, cap: 7,  label: 'cap 7' },
          { x1: 30, y1: 60, x2: 110, y2: 90, cap: 10, label: 'cap 10' },
          { x1: 110, y1: 30, x2: 200, y2: 60, cap: 5, label: 'cap 5 ★' },
          { x1: 110, y1: 90, x2: 200, y2: 60, cap: 6, label: 'cap 6' },
        ].map((e, i) => (
          <g key={i}>
            <line x1={e.x1} y1={e.y1} x2={e.x2} y2={e.y2}
              stroke={e.label.includes('★') ? '#ef4444' : '#475569'}
              strokeWidth={Math.max(2, e.cap * 0.4)} />
            <text x={(e.x1 + e.x2) / 2} y={(e.y1 + e.y2) / 2 - 5}
              fontSize={9} fill={e.label.includes('★') ? '#fca5a5' : '#94a3b8'} textAnchor="middle">
              {e.label}
            </text>
          </g>
        ))}
        {[{ x: 30, y: 60, lbl: 'Aquifer' }, { x: 110, y: 30, lbl: 'Canal' }, { x: 110, y: 90, lbl: 'Canal' }, { x: 200, y: 60, lbl: 'Farm' }].map(n => (
          <g key={n.lbl + n.x}>
            <circle cx={n.x} cy={n.y} r={16} fill="#1e293b" stroke={c} strokeWidth={1.5} />
            <text x={n.x} y={n.y + 4} textAnchor="middle" fontSize={9} fill="#f1f5f9">{n.lbl}</text>
          </g>
        ))}
        <text x={140} y={115} textAnchor="middle" fontSize={10} fill={c} fontWeight="bold">
          Max flow = 11 (bottleneck: cap 5)
        </text>
      </svg>
    );
  }

  if (step === 1) {
    // Bar chart of farm demands vs quota
    const farms = [
      { id: 'f1', demand: 3, value: 60, selected: true },
      { id: 'f2', demand: 5, value: 80, selected: false },
      { id: 'f3', demand: 6, value: 110, selected: true },
      { id: 'f4', demand: 4, value: 90, selected: true },
    ];
    const quota = 13;
    const selected_demand = farms.filter(f => f.selected).reduce((s, f) => s + f.demand, 0);
    return (
      <svg viewBox="0 0 280 120" width="280" height="120">
        {/* quota line */}
        <line x1={10} y1={20} x2={270} y2={20} stroke="#f59e0b" strokeWidth={1.5} strokeDasharray="4 2" />
        <text x={272} y={24} fontSize={9} fill="#f59e0b">quota ({quota})</text>
        {/* bars */}
        {farms.map((f, i) => {
          const barH = (f.demand / quota) * 85;
          const x = 20 + i * 62;
          return (
            <g key={f.id}>
              <rect x={x} y={105 - barH} width={48} height={barH}
                fill={f.selected ? (c) : '#374151'} rx={3} />
              <text x={x + 24} y={118} textAnchor="middle" fontSize={9} fill="#94a3b8">
                {f.demand}u
              </text>
              {f.selected && (
                <text x={x + 24} y={100 - barH} textAnchor="middle" fontSize={9} fill={c}>✓</text>
              )}
            </g>
          );
        })}
        <text x={140} y={115} textAnchor="middle" fontSize={0} fill="transparent">.</text>
        <text x={5} y={108} fontSize={9} fill="#94a3b8">0</text>
        <text x={140} y={14} textAnchor="middle" fontSize={9} fill={c} fontWeight="bold">
          Used: {selected_demand} / {quota}
        </text>
      </svg>
    );
  }

  // Step 2: side by side with = sign
  return (
    <svg viewBox="0 0 340 100" width="340" height="100">
      {/* Left: pipe icon */}
      <rect x={5} y={30} width={120} height={40} rx={6} fill="#1e3a5f" stroke={c} strokeWidth={1.5} />
      <text x={65} y={48} textAnchor="middle" fontSize={10} fill={c} fontWeight="bold">Pipe network</text>
      <text x={65} y={62} textAnchor="middle" fontSize={9} fill="#94a3b8">"capacity" = pipe width</text>
      {/* = sign */}
      <text x={162} y={55} textAnchor="middle" fontSize={22} fill={WIN_GREEN} fontWeight="bold">=</text>
      {/* Right: bin icon */}
      <rect x={175} y={30} width={155} height={40} rx={6} fill="#1c1d2e" stroke={WIN_GREEN} strokeWidth={1.5} />
      <text x={252} y={48} textAnchor="middle" fontSize={10} fill={WIN_GREEN} fontWeight="bold">Farm selection</text>
      <text x={252} y={62} textAnchor="middle" fontSize={9} fill="#94a3b8">"capacity" = daily quota</text>
      <text x={170} y={95} textAnchor="middle" fontSize={10} fill="#fbbf24" fontWeight="bold">
        Same math → same algorithm!
      </text>
    </svg>
  );
}

function Exercise3() {
  const [step, setStep] = useState(0);

  return (
    <Box>
      <Typography variant="h6" sx={{ fontWeight: 700, mb: 0.5 }}>
        Exercise 3 — Wait, these are the same problem?
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        Click through the reveal below. By the end, you'll see something surprising — a pipe
        network and a farm-selection puzzle are secretly the same math problem!
      </Typography>

      <Paper sx={{ p: 2, borderRadius: 2, bgcolor: '#0f172a', mb: 2 }}>
        <Typography variant="subtitle1" sx={{ fontWeight: 700, color: ACCENT, mb: 0.5 }}>
          Step {step + 1} of 3: {REDUCTION_STEPS[step].title}
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
          {REDUCTION_STEPS[step].desc}
        </Typography>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, flexWrap: 'wrap' }}>
          <ReductionDiagram step={step} />
          {step === 2 && (
            <Box sx={{ flex: 1, minWidth: 180 }}>
              {[
                ['Pipe width', 'Daily water quota'],
                ['Max flow', 'Total farm demand served'],
                ['Bottleneck pipe', 'Binding quota constraint'],
                ['Edmonds-Karp BFS', 'Branch-and-Bound search'],
              ].map(([left, right]) => (
                <Box key={left} sx={{ display: 'flex', gap: 1, mb: 0.75, alignItems: 'center' }}>
                  <Chip label={left} size="small" sx={{ bgcolor: '#1e3a5f', color: '#93c5fd', fontSize: 10 }} />
                  <Typography variant="caption" sx={{ color: '#4ade80' }}>↔</Typography>
                  <Chip label={right} size="small" sx={{ bgcolor: '#052e16', color: '#4ade80', fontSize: 10 }} />
                </Box>
              ))}
            </Box>
          )}
        </Box>
      </Paper>

      <Box sx={{ display: 'flex', gap: 1 }}>
        <Button size="small" variant="outlined" disabled={step === 0}
          onClick={() => setStep(s => s - 1)} sx={{ color: '#64748b', borderColor: '#334155' }}>
          Back
        </Button>
        <Button size="small" variant="contained"
          disabled={step === REDUCTION_STEPS.length - 1}
          onClick={() => setStep(s => s + 1)}
          endIcon={<ArrowForwardIcon />}
          sx={{ bgcolor: ACCENT, color: '#000', '&:hover': { bgcolor: '#06b6d4' } }}>
          {step < REDUCTION_STEPS.length - 2 ? 'Next' : 'Reveal!'}
        </Button>
      </Box>

      {step === REDUCTION_STEPS.length - 1 && (
        <WinBanner>
          This is called a <em>reduction</em>: we transformed one hard problem into another
          that we already know how to solve. Computer scientists do this all the time — and it
          means one clever algorithm can solve dozens of problems in disguise!
        </WinBanner>
      )}
    </Box>
  );
}

// ─── Main page ────────────────────────────────────────────────────────────────

const EXERCISES = [
  { label: 'Narrowest Pipe', component: <Exercise1 /> },
  { label: 'Farm Selection', component: <Exercise2 /> },
  { label: 'Same Problem?', component: <Exercise3 /> },
];

export default function K12WaterLab() {
  const [activeStep, setActiveStep] = useState(0);

  return (
    <Box sx={{ minHeight: '100vh', bgcolor: 'background.default' }}>
      <TopBanner title="Water Allocation Lab — Explorer Edition" />
      <Box sx={{ maxWidth: 900, mx: 'auto', p: 2 }}>

        <Button component={Link} to="/k12" startIcon={<ArrowBackIcon />}
          sx={{ mb: 2, fontWeight: 'bold', color: '#94a3b8' }}>
          Back to K-12 Map
        </Button>

        <Typography variant="h4" sx={{ fontWeight: 800, mb: 0.5 }}>
          💧 Water Allocation Lab
        </Typography>
        <Typography variant="body1" color="text.secondary" sx={{ mb: 2, maxWidth: 620 }}>
          Three quick puzzles that show how a real aquifer's water-delivery problem is secretly
          a classic math puzzle — the same kind computers have been solving for decades.
          No formulas required. Just experiment and see what happens!
        </Typography>

        <Stepper nonLinear activeStep={activeStep} sx={{ mb: 3 }}>
          {EXERCISES.map((ex, i) => (
            <Step key={ex.label}>
              <StepButton onClick={() => setActiveStep(i)}
                sx={{ '& .MuiStepLabel-label': { color: activeStep === i ? ACCENT : '#64748b', fontWeight: activeStep === i ? 700 : 400 } }}>
                {ex.label}
              </StepButton>
            </Step>
          ))}
        </Stepper>

        <Paper sx={{ p: 2.5, borderRadius: 2, minHeight: 360 }}>
          {EXERCISES[activeStep].component}
        </Paper>

        <Box sx={{ display: 'flex', justifyContent: 'space-between', mt: 2 }}>
          <Button variant="outlined" disabled={activeStep === 0}
            onClick={() => setActiveStep(s => s - 1)}
            sx={{ color: '#64748b', borderColor: '#334155' }}>
            Previous
          </Button>
          {activeStep < EXERCISES.length - 1 ? (
            <Button variant="contained"
              onClick={() => setActiveStep(s => s + 1)}
              endIcon={<ArrowForwardIcon />}
              sx={{ bgcolor: ACCENT, color: '#000', '&:hover': { bgcolor: '#06b6d4' } }}>
              Next Exercise
            </Button>
          ) : (
            <Button component={Link} to="/problems/water-allocation" variant="contained"
              sx={{ bgcolor: '#7c3aed', '&:hover': { bgcolor: '#6d28d9' } }}>
              Open the Full Lab →
            </Button>
          )}
        </Box>

        <Box sx={{ mt: 2, p: 1.5, borderRadius: 2, bgcolor: '#0f172a' }}>
          <Typography variant="caption" color="text.secondary">
            Grounded in the Fort Hall Aquifer (Idaho), managed in partnership with ISU and
            the NSF-EPSCoR program. Scenarios are illustrative; no real tribal allocation
            data is shown here.
          </Typography>
        </Box>
      </Box>
    </Box>
  );
}

import React, { useState, useCallback, useRef, useEffect } from 'react';
import {
  Box, Paper, Button, Typography, CircularProgress, Alert,
  Slider, Divider, Chip, IconButton, Tooltip, Select, MenuItem,
  FormControl, InputLabel, ToggleButtonGroup, ToggleButton,
  Dialog, DialogTitle, DialogContent, DialogActions,
  TextField, FormGroup, FormControlLabel, Checkbox, Collapse, Switch,
  Accordion, AccordionSummary, AccordionDetails,
} from '@mui/material';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import SkipNextIcon from '@mui/icons-material/SkipNext';
import SkipPreviousIcon from '@mui/icons-material/SkipPrevious';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import TopBanner from '../components/TopBanner';
import type {
  WaterNetwork, WaterStepFrame, UpgradeResult, BBFrame, ScheduleFrame,
  WaterFarm, WaterNetworkNode, WaterPipe,
} from '../types/WaterNetwork';
import BranchBoundTree from '../components/water/BranchBoundTree';
import BinView from '../components/water/BinView';
import GanttView from '../components/water/GanttView';
import { WaterNetworkCanvas, CANVAS_NODE_THRESHOLD } from '../components/water/WaterNetworkCanvas';
import {
  WaterCoordinationProvider,
  useWaterCoordination,
} from '../components/water/WaterCoordinationContext';
import { useWaterPipeline } from '../hooks/useWaterPipeline';

// ─── Demo network ─────────────────────────────────────────────────────────────

const DEMO_NETWORK: WaterNetwork = {
  nodes: [
    { id: 'aquifer',  kind: 'aquifer',  x: 110, y: 300 },
    { id: 'j_north',  kind: 'junction', x: 310, y: 150 },
    { id: 'j_south',  kind: 'junction', x: 310, y: 450 },
    { id: 'farm_1',   kind: 'farm',     x: 560, y: 80  },
    { id: 'farm_2',   kind: 'farm',     x: 560, y: 230 },
    { id: 'farm_3',   kind: 'farm',     x: 560, y: 380 },
    { id: 'farm_4',   kind: 'farm',     x: 560, y: 520 },
  ],
  pipes: [
    { from: 'aquifer', to: 'j_north', capacity: 7  },
    { from: 'aquifer', to: 'j_south', capacity: 10 },
    { from: 'j_north', to: 'farm_1',  capacity: 5  },
    { from: 'j_north', to: 'farm_2',  capacity: 7  },
    { from: 'j_south', to: 'farm_3',  capacity: 6  },
    { from: 'j_south', to: 'farm_4',  capacity: 4  },
  ],
  farms: [
    { id: 'f1', nodeId: 'farm_1', demand: 4, value: 100, durationHrs: 4, neighbors: ['f2'] },
    { id: 'f2', nodeId: 'farm_2', demand: 5, value: 80,  durationHrs: 3, neighbors: ['f1'] },
    { id: 'f3', nodeId: 'farm_3', demand: 6, value: 120, durationHrs: 5, neighbors: ['f4'] },
    { id: 'f4', nodeId: 'farm_4', demand: 3, value: 90,  durationHrs: 4, neighbors: ['f3'] },
  ],
  source: 'aquifer',
  sink: 'virtual_sink',
};

const VIRTUAL_SINK_POS   = { x: 760, y: 300 };
const VIRTUAL_SOURCE_POS = { x: 80,  y: 300 };
const VIRTUAL_SOURCE_ID  = 'virtual_source';
const NODE_R = 26;

// ─── Geometry helpers ─────────────────────────────────────────────────────────

function nodePos(network: WaterNetwork, id: string) {
  const n = network.nodes.find(n => n.id === id);
  if (n) return { x: n.x ?? 0, y: n.y ?? 0 };
  if (id === network.sink)   return VIRTUAL_SINK_POS;
  if (id === VIRTUAL_SOURCE_ID) return VIRTUAL_SOURCE_POS;
  return { x: 400, y: 300 };
}

function edgePath(ax: number, ay: number, bx: number, by: number, bend?: { cx: number; cy: number }) {
  const dx = bx - ax, dy = by - ay;
  const d = Math.sqrt(dx * dx + dy * dy) || 1;
  const ux = dx / d, uy = dy / d;
  const sx = ax + ux * NODE_R, sy = ay + uy * NODE_R;
  const ex = bx - ux * NODE_R, ey = by - uy * NODE_R;
  if (bend) {
    const path = `M ${sx} ${sy} Q ${bend.cx} ${bend.cy} ${ex} ${ey}`;
    const mx = 0.25 * sx + 0.5 * bend.cx + 0.25 * ex;
    const my = 0.25 * sy + 0.5 * bend.cy + 0.25 * ey;
    return { path, len: d - 2 * NODE_R, mx, my };
  }
  return { path: `M ${sx} ${sy} L ${ex} ${ey}`, len: d - 2 * NODE_R, mx: (sx + ex) / 2, my: (sy + ey) / 2 };
}

// ─── Colour scheme ────────────────────────────────────────────────────────────

const COLOR = {
  aquifer:   '#22c55e',
  junction:  '#64748b',
  farm:      '#94a3b8',
  sSide:     '#1d4ed8',
  tSide:     '#92400e',
  universal: '#ef4444',
  srcCut:    '#f59e0b',
  snkCut:    '#3b82f6',
  active:    '#facc15',
  selected:  '#a855f7',
  normal:    '#475569',
};

function nodeBaseColor(
  id: string, kind: string,
  sourceSide: string[], sinkSide: string[], hasCut: boolean,
) {
  if (!hasCut) {
    if (kind === 'aquifer' || kind === 'source') return COLOR.aquifer;
    if (kind === 'farm'    || kind === 'sink')   return COLOR.farm;
    return COLOR.junction;
  }
  if (sourceSide.includes(id)) return COLOR.sSide;
  if (sinkSide.includes(id))   return COLOR.tSide;
  return COLOR.junction;
}

// ─── E.4 propagation indicator ───────────────────────────────────────────────

const PHASE_LABELS = [
  { key: 'phase1', label: 'Phase 1: Flow', color: '#3b82f6' },
  { key: 'phase2', label: 'Phase 2: Select', color: '#a855f7' },
  { key: 'phase3', label: 'Phase 3: Schedule', color: '#22d3ee' },
] as const;

function PropagationBar({ propagating }: { propagating: string | null }) {
  if (!propagating) return null;
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 1 }}>
      <Typography variant="caption" color="text.secondary" sx={{ mr: 0.5 }}>
        Propagating:
      </Typography>
      {PHASE_LABELS.map(({ key, label, color }) => (
        <React.Fragment key={key}>
          <Chip
            label={label}
            size="small"
            sx={{
              bgcolor: propagating === key ? color : 'transparent',
              color: propagating === key ? '#fff' : color,
              border: `1px solid ${color}`,
              fontSize: 10,
              fontWeight: propagating === key ? 700 : 400,
              animation: propagating === key ? 'propPulse 0.8s ease-in-out infinite' : undefined,
            }}
          />
          {key !== 'phase3' && (
            <Typography variant="caption" sx={{ color: '#334155' }}>→</Typography>
          )}
        </React.Fragment>
      ))}
      <style>{`
        @keyframes propPulse {
          0%,100% { box-shadow: 0 0 0 0 rgba(255,255,255,0.1); }
          50%      { box-shadow: 0 0 8px 2px rgba(255,255,255,0.25); }
        }
      `}</style>
    </Box>
  );
}

// ─── Multi-source helper ──────────────────────────────────────────────────────

function withSources(network: WaterNetwork): WaterNetwork {
  const srcIds = network.nodes
    .filter(n => n.kind === 'source' || n.kind === 'aquifer')
    .map(n => n.id);
  return srcIds.length > 1 ? { ...network, sources: srcIds } : network;
}

// ─── API (Phase 1 standalone) ─────────────────────────────────────────────────

const API = 'http://localhost:8000/api/solve';

async function solvePhase1(network: WaterNetwork): Promise<WaterStepFrame[]> {
  const r = await fetch(API, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ problem_id: 'water-allocation', inputs: withSources(network) }),
  });
  if (!r.ok) throw new Error(`API ${r.status}: ${await r.text()}`);
  return r.json();
}

async function solvePhase2(
  network: WaterNetwork,
  boundMode: 'fractional' | 'network',
  maxFlow?: number,
): Promise<BBFrame[]> {
  const r = await fetch(API, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      problem_id: 'water-allocation',
      inputs: {
        ...withSources(network), phase: 'selection', bound_mode: boundMode,
        ...(maxFlow !== undefined && { max_flow: maxFlow }),
      },
    }),
  });
  if (!r.ok) throw new Error(`API ${r.status}: ${await r.text()}`);
  return r.json();
}

async function solvePhase3(
  network: WaterNetwork,
  mode: string,
  selectedFarms: string[],
  maxFlow?: number,
): Promise<ScheduleFrame[]> {
  const r = await fetch(API, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      problem_id: 'water-allocation',
      inputs: {
        ...withSources(network), phase: 'scheduling', mode,
        selected_farms: selectedFarms,
        ...(maxFlow !== undefined && { daily_quota: maxFlow }),
      },
    }),
  });
  if (!r.ok) throw new Error(`API ${r.status}: ${await r.text()}`);
  return r.json();
}

// ─── Shared dark-field style for editor dialogs ──────────────────────────────

const darkField = {
  '& .MuiInputBase-input': { color: '#f1f5f9' },
  '& .MuiInputLabel-root': { color: '#94a3b8' },
  '& .MuiOutlinedInput-root': {
    '& fieldset': { borderColor: '#334155' },
    '&:hover fieldset': { borderColor: '#475569' },
    '&.Mui-focused fieldset': { borderColor: '#7c3aed' },
  },
} as const;

// ─── Network editor types ─────────────────────────────────────────────────────

type CtxMenuTarget =
  | { kind: 'node';   nodeId: string;           sx: number; sy: number }
  | { kind: 'edge';   from: string; to: string; sx: number; sy: number }
  | { kind: 'canvas'; vx: number; vy: number;  sx: number; sy: number };

type EditTarget =
  | { kind: 'editFarm';   farmId: string }
  | { kind: 'editEdge';   from: string; to: string }
  | { kind: 'addNode';    nodeKind: WaterNetworkNode['kind']; vx: number; vy: number }
  | { kind: 'addEdge';    from: string; to: string }
  | { kind: 'renameNode'; nodeId: string };

// ─── EditFarmModal ────────────────────────────────────────────────────────────

function EditFarmModal({
  farm, allFarms, onApply, onClose,
}: {
  farm: WaterFarm; allFarms: WaterFarm[];
  onApply: (patch: Partial<WaterFarm>) => void;
  onClose: () => void;
}) {
  const [demand, setDemand] = useState(String(farm.demand));
  const [value,  setValue]  = useState(String(farm.value));
  const [dur,    setDur]    = useState(String(farm.durationHrs));
  const [nbrs,   setNbrs]   = useState<string[]>(farm.neighbors);

  const others = allFarms.filter(f => f.id !== farm.id);
  const toggleNbr = (id: string) =>
    setNbrs(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);

  return (
    <Dialog open onClose={onClose} maxWidth="xs" fullWidth
      PaperProps={{ sx: { bgcolor: '#2a2a2a', color: '#f1f5f9' } }}>
      <DialogTitle sx={{ fontSize: 14, fontWeight: 700, pb: 0.5 }}>
        Edit Farm: {farm.id} · {farm.nodeId}
      </DialogTitle>
      <DialogContent sx={{ pt: 1 }}>
        <Box sx={{ display: 'flex', gap: 1.5, mb: 1.5 }}>
          <TextField label="Demand (units)" type="number" size="small" value={demand}
            onChange={e => setDemand(e.target.value)} inputProps={{ min: 1 }}
            sx={{ flex: 1, ...darkField }} />
          <TextField label="Value ($)" type="number" size="small" value={value}
            onChange={e => setValue(e.target.value)} inputProps={{ min: 1 }}
            sx={{ flex: 1, ...darkField }} />
        </Box>
        <TextField label="Duration (hours)" type="number" size="small" fullWidth value={dur}
          onChange={e => setDur(e.target.value)} inputProps={{ min: 0.5, step: 0.5 }}
          sx={{ mb: 1.5, ...darkField }} />
        {others.length > 0 && (
          <>
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.5 }}>
              Scheduling conflicts (cannot run simultaneously):
            </Typography>
            <FormGroup sx={{ pl: 1 }}>
              {others.map(f => (
                <FormControlLabel key={f.id}
                  control={
                    <Checkbox size="small" checked={nbrs.includes(f.id)}
                      onChange={() => toggleNbr(f.id)}
                      sx={{ color: '#64748b', '&.Mui-checked': { color: '#a855f7' } }} />
                  }
                  label={<Typography variant="caption">{f.id} ({f.nodeId})</Typography>}
                />
              ))}
            </FormGroup>
          </>
        )}
      </DialogContent>
      <DialogActions>
        <Button size="small" onClick={onClose}>Cancel</Button>
        <Button size="small" variant="contained" sx={{ bgcolor: '#7c3aed' }}
          onClick={() => onApply({
            demand: Math.max(1, parseInt(demand, 10) || 1),
            value:  Math.max(1, parseInt(value, 10)  || 1),
            durationHrs: Math.max(0.5, parseFloat(dur) || 1),
            neighbors: nbrs,
          })}>
          Apply
        </Button>
      </DialogActions>
    </Dialog>
  );
}

// ─── EditEdgeModal ────────────────────────────────────────────────────────────

function EditEdgeModal({
  pipe, onApply, onClose,
}: {
  pipe: WaterPipe;
  onApply: (capacity: number) => void;
  onClose: () => void;
}) {
  const [cap, setCap] = useState(String(pipe.capacity));
  return (
    <Dialog open onClose={onClose} maxWidth="xs" fullWidth
      PaperProps={{ sx: { bgcolor: '#2a2a2a', color: '#f1f5f9' } }}>
      <DialogTitle sx={{ fontSize: 14, fontWeight: 700, pb: 0.5 }}>
        Edit Pipe: {pipe.from} → {pipe.to}
      </DialogTitle>
      <DialogContent sx={{ pt: 1 }}>
        <TextField label="Capacity (units/hr)" type="number" size="small" fullWidth value={cap}
          onChange={e => setCap(e.target.value)} inputProps={{ min: 1 }}
          sx={{ ...darkField }} />
      </DialogContent>
      <DialogActions>
        <Button size="small" onClick={onClose}>Cancel</Button>
        <Button size="small" variant="contained" sx={{ bgcolor: '#7c3aed' }}
          onClick={() => onApply(Math.max(1, parseInt(cap, 10) || 1))}>
          Apply
        </Button>
      </DialogActions>
    </Dialog>
  );
}

// ─── AddNodeModal ─────────────────────────────────────────────────────────────

function AddNodeModal({
  nodeKind, vx, vy, existingIds, allFarms, onApply, onClose,
}: {
  nodeKind: WaterNetworkNode['kind']; vx: number; vy: number;
  existingIds: string[]; allFarms: WaterFarm[];
  onApply: (node: WaterNetworkNode, farm?: WaterFarm) => void;
  onClose: () => void;
}) {
  const nextSuffix = (prefix: string) => {
    let i = 1;
    while (existingIds.includes(`${prefix}${i}`)) i++;
    return `${prefix}${i}`;
  };

  const [nodeId, setNodeId] = useState(
    nodeKind === 'farm'     ? nextSuffix('farm_') :
    nodeKind === 'sink'     ? nextSuffix('sink_') :
    nodeKind === 'junction' ? nextSuffix('j_') :
    nodeKind === 'source'   ? nextSuffix('src_') : nextSuffix('aquifer_'),
  );
  const [farmId, setFarmId] = useState(nextSuffix('f'));
  const [demand, setDemand] = useState('4');
  const [value,  setValue]  = useState('100');
  const [dur,    setDur]    = useState('4');
  const [nbrs,   setNbrs]   = useState<string[]>([]);

  const toggleNbr = (id: string) =>
    setNbrs(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);

  const handleAdd = () => {
    const node: WaterNetworkNode = { id: nodeId, kind: nodeKind, x: Math.round(vx), y: Math.round(vy) };
    const farm: WaterFarm | undefined = (nodeKind === 'farm' || nodeKind === 'sink') ? {
      id: farmId, nodeId,
      demand: Math.max(1, parseInt(demand, 10) || 1),
      value:  Math.max(1, parseInt(value, 10)  || 1),
      durationHrs: Math.max(0.5, parseFloat(dur) || 1),
      neighbors: nbrs,
    } : undefined;
    onApply(node, farm);
  };

  return (
    <Dialog open onClose={onClose} maxWidth="xs" fullWidth
      PaperProps={{ sx: { bgcolor: '#2a2a2a', color: '#f1f5f9' } }}>
      <DialogTitle sx={{ fontSize: 14, fontWeight: 700, pb: 0.5 }}>
        Add {nodeKind} node
      </DialogTitle>
      <DialogContent sx={{ pt: 1 }}>
        <TextField label="Node ID" size="small" fullWidth value={nodeId}
          onChange={e => setNodeId(e.target.value)} sx={{ mb: 1.5, ...darkField }} />
        {(nodeKind === 'farm' || nodeKind === 'sink') && (
          <>
            <TextField label="Farm ID" size="small" fullWidth value={farmId}
              onChange={e => setFarmId(e.target.value)} sx={{ mb: 1.5, ...darkField }} />
            <Box sx={{ display: 'flex', gap: 1.5, mb: 1.5 }}>
              <TextField label="Demand (units)" type="number" size="small" value={demand}
                onChange={e => setDemand(e.target.value)} inputProps={{ min: 1 }}
                sx={{ flex: 1, ...darkField }} />
              <TextField label="Value ($)" type="number" size="small" value={value}
                onChange={e => setValue(e.target.value)} inputProps={{ min: 1 }}
                sx={{ flex: 1, ...darkField }} />
            </Box>
            <TextField label="Duration (hours)" type="number" size="small" fullWidth value={dur}
              onChange={e => setDur(e.target.value)} inputProps={{ min: 0.5, step: 0.5 }}
              sx={{ mb: 1.5, ...darkField }} />
            {allFarms.length > 0 && (
              <>
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.5 }}>
                  Scheduling conflicts:
                </Typography>
                <FormGroup sx={{ pl: 1 }}>
                  {allFarms.map(f => (
                    <FormControlLabel key={f.id}
                      control={
                        <Checkbox size="small" checked={nbrs.includes(f.id)}
                          onChange={() => toggleNbr(f.id)}
                          sx={{ color: '#64748b', '&.Mui-checked': { color: '#22c55e' } }} />
                      }
                      label={<Typography variant="caption">{f.id} ({f.nodeId})</Typography>}
                    />
                  ))}
                </FormGroup>
              </>
            )}
          </>
        )}
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
          Position: ({Math.round(vx)}, {Math.round(vy)}) in network space
        </Typography>
      </DialogContent>
      <DialogActions>
        <Button size="small" onClick={onClose}>Cancel</Button>
        <Button size="small" variant="contained" sx={{ bgcolor: '#22c55e', color: '#052e16' }}
          onClick={handleAdd}>
          Add
        </Button>
      </DialogActions>
    </Dialog>
  );
}

// ─── AddEdgeModal ─────────────────────────────────────────────────────────────

function AddEdgeModal({
  from, to, onApply, onClose,
}: {
  from: string; to: string;
  onApply: (capacity: number) => void;
  onClose: () => void;
}) {
  const [cap, setCap] = useState('5');
  return (
    <Dialog open onClose={onClose} maxWidth="xs" fullWidth
      PaperProps={{ sx: { bgcolor: '#2a2a2a', color: '#f1f5f9' } }}>
      <DialogTitle sx={{ fontSize: 14, fontWeight: 700, pb: 0.5 }}>
        Add Pipe: {from} → {to}
      </DialogTitle>
      <DialogContent sx={{ pt: 1 }}>
        <TextField label="Capacity (units/hr)" type="number" size="small" fullWidth value={cap}
          onChange={e => setCap(e.target.value)} inputProps={{ min: 1 }}
          sx={{ ...darkField }} />
      </DialogContent>
      <DialogActions>
        <Button size="small" onClick={onClose}>Cancel</Button>
        <Button size="small" variant="contained" sx={{ bgcolor: '#22c55e', color: '#052e16' }}
          onClick={() => onApply(Math.max(1, parseInt(cap, 10) || 1))}>
          Add Pipe
        </Button>
      </DialogActions>
    </Dialog>
  );
}

// ─── RenameNodeModal ──────────────────────────────────────────────────────────

function RenameNodeModal({
  nodeId, existingIds, onApply, onClose,
}: {
  nodeId: string; existingIds: string[];
  onApply: (newId: string) => void;
  onClose: () => void;
}) {
  const [newId, setNewId] = useState(nodeId);
  const conflict = existingIds.filter(id => id !== nodeId).includes(newId.trim());
  return (
    <Dialog open onClose={onClose} maxWidth="xs" fullWidth
      PaperProps={{ sx: { bgcolor: '#2a2a2a', color: '#f1f5f9' } }}>
      <DialogTitle sx={{ fontSize: 14, fontWeight: 700, pb: 0.5 }}>
        Rename Node: {nodeId}
      </DialogTitle>
      <DialogContent sx={{ pt: 1 }}>
        <TextField label="New ID" size="small" fullWidth value={newId}
          onChange={e => setNewId(e.target.value)}
          error={conflict}
          helperText={conflict ? 'ID already in use' : undefined}
          sx={{ ...darkField }} />
      </DialogContent>
      <DialogActions>
        <Button size="small" onClick={onClose}>Cancel</Button>
        <Button size="small" variant="contained" sx={{ bgcolor: '#7c3aed' }}
          disabled={conflict || !newId.trim() || newId.trim() === nodeId}
          onClick={() => onApply(newId.trim())}>
          Rename
        </Button>
      </DialogActions>
    </Dialog>
  );
}

// ─── Inner workspace (consumes coordination context) ─────────────────────────

type FormalismLevel = 'kid' | 'student' | 'pro';

interface BaselineDiff {
  delta_flow: number;
  delta_value: number;
  baseline_flow: number;
  scenario_flow: number;
  baseline_value: number;
  scenario_value: number;
  farms_added: string[];
  farms_removed: string[];
  pipe_changes: Array<{ pipe: string; baseline_capacity: number; scenario_capacity: number; delta: number }>;
  committed_at: string | null;
}

const BASE_API = 'http://localhost:8000';

async function fetchBaselineDiff(
  network: WaterNetwork,
  maxFlow: number | undefined,
  selectedFarms: string[],
  totalValue: number,
): Promise<BaselineDiff> {
  const r = await fetch(`${BASE_API}/api/baseline/diff`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      max_flow: maxFlow ?? 0,
      selected_farms: selectedFarms,
      total_value: totalValue,
      pipes: network.pipes,
    }),
  });
  if (!r.ok) throw new Error(`Baseline diff ${r.status}`);
  return r.json();
}

function WorkspaceInner() {
  const { hoveredFarmId, setHoveredFarmId } = useWaterCoordination();

  const [formalismLevel, setFormalismLevel] = useState<FormalismLevel>('student');

  // H.2 — Drought scenario presets
  const [activePreset, setActivePreset] = useState<string>('normal');

  // Baseline (G.1/G.2)
  const [baselineDiff, setBaselineDiff] = useState<BaselineDiff | null>(null);
  const [diffLoading, setDiffLoading] = useState(false);

  const [network, setNetwork] = useState<WaterNetwork>(DEMO_NETWORK);
  const [error, setError] = useState<string | null>(null);

  // Phase 1
  const [steps, setSteps] = useState<WaterStepFrame[]>([]);
  const [stepIdx, setStepIdx] = useState(0);
  const [solving, setSolving] = useState(false);
  const [upgradeResult, setUpgradeResult] = useState<UpgradeResult | null>(null);
  const [showAfter, setShowAfter] = useState(true);
  const [upgrading, setUpgrading] = useState(false);
  const [selectedPipe, setSelectedPipe] = useState<{ from: string; to: string } | null>(null);
  const [capDraft, setCapDraft] = useState(0);
  const [hoveredEdge, setHoveredEdge] = useState<{ from: string; to: string } | null>(null);

  // Phase 2
  const [bbFrames, setBBFrames] = useState<BBFrame[]>([]);
  const [bbStepIdx, setBBStepIdx] = useState(0);
  const [bbSolving, setBBSolving] = useState(false);
  const [bbBoundMode, setBBBoundMode] = useState<'fractional' | 'network'>('fractional');

  // Phase 3
  const [schedFrames, setSchedFrames] = useState<ScheduleFrame[]>([]);
  const [schedStepIdx, setSchedStepIdx] = useState(0);
  const [schedSolving, setSchedSolving] = useState(false);
  const [schedMode, setSchedMode] = useState<'coloring' | 'bin-packing' | 'job-shop' | 'mis'>('coloring');
  const [scrubberT, setScrubberT] = useState<number>(0);
  const [flowMetricsOpen, setFlowMetricsOpen] = useState(true);
  const [upgradeOpen, setUpgradeOpen] = useState(false);
  const [traceOpen, setTraceOpen] = useState(false);
  const [phaseEnabled, setPhaseEnabled] = useState({ p1: true, p2: true, p3: true });

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // ── Network editor state ─────────────────────────────────────────────────────
  const svgRef = useRef<SVGSVGElement>(null);
  const [ctxMenu,    setCtxMenu]    = useState<CtxMenuTarget | null>(null);
  const [editTarget, setEditTarget] = useState<EditTarget | null>(null);
  const [nodeDrag,   setNodeDrag]   = useState<{
    nodeId: string; originX: number; originY: number; curX: number; curY: number;
  } | null>(null);
  const [edgeBends,  setEdgeBends]  = useState<Record<string, { cx: number; cy: number }>>({});
  const [bendDrag,   setBendDrag]   = useState<string | null>(null);
  const [edgeCreate,   setEdgeCreate]   = useState<{ fromId: string; curX: number; curY: number } | null>(null);
  const [showVirtual,  setShowVirtual]  = useState(false);

  // ── Baseline diff (G.2): auto-compute when Phase 2 settles in pro mode ──
  useEffect(() => {
    if (formalismLevel !== 'pro' || !phaseEnabled.p2) { setBaselineDiff(null); return; }
    const bbTerm = bbFrames[bbFrames.length - 1];
    if (!bbTerm?.state.isTerminal) return;
    const mf = terminal?.metrics.max_flow ?? terminal?.metrics.cut_capacity;
    const farms = (bbTerm.state.selectedFarms ?? []) as string[];
    const val = (bbTerm.state.optimalValue as number | undefined) ?? 0;
    setDiffLoading(true);
    fetchBaselineDiff(network, typeof mf === 'number' ? mf : undefined, farms, val)
      .then(d => setBaselineDiff(d))
      .catch(() => setBaselineDiff(null))
      .finally(() => setDiffLoading(false));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bbFrames, formalismLevel, phaseEnabled.p2, network]);

  // ── Pipeline hook (D.2) ──────────────────────────────────────────────────
  const { propagating, runPipeline, debounceUpgrade } = useWaterPipeline();

  // ── Derived: current P1 frame ────────────────────────────────────────────
  const activeSteps = upgradeResult
    ? (showAfter ? upgradeResult.after : upgradeResult.before)
    : steps;
  const frame = activeSteps[stepIdx] ?? null;
  const terminal = frame?.state.isTerminal ? frame : null;
  const sourceSide = (terminal?.state.sourceSide ?? []) as string[];
  const sinkSide   = (terminal?.state.sinkSide   ?? []) as string[];
  const universalEdges = (terminal?.state.universalEdges ?? []) as Array<{ from: string; to: string }>;
  const sourceCutEdges = (terminal?.state.sourceCutEdges ?? []) as Array<{ from: string; to: string }>;
  const sinkCutEdges   = (terminal?.state.sinkCutEdges   ?? []) as Array<{ from: string; to: string }>;
  const activeEdges    = (frame?.state.activeEdges ?? []) as Array<{ source: string; target: string }>;
  const phase = frame?.state.phase ?? '';
  const hasCut = !!terminal;

  // ── Derived: Phase 2 ────────────────────────────────────────────────────
  const bbFrame = bbFrames[bbStepIdx] ?? null;
  const bbSelectedFarmIds = (bbFrame?.state.selectedFarms ?? []) as string[];
  const hasBB = bbFrames.length > 0;
  const bbSelectedNodeIds = new Set(
    network.farms.filter(f => bbSelectedFarmIds.includes(f.id)).map(f => f.nodeId)
  );
  const bbTerminal = bbFrame?.state.isTerminal ? bbFrame : null;

  // ── Derived: Phase 3 ────────────────────────────────────────────────────
  const schedFrame = schedFrames[schedStepIdx] ?? null;
  const prevSchedFrame = schedFrames[schedStepIdx - 1] ?? null;
  const schedTerminal = schedFrame?.state.isTerminal ? schedFrame : null;
  const hasSchedule = schedFrames.length > 0;
  const nodeToFarmId = new Map(network.farms.map(f => [f.nodeId, f.id]));
  const horizon = schedTerminal?.state.horizon ?? 24;

  // Farms active at scrubber time (for D.3).
  const activeFarmsAtT = schedMode === 'job-shop' && schedTerminal
    ? new Set(
        (schedTerminal.state.schedule ?? [])
          .filter(e => e.startHr <= scrubberT && scrubberT < e.endHr)
          .map(e => {
            const farm = network.farms.find(f => f.id === e.farmId);
            return farm?.nodeId;
          })
          .filter(Boolean) as string[]
      )
    : null;

  function getSchedFarmColor(nodeId: string): string | null {
    if (!schedFrame) return null;
    const { mode, nodeColoring, colorPalette } = schedFrame.state;
    const farmId = nodeToFarmId.get(nodeId);
    if (!farmId || !nodeColoring || !(farmId in nodeColoring)) return null;
    const v = nodeColoring[farmId];
    if (mode === 'mis') {
      if (v === 2) return '#f59e0b';
      if (v === 0) return '#15803d';
      return '#1c2333';
    }
    const palette = colorPalette ?? ['#e53935','#8e24aa','#1e88e5','#43a047','#fb8c00','#00acc1','#fdd835','#6d4c41'];
    return v < 0 ? '#1c2333' : palette[v % palette.length];
  }

  const sourceNodes = network.nodes.filter(n => n.kind === 'source' || n.kind === 'aquifer');
  const hasMultipleSources = sourceNodes.length > 1;
  const hasSolverRun = steps.length > 0 || bbFrames.length > 0 || schedFrames.length > 0;
  const virtualVisible = showVirtual && hasSolverRun;
  const allNodes = [
    ...(virtualVisible && hasMultipleSources ? [{ id: VIRTUAL_SOURCE_ID, kind: 'junction' as const, x: VIRTUAL_SOURCE_POS.x, y: VIRTUAL_SOURCE_POS.y }] : []),
    ...network.nodes,
    ...(virtualVisible ? [{ id: network.sink, kind: 'junction' as const, x: VIRTUAL_SINK_POS.x, y: VIRTUAL_SINK_POS.y }] : []),
  ];

  // ── Pipeline callbacks ────────────────────────────────────────────────────
  const makePipelineCallbacks = useCallback(() => ({
    onPhase1: (frames: WaterStepFrame[]) => {
      setSteps(frames);
      setStepIdx(frames.length - 1);
      setUpgradeResult(null);
      setShowVirtual(true);
    },
    onPhase2: (frames: BBFrame[]) => {
      setBBFrames(frames);
      setBBStepIdx(frames.length - 1);
    },
    onPhase3: (frames: ScheduleFrame[]) => {
      setSchedFrames(frames);
      setSchedStepIdx(frames.length - 1);
      setScrubberT(0);
    },
    onUpgrade: (result: UpgradeResult) => {
      setUpgradeResult(result);
      setShowAfter(true);
      setStepIdx((result.after.length ?? 1) - 1);
    },
    onError: (e: string) => setError(e),
  }), []);

  // ── SVG coordinate helper ──────────────────────────────────────────────────
  const toSvgCoords = useCallback((e: React.MouseEvent): [number, number] => {
    const svg = svgRef.current;
    if (!svg) return [0, 0];
    const rect = svg.getBoundingClientRect();
    return [
      (e.clientX - rect.left) * (880 / rect.width),
      (e.clientY - rect.top)  * (640 / rect.height),
    ];
  }, []);

  // ── Network mutation: apply edit and re-run pipeline ──────────────────────
  const commitNetworkEdit = useCallback((updated: WaterNetwork) => {
    setNetwork(updated);
    setEditTarget(null);
    setCtxMenu(null);
    setSelectedPipe(null);
    setUpgradeResult(null);
    runPipeline({ network: withSources(updated), boundMode: bbBoundMode, schedMode, phaseEnabled }, makePipelineCallbacks());
  }, [bbBoundMode, schedMode, phaseEnabled, runPipeline, makePipelineCallbacks]);

  const handleDeleteNode = useCallback((nodeId: string) => {
    setCtxMenu(null);
    setNetwork(prev => {
      const farmId = prev.farms.find(f => f.nodeId === nodeId)?.id;
      return {
        ...prev,
        nodes: prev.nodes.filter(n => n.id !== nodeId),
        pipes: prev.pipes.filter(p => p.from !== nodeId && p.to !== nodeId),
        farms: prev.farms
          .filter(f => f.nodeId !== nodeId)
          .map(f => ({ ...f, neighbors: f.neighbors.filter(nb => nb !== farmId) })),
      };
    });
    setSteps([]); setBBFrames([]); setSchedFrames([]); setUpgradeResult(null);
  }, []);

  const handleDeletePipe = useCallback((from: string, to: string) => {
    setCtxMenu(null);
    setNetwork(prev => ({
      ...prev,
      pipes: prev.pipes.filter(p => !(p.from === from && p.to === to)),
    }));
    setSteps([]); setBBFrames([]); setSchedFrames([]); setUpgradeResult(null);
  }, []);

  const handleRenameNode = useCallback((oldId: string, newId: string) => {
    const updated: WaterNetwork = {
      ...network,
      nodes: network.nodes.map(n => n.id === oldId ? { ...n, id: newId } : n),
      pipes: network.pipes.map(p => ({
        ...p,
        from: p.from === oldId ? newId : p.from,
        to:   p.to   === oldId ? newId : p.to,
      })),
      farms: network.farms.map(f => ({
        ...f,
        nodeId: f.nodeId === oldId ? newId : f.nodeId,
      })),
      source: network.source === oldId ? newId : network.source,
    };
    commitNetworkEdit(updated);
  }, [network, commitNetworkEdit]);

  // ── Context-menu SVG event handlers ───────────────────────────────────────
  const handleSvgContextMenu = useCallback((e: React.MouseEvent<SVGSVGElement>) => {
    e.preventDefault();
    const [vx, vy] = toSvgCoords(e);
    const hit = allNodes.find(n => {
      const nx = n.x ?? 0, ny = n.y ?? 0;
      return (vx - nx) ** 2 + (vy - ny) ** 2 <= NODE_R * NODE_R;
    });
    if (!hit) setCtxMenu({ kind: 'canvas', vx, vy, sx: e.clientX, sy: e.clientY });
  }, [toSvgCoords, allNodes]);

  const handleNodeContextMenu = useCallback((e: React.MouseEvent, nodeId: string) => {
    e.preventDefault();
    e.stopPropagation();
    setCtxMenu({ kind: 'node', nodeId, sx: e.clientX, sy: e.clientY });
  }, []);

  const handleEdgeContextMenu = useCallback((e: React.MouseEvent, from: string, to: string) => {
    e.preventDefault();
    e.stopPropagation();
    setCtxMenu({ kind: 'edge', from, to, sx: e.clientX, sy: e.clientY });
  }, []);

  // ── Drag-to-create-edge handlers ───────────────────────────────────────────
  // Center zone (< 55% of radius) → move node; perimeter zone → draw new edge
  const handleNodeMouseDown = useCallback((e: React.MouseEvent, nodeId: string) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const node = network.nodes.find(n => n.id === nodeId);
    if (!node) return;
    const [vx, vy] = toSvgCoords(e);
    const ox = node.x ?? 0, oy = node.y ?? 0;
    const distSq = (vx - ox) ** 2 + (vy - oy) ** 2;
    if (distSq < (NODE_R * 0.55) ** 2) {
      setNodeDrag({ nodeId, originX: ox, originY: oy, curX: ox, curY: oy });
    } else {
      setEdgeCreate({ fromId: nodeId, curX: vx, curY: vy });
    }
  }, [network.nodes, toSvgCoords]);

  const handleSvgMouseMove = useCallback((e: React.MouseEvent<SVGSVGElement>) => {
    if (!nodeDrag && !bendDrag && !edgeCreate) return;
    e.preventDefault();
    const [vx, vy] = toSvgCoords(e);
    if (nodeDrag) {
      setNodeDrag(prev => prev ? { ...prev, curX: vx, curY: vy } : null);
    } else if (bendDrag) {
      setEdgeBends(prev => ({ ...prev, [bendDrag]: { cx: vx, cy: vy } }));
    } else if (edgeCreate) {
      setEdgeCreate(prev => prev ? { ...prev, curX: vx, curY: vy } : null);
    }
  }, [nodeDrag, bendDrag, edgeCreate, toSvgCoords]);

  const handleSvgMouseUp = useCallback(() => {
    if (nodeDrag) {
      const dx = nodeDrag.curX - nodeDrag.originX;
      const dy = nodeDrag.curY - nodeDrag.originY;
      if (dx * dx + dy * dy > 4) {
        setNetwork(prev => ({
          ...prev,
          nodes: prev.nodes.map(n =>
            n.id === nodeDrag.nodeId
              ? { ...n, x: Math.round(nodeDrag.curX), y: Math.round(nodeDrag.curY) }
              : n,
          ),
        }));
      }
      setNodeDrag(null);
    } else if (edgeCreate) {
      const target = network.nodes.find(n => {
        if (n.id === edgeCreate.fromId) return false;
        const nx = n.x ?? 0, ny = n.y ?? 0;
        return (edgeCreate.curX - nx) ** 2 + (edgeCreate.curY - ny) ** 2 <= NODE_R * NODE_R;
      });
      if (target) {
        const exists = network.pipes.some(p => p.from === edgeCreate.fromId && p.to === target.id);
        if (!exists) setEditTarget({ kind: 'addEdge', from: edgeCreate.fromId, to: target.id });
      }
      setEdgeCreate(null);
    }
    setBendDrag(null);
  }, [nodeDrag, edgeCreate, network.nodes, network.pipes]);

  // ── Manual solves (individual phase buttons) ──────────────────────────────
  const handleSolveAll = useCallback(async () => {
    setError(null);
    setUpgradeResult(null);
    setSelectedPipe(null);
    await runPipeline(
      { network: withSources(network), boundMode: bbBoundMode, schedMode, phaseEnabled },
      makePipelineCallbacks(),
    );
  }, [network, bbBoundMode, schedMode, phaseEnabled, runPipeline, makePipelineCallbacks]);

  const handleSolveP1 = useCallback(async () => {
    setSolving(true);
    setError(null);
    try {
      const s = await solvePhase1(network);
      setSteps(s);
      setStepIdx(s.length - 1);
      setUpgradeResult(null);
      setShowVirtual(true);
    } catch (e: unknown) { setError(String(e)); }
    finally { setSolving(false); }
  }, [network]);

  const handleSolveP2 = useCallback(async () => {
    setBBSolving(true);
    setError(null);
    const mf = phaseEnabled.p1
      ? (terminal?.metrics.max_flow ?? terminal?.metrics.cut_capacity)
      : undefined;
    try {
      const frames = await solvePhase2(network, bbBoundMode, typeof mf === 'number' ? mf : undefined);
      setBBFrames(frames);
      setBBStepIdx(frames.length - 1);
      setShowVirtual(true);
    } catch (e: unknown) { setError(String(e)); }
    finally { setBBSolving(false); }
  }, [network, bbBoundMode, terminal, phaseEnabled]);

  const handleSolveP3 = useCallback(async () => {
    setSchedSolving(true);
    setError(null);
    const mf = phaseEnabled.p1
      ? (terminal?.metrics.max_flow ?? terminal?.metrics.cut_capacity)
      : undefined;
    const sel = phaseEnabled.p2 && bbTerminal
      ? ((bbTerminal.state.selectedFarms ?? []) as string[])
      : network.farms.map(f => f.id);
    try {
      const frames = await solvePhase3(network, schedMode, sel, typeof mf === 'number' ? mf : undefined);
      setSchedFrames(frames);
      setSchedStepIdx(frames.length - 1);
      setScrubberT(0);
      setShowVirtual(true);
    } catch (e: unknown) { setError(String(e)); }
    finally { setSchedSolving(false); }
  }, [network, schedMode, bbTerminal, terminal, phaseEnabled]);

  // ── Phase enable/disable toggles (Task 6) ────────────────────────────────
  // Cascade rule: P1 off → P2 and P3 forced off; P2 off → P3 still active (falls back to all farms).
  const handleTogglePhase = useCallback((ph: 'p1' | 'p2' | 'p3', on: boolean) => {
    setPhaseEnabled(prev => {
      if (ph === 'p1') return on ? { ...prev, p1: true } : { p1: false, p2: false, p3: false };
      if (ph === 'p2') return { ...prev, p2: on };
      return { ...prev, p3: on };
    });
  }, []);

  // ── H.2: Drought preset selection ────────────────────────────────────────
  const handleSelectPreset = useCallback(async (presetId: string) => {
    setActivePreset(presetId);
    setError(null);
    setSelectedPipe(null);
    setUpgradeResult(null);
    try {
      const r = await fetch(`${BASE_API}/api/drought-presets/${presetId}`);
      if (!r.ok) throw new Error(`Preset fetch ${r.status}`);
      const preset = await r.json();
      const net: WaterNetwork = preset.network;
      setNetwork(net);
      await runPipeline({ network: withSources(net), boundMode: bbBoundMode, schedMode, phaseEnabled }, makePipelineCallbacks());
    } catch (e: unknown) {
      setError(String(e));
    }
  }, [bbBoundMode, schedMode, phaseEnabled, runPipeline, makePipelineCallbacks]);

  // ── Pipe selection & drag ─────────────────────────────────────────────────
  const handleSelectPipe = useCallback((from: string, to: string) => {
    const pipe = network.pipes.find(p => p.from === from && p.to === to);
    if (!pipe) return;
    setSelectedPipe({ from, to });
    setCapDraft(pipe.capacity);
    setUpgradeResult(null);
  }, [network]);

  const handleCapSlider = useCallback((val: number) => {
    setCapDraft(val);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(async () => {
      if (!selectedPipe) return;
      const orig = network.pipes.find(p => p.from === selectedPipe.from && p.to === selectedPipe.to);
      if (!orig) return;
      const delta = val - orig.capacity;
      if (delta === 0) { setUpgradeResult(null); return; }
      setUpgrading(true);
      setError(null);
      // D.2: pipe drag triggers full pipeline chain
      debounceUpgrade(
        { network: withSources(network), boundMode: bbBoundMode, schedMode, pipe: [selectedPipe.from, selectedPipe.to], delta, phaseEnabled },
        { ...makePipelineCallbacks(), onError: (e: string) => { setError(e); setUpgrading(false); } },
      );
      setUpgrading(false);
    }, 300);
  }, [selectedPipe, network, bbBoundMode, schedMode, phaseEnabled, debounceUpgrade, makePipelineCallbacks]);

  const handleApplyUpgrade = useCallback(() => {
    if (!selectedPipe) return;
    setNetwork(prev => ({
      ...prev,
      pipes: prev.pipes.map(p =>
        p.from === selectedPipe.from && p.to === selectedPipe.to
          ? { ...p, capacity: capDraft }
          : p,
      ),
    }));
    setUpgradeResult(null);
    setSelectedPipe(null);
  }, [selectedPipe, capDraft]);

  // ── SVG rendering helpers ─────────────────────────────────────────────────
  const displayPipes = selectedPipe
    ? network.pipes.map(p =>
        p.from === selectedPipe.from && p.to === selectedPipe.to
          ? { ...p, capacity: capDraft } : p,
      )
    : network.pipes;

  const edgeFlows = (terminal?.state.edgeFlows ?? {}) as Record<string, number>;

  const universalSet = new Set(universalEdges.map(e => `${e.from}|${e.to}`));
  const srcCutSet    = new Set(sourceCutEdges.map(e => `${e.from}|${e.to}`));
  const snkCutSet    = new Set(sinkCutEdges.map(e => `${e.from}|${e.to}`));
  const activeSet    = new Set(activeEdges.map(e => `${e.source}|${e.target}`));

  const sinkEdges = network.farms.map(f => ({
    from: f.nodeId, to: network.sink, capacity: f.demand, isVirtual: true,
  }));
  const virtualSrcEdges = hasMultipleSources
    ? sourceNodes.map(n => ({ from: VIRTUAL_SOURCE_ID, to: n.id, capacity: -1, isVirtual: true }))
    : [];
  const allEdges = [
    ...displayPipes.map(p => ({ ...p, isVirtual: false })),
    ...(virtualVisible ? sinkEdges : []),
    ...(virtualVisible ? virtualSrcEdges : []),
  ];

  function edgeStroke(from: string, to: string, isVirtual: boolean) {
    const key = `${from}|${to}`;
    if (selectedPipe?.from === from && selectedPipe?.to === to) return COLOR.selected;
    if (universalSet.has(key)) return COLOR.universal;
    if (srcCutSet.has(key))    return COLOR.srcCut;
    if (snkCutSet.has(key))    return COLOR.snkCut;
    if (activeSet.has(key) && phase === 'augmenting') return COLOR.active;
    if (isVirtual) return '#374151';
    return COLOR.normal;
  }

  function edgeWidth(from: string, to: string, cap: number) {
    const key = `${from}|${to}`;
    if (universalSet.has(key)) return 5;
    if (srcCutSet.has(key) || snkCutSet.has(key)) return 3;
    return Math.max(1.5, Math.min(6, cap * 0.5));
  }

  function edgeDash(from: string, to: string) {
    const key = `${from}|${to}`;
    if (activeSet.has(key) && phase === 'augmenting') return '8 4';
    if (srcCutSet.has(key) || snkCutSet.has(key)) return '6 3';
    return undefined;
  }

  const terminalState = terminal?.state;
  const slackInfo = terminalState?.slackUp != null
    ? `+${terminalState.slackUp} before cut shifts`
    : null;

  const anyPropagating = propagating !== null;

  const getLiveNodePos = (id: string) => {
    if (nodeDrag?.nodeId === id) return { x: nodeDrag.curX, y: nodeDrag.curY };
    return nodePos(network, id);
  };

  // Display-gated versions: hide Phase 1/2/3 visual results when the phase is disabled.
  const displayHasCut = hasCut && phaseEnabled.p1;
  const displayHasBB  = hasBB  && phaseEnabled.p2;
  const displayActiveFarmsAtT = phaseEnabled.p3 ? activeFarmsAtT : null;

  return (
    <Box sx={{ minHeight: '100vh', bgcolor: 'background.default' }}>
      <TopBanner title="Water Allocation Lab" />

      {/* Global CSS animations */}
      <style>{`
        @keyframes waterFlow {
          to { stroke-dashoffset: -24; }
        }
        .aug-path { animation: waterFlow 0.45s linear infinite; }
        @keyframes cutPulse {
          0%,100% { opacity:0.7; } 50% { opacity:1; }
        }
        .cut-edge { animation: cutPulse 1.2s ease-in-out infinite; }
        @keyframes farmHoverGlow {
          0%,100% { filter: drop-shadow(0 0 4px rgba(250,204,21,0.5)); }
          50%      { filter: drop-shadow(0 0 8px rgba(250,204,21,0.9)); }
        }
        .farm-hover { animation: farmHoverGlow 0.9s ease-in-out infinite; }
      `}</style>

      <Box sx={{ maxWidth: 1600, mx: 'auto', p: 2 }}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 1, mb: 0.5 }}>
          <Typography variant="h5" sx={{ fontWeight: 700 }}>
            💧 Water Allocation Lab
          </Typography>
          <ToggleButtonGroup
            value={formalismLevel}
            exclusive
            size="small"
            onChange={(_, v) => v && setFormalismLevel(v as FormalismLevel)}
            sx={{ bgcolor: '#1a1a1a' }}
          >
            <ToggleButton value="kid" sx={{ fontSize: 11, px: 1.5, color: '#4ade80', '&.Mui-selected': { bgcolor: '#052e16', color: '#4ade80' } }}>
              🌱 Explorer
            </ToggleButton>
            <ToggleButton value="student" sx={{ fontSize: 11, px: 1.5, color: '#93c5fd', '&.Mui-selected': { bgcolor: '#1e3a5f', color: '#93c5fd' } }}>
              📐 Student
            </ToggleButton>
            <ToggleButton value="pro" sx={{ fontSize: 11, px: 1.5, color: '#c084fc', '&.Mui-selected': { bgcolor: '#2e1065', color: '#c084fc' } }}>
              ⚙ Engineer
            </ToggleButton>
          </ToggleButtonGroup>
        </Box>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
          {formalismLevel === 'kid'
            ? 'Click a pipe to see how much water flows to each farm. Drag to make a pipe wider — watch what changes!'
            : formalismLevel === 'student'
            ? 'Pipe network → min-cut (Phase 1) → farm selection (Phase 2) → schedule (Phase 3). Drag a pipe capacity — all three panels update in causal sequence.'
            : 'Edmonds-Karp max-flow + dual-BFS min-cut → B&B farm selection (fractional or network bound) → coloring/bin-packing/job-shop scheduler. Stage-wise optimal; feeds the overnight batch solver.'}
        </Typography>

        {/* H.2 — Drought scenario preset selector */}
        <Box sx={{ display: 'flex', gap: 1, mb: 1, alignItems: 'center' }}>
          <Typography variant="caption" color="text.secondary" sx={{ mr: 0.5, whiteSpace: 'nowrap' }}>
            {formalismLevel === 'kid' ? 'Scenario:' : 'Drought scenario:'}
          </Typography>
          {[
            { id: 'normal',   label: formalismLevel === 'kid' ? '☀️ Normal'    : '☀️ Normal',              color: '#4ade80' },
            { id: 'moderate', label: formalismLevel === 'kid' ? '🌤 Dry year'  : '⛅ Moderate (−30%)',    color: '#fbbf24' },
            { id: 'severe',   label: formalismLevel === 'kid' ? '🌵 Drought'   : '🔴 Severe (−60%)',      color: '#f87171' },
          ].map(({ id, label, color }) => (
            <Chip
              key={id}
              label={label}
              size="small"
              onClick={() => handleSelectPreset(id)}
              sx={{
                cursor: 'pointer',
                border: '1px solid',
                borderColor: activePreset === id ? color : '#334155',
                bgcolor: activePreset === id ? `${color}22` : 'transparent',
                color: activePreset === id ? color : 'text.secondary',
                '&:hover': { bgcolor: `${color}11`, borderColor: color },
                transition: 'all 0.2s',
              }}
            />
          ))}
        </Box>

        {/* E.4 propagation indicator */}
        <PropagationBar propagating={propagating} />

        {error && <Alert severity="error" sx={{ mb: 1 }} onClose={() => setError(null)}>{error}</Alert>}

        {/* ═══════════════════════════════════════════════════════════════════
            D.1 — THREE-PANEL LAYOUT
            Left: Network canvas (Phase 1)
            Middle: B&B Tree (Phase 2)
            Right: Schedule views (Phase 3)
        ═══════════════════════════════════════════════════════════════════ */}
        <Box sx={{ display: 'flex', gap: 1.5, alignItems: 'flex-start', flexWrap: 'wrap' }}>

          {/* ── Left: Network canvas ── */}
          <Paper sx={{ flex: '0 0 auto', p: 1, borderRadius: 2 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 0.5, px: 0.5 }}>
              <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                {formalismLevel === 'kid' ? '💧 Water Network' : 'Phase 1 — Flow Network'}
                {upgradeResult && (
                  <Chip
                    label={showAfter ? 'AFTER upgrade' : 'BEFORE upgrade'}
                    size="small"
                    sx={{ ml: 1, bgcolor: showAfter ? '#166534' : '#7c3aed', color: '#fff' }}
                    onClick={() => { setShowAfter(v => !v); setStepIdx(0); }}
                  />
                )}
              </Typography>
              {hasSolverRun && (
                <FormControlLabel
                  control={
                    <Switch
                      size="small"
                      checked={showVirtual}
                      onChange={e => setShowVirtual(e.target.checked)}
                      sx={{ '& .MuiSwitch-track': { bgcolor: '#334155' }, '& .MuiSwitch-thumb': { bgcolor: showVirtual ? '#a855f7' : '#64748b' } }}
                    />
                  }
                  label={<Typography variant="caption" color="text.secondary">Virtual nodes</Typography>}
                  labelPlacement="start"
                  sx={{ mr: 0, ml: 1, gap: 0.5 }}
                />
              )}
            </Box>

            {/* Network renderer: SVG for demo sizes, Canvas above CANVAS_NODE_THRESHOLD */}
            {allNodes.length > CANVAS_NODE_THRESHOLD ? (
              <WaterNetworkCanvas
                allNodes={allNodes}
                allEdges={allEdges}
                network={network}
                universalSet={displayHasCut ? universalSet : new Set()}
                srcCutSet={displayHasCut ? srcCutSet : new Set()}
                snkCutSet={displayHasCut ? snkCutSet : new Set()}
                activeSet={activeSet}
                sourceSide={displayHasCut ? sourceSide : []}
                sinkSide={displayHasCut ? sinkSide : []}
                hasCut={displayHasCut}
                phase={phase}
                bbSelectedNodeIds={displayHasBB ? bbSelectedNodeIds : new Set()}
                hasBB={displayHasBB}
                getSchedFarmColor={phaseEnabled.p3 ? getSchedFarmColor : () => null}
                activeFarmsAtT={displayActiveFarmsAtT}
                selectedPipe={selectedPipe}
                hoveredFarmId={hoveredFarmId}
                edgeFlows={edgeFlows}
                formalismLevel={formalismLevel}
                onSelectPipe={handleSelectPipe}
                onHoverFarm={setHoveredFarmId}
                nodeToFarmId={nodeToFarmId}
                width={470}
                height={340}
              />
            ) : (
              <svg
                ref={svgRef}
                viewBox="0 0 880 640"
                width="470"
                height="340"
                style={{ display: 'block', cursor: nodeDrag ? 'grabbing' : edgeCreate ? 'crosshair' : bendDrag ? 'crosshair' : 'default' }}
                onContextMenu={handleSvgContextMenu}
                onMouseMove={handleSvgMouseMove}
                onMouseUp={handleSvgMouseUp}
                onMouseLeave={() => { setNodeDrag(null); setBendDrag(null); setEdgeCreate(null); }}
                onClick={() => setCtxMenu(null)}
              >
                <defs>
                  <marker id="arrow" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto">
                    <path d="M0,0 L0,6 L8,3 z" fill="#475569" />
                  </marker>
                  <marker id="arrow-active" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto">
                    <path d="M0,0 L0,6 L8,3 z" fill={COLOR.active} />
                  </marker>
                  <marker id="arrow-universal" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto">
                    <path d="M0,0 L0,6 L8,3 z" fill={COLOR.universal} />
                  </marker>
                  <marker id="arrow-srccut" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto">
                    <path d="M0,0 L0,6 L8,3 z" fill={COLOR.srcCut} />
                  </marker>
                  <marker id="arrow-snkcut" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto">
                    <path d="M0,0 L0,6 L8,3 z" fill={COLOR.snkCut} />
                  </marker>
                  <marker id="arrow-selected" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto">
                    <path d="M0,0 L0,6 L8,3 z" fill={COLOR.selected} />
                  </marker>
                </defs>

                {/* Edges */}
                {allEdges.map((e, i) => {
                  const a = getLiveNodePos(e.from);
                  const b = getLiveNodePos(e.to);
                  const bend = !e.isVirtual ? edgeBends[`${e.from}|${e.to}`] : undefined;
                  const { path, mx, my } = edgePath(a.x, a.y, b.x, b.y, bend);
                  const stroke = edgeStroke(e.from, e.to, e.isVirtual);
                  const sw = edgeWidth(e.from, e.to, e.capacity);
                  const dash = edgeDash(e.from, e.to);
                  const key = `${e.from}|${e.to}`;
                  const isActive = activeSet.has(key) && phase === 'augmenting';
                  const isCut = srcCutSet.has(key) || snkCutSet.has(key) || universalSet.has(key);
                  const isSelected = selectedPipe?.from === e.from && selectedPipe?.to === e.to;
                  const isEdgeHovered = hoveredEdge?.from === e.from && hoveredEdge?.to === e.to;
                  const markerId = isSelected ? 'arrow-selected'
                    : universalSet.has(key) ? 'arrow-universal'
                    : srcCutSet.has(key) ? 'arrow-srccut'
                    : snkCutSet.has(key) ? 'arrow-snkcut'
                    : isActive ? 'arrow-active' : 'arrow';

                  const flowVal = !e.isVirtual && isEdgeHovered && hasCut && key in edgeFlows && formalismLevel !== 'kid'
                    ? edgeFlows[key] : null;
                  const edgeLabel = flowVal !== null
                    ? `${flowVal}/${e.capacity}`
                    : e.isVirtual ? (formalismLevel === 'kid' ? '' : (e.capacity < 0 ? '∞' : `${e.capacity}`)) : `${e.capacity}`;

                  return (
                    <g key={i}
                      onClick={() => !e.isVirtual && handleSelectPipe(e.from, e.to)}
                      onMouseEnter={() => !e.isVirtual && setHoveredEdge({ from: e.from, to: e.to })}
                      onMouseLeave={() => setHoveredEdge(null)}
                      onContextMenu={e.isVirtual ? undefined : ev => handleEdgeContextMenu(ev, e.from, e.to)}
                      style={{ cursor: e.isVirtual ? 'default' : 'pointer' }}>
                      <path d={path} stroke="transparent" strokeWidth={16} fill="none" />
                      <path
                        d={path} stroke={stroke} strokeWidth={sw} fill="none"
                        strokeDasharray={dash}
                        strokeDashoffset={isActive ? 0 : undefined}
                        className={isActive ? 'aug-path' : isCut ? 'cut-edge' : undefined}
                        markerEnd={`url(#${markerId})`}
                        style={{ transition: 'stroke 0.3s ease, stroke-width 0.3s ease' }}
                      />
                      {isEdgeHovered && flowVal !== null && (
                        <rect
                          x={mx - 24} y={my - 22} width={48} height={16}
                          rx={3} fill="#2a2a2a" opacity={0.88}
                          style={{ pointerEvents: 'none' }}
                        />
                      )}
                      <text x={mx} y={my - 9} textAnchor="middle"
                        fontSize={isEdgeHovered ? 12 : 11}
                        fontWeight={isEdgeHovered || isSelected ? 700 : 400}
                        fill={isSelected ? COLOR.selected
                          : isEdgeHovered && flowVal !== null ? '#fbbf24'
                          : e.isVirtual ? '#4b5563' : stroke}
                        style={{ transition: 'fill 0.2s, font-size 0.1s', pointerEvents: 'none', userSelect: 'none' }}>
                        {edgeLabel}
                      </text>
                      {!e.isVirtual && (
                        <circle
                          cx={mx}
                          cy={my}
                          r={bendDrag === key ? 6 : isEdgeHovered ? 5 : 0}
                          fill={bendDrag === key ? '#a855f7' : '#7c3aed'}
                          stroke="#c084fc" strokeWidth={1.5}
                          style={{ cursor: 'grab', pointerEvents: 'all' }}
                          onMouseDown={ev => {
                            ev.preventDefault();
                            ev.stopPropagation();
                            if (!edgeBends[key]) setEdgeBends(prev => ({ ...prev, [key]: { cx: mx, cy: my } }));
                            setBendDrag(key);
                          }}
                          onDoubleClick={ev => {
                            ev.stopPropagation();
                            setEdgeBends(prev => { const n = { ...prev }; delete n[key]; return n; });
                          }}
                        />
                      )}
                    </g>
                  );
                })}

                {/* Edge creation ghost line */}
                {edgeCreate && (() => {
                  const fp = getLiveNodePos(edgeCreate.fromId);
                  const dx = edgeCreate.curX - fp.x, dy = edgeCreate.curY - fp.y;
                  const d = Math.sqrt(dx * dx + dy * dy) || 1;
                  const sx = fp.x + (dx / d) * NODE_R, sy = fp.y + (dy / d) * NODE_R;
                  const targetNode = network.nodes.find(n => {
                    if (n.id === edgeCreate.fromId) return false;
                    const nx = n.x ?? 0, ny = n.y ?? 0;
                    return (edgeCreate.curX - nx) ** 2 + (edgeCreate.curY - ny) ** 2 <= NODE_R * NODE_R;
                  });
                  return (
                    <>
                      <line
                        x1={sx} y1={sy} x2={edgeCreate.curX} y2={edgeCreate.curY}
                        stroke={targetNode ? '#a855f7' : '#7c3aed'}
                        strokeWidth={2} strokeDasharray="6 3"
                        style={{ pointerEvents: 'none' }}
                      />
                      {targetNode && (
                        <circle
                          cx={targetNode.x ?? 0} cy={targetNode.y ?? 0} r={NODE_R + 4}
                          fill="none" stroke="#a855f7" strokeWidth={2.5} opacity={0.7}
                          style={{ pointerEvents: 'none' }}
                        />
                      )}
                    </>
                  );
                })()}

                {/* Nodes */}
                {allNodes.map(n => {
                  const isSink    = n.id === network.sink;
                  const isVSrc    = n.id === VIRTUAL_SOURCE_ID;
                  const lp        = getLiveNodePos(n.id);
                  const liveX     = lp.x, liveY = lp.y;
                  const farmId    = (n.kind === 'farm' || n.kind === 'sink') ? nodeToFarmId.get(n.id) : null;
                  const isHovered = farmId !== null && farmId === hoveredFarmId;

                  const schedFarmColor = (n.kind === 'farm' || n.kind === 'sink') && phaseEnabled.p3 ? getSchedFarmColor(n.id) : null;
                  const bbFarmOverlay  = displayHasBB && (n.kind === 'farm' || n.kind === 'sink')
                    ? (bbSelectedNodeIds.has(n.id) ? '#15803d' : '#1c2333') : null;
                  const scubberActive  = displayActiveFarmsAtT?.has(n.id) ? '#facc15' : null;

                  const fill = isSink ? '#1f2937'
                    : isVSrc ? '#052e16'
                    : scubberActive
                    ?? schedFarmColor
                    ?? bbFarmOverlay
                    ?? nodeBaseColor(n.id, n.kind,
                        displayHasCut ? sourceSide : [],
                        displayHasCut ? sinkSide : [],
                        displayHasCut);

                  const stroke = isHovered ? '#facc15'
                    : isVSrc ? '#16a34a'
                    : displayHasBB && (n.kind === 'farm' || n.kind === 'sink')
                    ? (bbSelectedNodeIds.has(n.id) ? '#4ade80' : '#374151')
                    : (n.kind === 'aquifer' || n.kind === 'source') ? '#16a34a'
                    : displayHasCut && sourceSide.includes(n.id) ? '#3b82f6'
                    : displayHasCut && sinkSide.includes(n.id) ? '#f59e0b' : '#64748b';

                  const label = n.id === network.sink ? 'sink'
                    : isVSrc ? 'vsrc'
                    : n.id.length > 8 ? n.id.replace('_', '\n') : n.id;

                  return (
                    <g key={n.id}
                      className={isHovered ? 'farm-hover' : undefined}
                      style={!isSink && !isVSrc ? { cursor: nodeDrag?.nodeId === n.id ? 'grabbing' : 'grab' } : undefined}
                      onMouseEnter={() => farmId && setHoveredFarmId(farmId)}
                      onMouseLeave={() => setHoveredFarmId(null)}
                      onContextMenu={!isSink && !isVSrc ? ev => handleNodeContextMenu(ev, n.id) : undefined}
                      onMouseDown={!isSink && !isVSrc ? ev => handleNodeMouseDown(ev, n.id) : undefined}>
                      <circle
                        cx={liveX} cy={liveY} r={isHovered ? NODE_R + 3 : NODE_R}
                        fill={fill} stroke={stroke} strokeWidth={isHovered ? 3.5 : 2.5}
                        style={{ transition: 'fill 0.4s ease, stroke 0.4s ease, r 0.2s ease' }}
                      />
                      <text x={liveX} y={liveY + 4}
                        textAnchor="middle" fontSize={10} fill="#f1f5f9"
                        style={{ pointerEvents: 'none', userSelect: 'none' }}>
                        {label}
                      </text>
                      <text x={liveX} y={liveY + NODE_R + 14}
                        textAnchor="middle" fontSize={9} fill={stroke}
                        style={{ pointerEvents: 'none' }}>
                        {isSink ? '(sink)' : isVSrc ? '(vsrc)' : n.kind}
                      </text>
                      {displayHasCut && !isSink && (
                        <text x={liveX} y={liveY - NODE_R - 6}
                          textAnchor="middle" fontSize={10}
                          fill={sourceSide.includes(n.id) ? '#93c5fd' : '#fcd34d'}
                          style={{ pointerEvents: 'none' }}>
                          {sourceSide.includes(n.id) ? 'S' : 'T'}
                        </text>
                      )}
                    </g>
                  );
                })}
              </svg>
            )}

            {/* Canvas legend */}
            {displayHasCut && (
              <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mt: 0.5, px: 0.5 }}>
                {(formalismLevel === 'kid' ? [
                  { color: COLOR.aquifer,   label: 'Aquifer (source)' },
                  { color: COLOR.universal, label: 'Narrowest pipe ★' },
                ] : [
                  { color: COLOR.sSide, label: 'S-side' },
                  { color: COLOR.tSide, label: 'T-side' },
                  { color: COLOR.universal, label: 'Bottleneck ★' },
                  { color: COLOR.srcCut, label: 'Src-cut' },
                  { color: COLOR.snkCut, label: 'Snk-cut' },
                ]).map(({ color, label }) => (
                  <Box key={label} sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                    <Box sx={{ width: 14, height: 3, bgcolor: color, borderRadius: 1 }} />
                    <Typography variant="caption" color="text.secondary" sx={{ fontSize: 10 }}>{label}</Typography>
                  </Box>
                ))}
              </Box>
            )}
          </Paper>

          {/* ── Middle: B&B Tree (Phase 2) ── */}
          {phaseEnabled.p2 && formalismLevel !== 'kid' ? (
            <Paper sx={{ flex: 1, minWidth: 340, p: 1.5, borderRadius: 2, alignSelf: 'flex-start' }}>
              <Typography variant="subtitle2" sx={{ mb: 0.5, fontWeight: 700 }}>
                {formalismLevel === 'student' ? 'Phase 2 — Farm Selection (B&B)' : 'Phase 2 — B&B Farm Selection'}
                {bbTerminal?.state.optimalValue !== undefined && (
                  <Chip label={`optimal: ${bbTerminal.state.optimalValue}`} size="small"
                    sx={{ ml: 1, bgcolor: '#166534', color: '#4ade80', fontSize: 10 }} />
                )}
                {/* J.5 — surface which bound mode produced this result and what it guarantees */}
                {bbTerminal && (
                  <Chip
                    label={(bbTerminal.state.boundMode ?? bbBoundMode) === 'fractional'
                      ? 'single-cap approx.'
                      : 'network-feasibility'}
                    size="small"
                    sx={{
                      ml: 0.5,
                      bgcolor: (bbTerminal.state.boundMode ?? bbBoundMode) === 'fractional'
                        ? '#7c2d12' : '#14532d',
                      color: (bbTerminal.state.boundMode ?? bbBoundMode) === 'fractional'
                        ? '#fdba74' : '#86efac',
                      fontSize: 10,
                    }}
                  />
                )}
              </Typography>
              <BranchBoundTree
                frames={bbFrames}
                stepIdx={bbStepIdx}
                incumbentFarms={bbSelectedFarmIds}
              />
            </Paper>
          ) : (
            phaseEnabled.p2 && hasBB && bbTerminal && (
              <Paper sx={{ flex: '0 0 auto', p: 1.5, borderRadius: 2, alignSelf: 'flex-start', minWidth: 180 }}>
                <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1, color: '#4ade80' }}>
                  🌾 Farms Getting Water
                </Typography>
                {network.farms.map(f => (
                  <Box key={f.id} sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.75 }}>
                    <Box sx={{
                      width: 12, height: 12, borderRadius: '50%',
                      bgcolor: bbSelectedFarmIds.includes(f.id) ? '#4ade80' : '#374151',
                    }} />
                    <Typography variant="caption" sx={{ color: bbSelectedFarmIds.includes(f.id) ? '#4ade80' : '#64748b' }}>
                      {f.nodeId.replace('_', ' ')} {bbSelectedFarmIds.includes(f.id) ? '✓' : ''}
                    </Typography>
                  </Box>
                ))}
              </Paper>
            )
          )}

          {/* ── Right: Schedule (Phase 3) ── */}
          {phaseEnabled.p3 && <Paper sx={{ flex: 1, minWidth: 340, p: 1.5, borderRadius: 2, alignSelf: 'flex-start' }}>
            <Typography variant="subtitle2" sx={{ mb: 0.5, fontWeight: 700 }}>
              {formalismLevel === 'kid' ? '📅 Watering Schedule' : 'Phase 3 — Scheduling'}
              {schedTerminal?.state.quality && (
                <Chip label={schedTerminal.state.quality} size="small"
                  sx={{ ml: 1, bgcolor: '#164e63', color: '#67e8f9', fontSize: 10 }} />
              )}
            </Typography>

            {hasSchedule && schedFrame ? (
              <>
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>
                  {schedFrame.state.mode} · step {schedStepIdx + 1}/{schedFrames.length}
                </Typography>

                {schedFrame.state.mode === 'bin-packing' && (
                  <BinView frame={schedFrame} prevFrame={prevSchedFrame} />
                )}
                {schedFrame.state.mode === 'job-shop' && (
                  <>
                    <GanttView
                      frame={schedFrame}
                      prevFrame={prevSchedFrame}
                      scrubberT={scrubberT}
                    />
                    {/* D.3 — Time scrubber */}
                    <Box sx={{ mt: 1, px: 1 }}>
                      <Typography variant="caption" color="text.secondary">
                        Time scrubber — t = {scrubberT.toFixed(1)} h
                        {activeFarmsAtT && activeFarmsAtT.size > 0 && (
                          <span style={{ color: '#22d3ee', marginLeft: 8 }}>
                            ({activeFarmsAtT.size} farm{activeFarmsAtT.size > 1 ? 's' : ''} watering)
                          </span>
                        )}
                      </Typography>
                      <Slider
                        value={scrubberT}
                        min={0}
                        max={horizon}
                        step={0.5}
                        valueLabelDisplay="auto"
                        onChange={(_, v) => setScrubberT(v as number)}
                        sx={{ color: '#22d3ee', mt: 0.5 }}
                      />
                    </Box>
                  </>
                )}
                {(schedFrame.state.mode === 'coloring' || schedFrame.state.mode === 'mis') && (
                  <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mt: 1 }}>
                    {schedFrame.state.selectedFarms.map(fid => {
                      const slot = schedFrame.state.nodeColoring?.[fid] ?? -1;
                      const palette = schedFrame.state.colorPalette ?? [];
                      const color = schedFrame.state.mode === 'mis'
                        ? (slot === 0 ? '#15803d' : slot === 2 ? '#f59e0b' : '#374151')
                        : (slot >= 0 ? (palette[slot % palette.length] ?? '#64748b') : '#374151');
                      const isHov = hoveredFarmId === fid;
                      return (
                        <Chip
                          key={fid}
                          label={`${fid}${schedFrame.state.mode === 'coloring' && slot >= 0 ? ` → slot ${slot}` : schedFrame.state.mode === 'mis' && slot === 0 ? ' ✓' : ''}`}
                          size="small"
                          onMouseEnter={() => setHoveredFarmId(fid)}
                          onMouseLeave={() => setHoveredFarmId(null)}
                          sx={{
                            bgcolor: color, color: '#fff', fontSize: 11,
                            outline: isHov ? '2px solid #facc15' : undefined,
                            transition: 'outline 0.15s',
                          }}
                        />
                      );
                    })}
                  </Box>
                )}
              </>
            ) : (
              <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                Run scheduling to see results here.
              </Typography>
            )}
          </Paper>}
        </Box>

        {/* ═══════════════════════════════════════════════════════════════════
            CONTROLS RAIL
        ═══════════════════════════════════════════════════════════════════ */}
        <Paper sx={{ mt: 1.5, p: 1.5, borderRadius: 2 }}>
          <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', alignItems: 'flex-start' }}>

            {/* Solve all (D.2 pipeline) */}
            <Box sx={{ minWidth: 160 }}>
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.5 }}>
                Full pipeline
              </Typography>
              <Button
                variant="contained" size="small" fullWidth
                onClick={handleSolveAll}
                disabled={anyPropagating}
                startIcon={anyPropagating ? <CircularProgress size={14} /> : <PlayArrowIcon />}
                sx={{ bgcolor: '#0ea5e9', '&:hover': { bgcolor: '#0284c7' } }}
              >
                {anyPropagating ? 'Running…' : 'Run All Phases'}
              </Button>
            </Box>

            {/* Phase 1 */}
            <Box sx={{ minWidth: 140 }}>
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.5 }}>
                Phase 1 only
              </Typography>
              <Button
                variant="outlined" size="small" fullWidth
                onClick={handleSolveP1} disabled={solving || anyPropagating}
                startIcon={solving ? <CircularProgress size={14} /> : <PlayArrowIcon />}
              >
                {solving ? '…' : 'Run Phase 1'}
              </Button>
              {/* P1 step nav */}
              {activeSteps.length > 0 && (
                <Box sx={{ display: 'flex', gap: 0.5, mt: 0.5, alignItems: 'center' }}>
                  <IconButton size="small" disabled={stepIdx === 0}
                    onClick={() => setStepIdx(i => Math.max(0, i - 1))}>
                    <SkipPreviousIcon sx={{ fontSize: 16 }} />
                  </IconButton>
                  <Typography variant="caption" sx={{ minWidth: 40, textAlign: 'center' }}>
                    {stepIdx + 1}/{activeSteps.length}
                  </Typography>
                  <IconButton size="small" disabled={stepIdx >= activeSteps.length - 1}
                    onClick={() => setStepIdx(i => Math.min(activeSteps.length - 1, i + 1))}>
                    <SkipNextIcon sx={{ fontSize: 16 }} />
                  </IconButton>
                </Box>
              )}
              {(steps.length > 0 || upgradeResult !== null) && (
                <Box sx={{ display: 'flex', alignItems: 'center', mt: 0.25 }}>
                  <Switch size="small" checked={phaseEnabled.p1}
                    onChange={e => handleTogglePhase('p1', e.target.checked)}
                    sx={{ mr: 0.5 }} />
                  <Typography variant="caption" sx={{ fontSize: 10, color: phaseEnabled.p1 ? '#4ade80' : '#64748b' }}>
                    P1 {phaseEnabled.p1 ? 'on' : 'off'}
                  </Typography>
                </Box>
              )}
            </Box>

            {/* Phase 2 */}
            {formalismLevel !== 'kid' && (
            <Box sx={{ minWidth: 200 }}>
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.5 }}>
                Phase 2 only
              </Typography>
              <Box sx={{ display: 'flex', gap: 0.5, mb: 0.5 }}>
                {formalismLevel === 'pro' && (
                <FormControl size="small" sx={{ minWidth: 110 }}>
                  <Select
                    value={bbBoundMode}
                    onChange={e => setBBBoundMode(e.target.value as 'fractional' | 'network')}
                    sx={{ fontSize: 11 }}
                  >
                    <MenuItem value="fractional">Fractional</MenuItem>
                    <MenuItem value="network">Network (exact)</MenuItem>
                  </Select>
                </FormControl>
                )}
                {/* J.5 — tradeoff label so the user knows what the bound mode costs */}
                <Button
                  variant="outlined" size="small"
                  onClick={handleSolveP2} disabled={bbSolving || anyPropagating}
                  startIcon={bbSolving ? <CircularProgress size={14} /> : undefined}
                  sx={{ color: '#a855f7', borderColor: '#a855f7' }}
                >
                  {bbSolving ? '…' : 'Run Phase 2'}
                </Button>
              </Box>
              {formalismLevel === 'pro' && (
                <Typography variant="caption" sx={{ display: 'block', mb: 0.5, fontSize: 10, color: bbBoundMode === 'fractional' ? '#fdba74' : '#86efac' }}>
                  {bbBoundMode === 'fractional'
                    ? 'Fast; ignores network structure — may select infeasible sets'
                    : 'Correct; each bound check runs a max-flow — no free lunch'}
                </Typography>
              )}
              {bbFrames.length > 0 && (
                <Box sx={{ display: 'flex', gap: 0.5, alignItems: 'center' }}>
                  <IconButton size="small" disabled={bbStepIdx === 0}
                    onClick={() => setBBStepIdx(i => Math.max(0, i - 1))}>
                    <SkipPreviousIcon sx={{ fontSize: 16 }} />
                  </IconButton>
                  <Typography variant="caption" sx={{ minWidth: 40, textAlign: 'center' }}>
                    {bbStepIdx + 1}/{bbFrames.length}
                  </Typography>
                  <IconButton size="small" disabled={bbStepIdx >= bbFrames.length - 1}
                    onClick={() => setBBStepIdx(i => Math.min(bbFrames.length - 1, i + 1))}>
                    <SkipNextIcon sx={{ fontSize: 16 }} />
                  </IconButton>
                </Box>
              )}
              {bbFrames.length > 0 && (
                <Box sx={{ display: 'flex', alignItems: 'center', mt: 0.25 }}>
                  <Switch size="small" checked={phaseEnabled.p2}
                    disabled={!phaseEnabled.p1}
                    onChange={e => handleTogglePhase('p2', e.target.checked)}
                    sx={{ mr: 0.5 }} />
                  <Typography variant="caption" sx={{ fontSize: 10, color: phaseEnabled.p2 ? '#a855f7' : '#64748b' }}>
                    P2 {phaseEnabled.p2 ? 'on' : 'off'}
                  </Typography>
                </Box>
              )}
            </Box>
            )}

            {/* Phase 3 */}
            <Box sx={{ minWidth: 220 }}>
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.5 }}>
                {formalismLevel === 'kid' ? 'Watering schedule' : 'Phase 3 only'}
              </Typography>
              <Box sx={{ display: 'flex', gap: 0.5, mb: 0.5 }}>
                <FormControl size="small" sx={{ minWidth: 130 }}>
                  <Select
                    value={schedMode}
                    onChange={e => setSchedMode(e.target.value as typeof schedMode)}
                    sx={{ fontSize: 11 }}
                  >
                    {formalismLevel === 'kid' ? (
                      [<MenuItem key="coloring" value="coloring">Time slots</MenuItem>,
                       <MenuItem key="job-shop" value="job-shop">Day planner</MenuItem>]
                    ) : (
                      [<MenuItem key="coloring" value="coloring">Coloring</MenuItem>,
                       <MenuItem key="bin-packing" value="bin-packing">Bin-packing</MenuItem>,
                       <MenuItem key="job-shop" value="job-shop">Job-shop</MenuItem>,
                       <MenuItem key="mis" value="mis">MIS</MenuItem>]
                    )}
                  </Select>
                </FormControl>
                <Button
                  variant="outlined" size="small"
                  onClick={handleSolveP3} disabled={schedSolving || anyPropagating}
                  startIcon={schedSolving ? <CircularProgress size={14} /> : undefined}
                  sx={{ color: '#22d3ee', borderColor: '#22d3ee' }}
                >
                  {schedSolving ? '…' : 'Run Phase 3'}
                </Button>
              </Box>
              {schedFrames.length > 0 && (
                <Box sx={{ display: 'flex', gap: 0.5, alignItems: 'center' }}>
                  <IconButton size="small" disabled={schedStepIdx === 0}
                    onClick={() => setSchedStepIdx(i => Math.max(0, i - 1))}>
                    <SkipPreviousIcon sx={{ fontSize: 16 }} />
                  </IconButton>
                  <Typography variant="caption" sx={{ minWidth: 40, textAlign: 'center' }}>
                    {schedStepIdx + 1}/{schedFrames.length}
                  </Typography>
                  <IconButton size="small" disabled={schedStepIdx >= schedFrames.length - 1}
                    onClick={() => setSchedStepIdx(i => Math.min(schedFrames.length - 1, i + 1))}>
                    <SkipNextIcon sx={{ fontSize: 16 }} />
                  </IconButton>
                </Box>
              )}
              {schedFrames.length > 0 && (
                <Box sx={{ display: 'flex', alignItems: 'center', mt: 0.25 }}>
                  <Switch size="small" checked={phaseEnabled.p3}
                    disabled={!phaseEnabled.p1}
                    onChange={e => handleTogglePhase('p3', e.target.checked)}
                    sx={{ mr: 0.5 }} />
                  <Typography variant="caption" sx={{ fontSize: 10, color: phaseEnabled.p3 ? '#22d3ee' : '#64748b' }}>
                    P3 {phaseEnabled.p3 ? 'on' : 'off'}
                  </Typography>
                </Box>
              )}
            </Box>

            <Divider orientation="vertical" flexItem />

            {/* Metrics */}
            {displayHasCut && (
              <Box sx={{ minWidth: 160 }}>
                <Box onClick={() => setFlowMetricsOpen(o => !o)}
                  sx={{ display: 'flex', alignItems: 'center', gap: 0.5, cursor: 'pointer', mb: 0.5 }}>
                  <Typography variant="caption" sx={{ fontSize: 10, color: '#94a3b8' }}>
                    {flowMetricsOpen ? '▾' : '▸'}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    {formalismLevel === 'kid' ? 'Water delivered' : 'Flow metrics'}
                  </Typography>
                </Box>
                <Collapse in={flowMetricsOpen}>
                  <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 0.5 }}>
                    {[
                      [formalismLevel === 'kid' ? 'Flow' : 'Max flow', `${terminal?.metrics.max_flow ?? terminal?.metrics.cut_capacity ?? '—'}`],
                      ...(formalismLevel !== 'kid' ? [
                        ['Slack', slackInfo ?? 'n/a'],
                        ['Univ. edges', `${universalEdges.length}`],
                      ] : []),
                      ...(phaseEnabled.p2 && bbTerminal ? [[formalismLevel === 'kid' ? 'Farms selected' : 'BB optimal', `${bbTerminal.state.optimalValue}`]] : []),
                    ].map(([k, v]) => (
                      <Box key={k} sx={{ bgcolor: '#2a2a2a', borderRadius: 1, p: 0.75 }}>
                        <Typography variant="caption" color="text.secondary" sx={{ fontSize: 10 }}>{k}</Typography>
                        <Typography variant="body2" sx={{ fontWeight: 700, fontSize: 11 }}>{v}</Typography>
                      </Box>
                    ))}
                  </Box>
                </Collapse>
              </Box>
            )}

            {/* Upgrade result summary */}
            {upgradeResult && (
              <Box sx={{ minWidth: 180 }}>
                <Typography variant="caption" sx={{ color: '#4ade80', fontWeight: 700, display: 'block', mb: 0.5 }}>
                  Upgrade diff
                </Typography>
                {[
                  ['Δ flow', `${upgradeResult.delta.maxFlowBefore}→${upgradeResult.delta.maxFlowAfter}`],
                  ['Moved', upgradeResult.delta.bottleneckMoved ? 'YES ✓' : 'NO'],
                ].map(([k, v]) => (
                  <Box key={k} sx={{ display: 'flex', gap: 1 }}>
                    <Typography variant="caption" color="text.secondary">{k}:</Typography>
                    <Typography variant="caption" sx={{ fontWeight: 600 }}>{v}</Typography>
                  </Box>
                ))}
              </Box>
            )}

            {/* G.3 ROI / infrastructure card (student + pro) */}
            {formalismLevel !== 'kid' && displayHasCut && terminalState?.slackUp != null && terminalState.slackUp > 0 && (
              <Box sx={{ minWidth: 220, bgcolor: '#1a1a1a', borderRadius: 1, p: 1, border: '1px solid #444444' }}>
                <Box onClick={() => setUpgradeOpen(o => !o)}
                  sx={{ display: 'flex', alignItems: 'center', gap: 0.5, cursor: 'pointer', mb: upgradeOpen ? 0.5 : 0 }}>
                  <Typography variant="caption" sx={{ fontSize: 10, color: '#94a3b8' }}>
                    {upgradeOpen ? '▾' : '▸'}
                  </Typography>
                  <Typography variant="caption" sx={{ color: '#fbbf24', fontWeight: 700 }}>
                    {formalismLevel === 'pro' ? '📈 ROI / Infrastructure' : '💡 What to upgrade'}
                  </Typography>
                </Box>
                <Collapse in={upgradeOpen}>
                  {(() => {
                    const flow = terminal?.metrics.max_flow ?? terminal?.metrics.cut_capacity ?? '?';
                    const newFlow = typeof flow === 'number' ? flow + terminalState.slackUp! : '?';
                    const nb = terminalState.nextBottleneck;
                    return (
                      <>
                        {universalEdges.map((ue, idx) => (
                          <Typography key={idx} variant="caption" color="text.secondary"
                            sx={{ display: 'block', lineHeight: 1.5, mb: 0.25 }}>
                            {formalismLevel === 'pro'
                              ? `${ue.from}→${ue.to}: +${terminalState.slackUp} raises flow ${flow}→${newFlow}`
                              : `Pipe ${ue.from}→${ue.to}: widen by ${terminalState.slackUp} more unit${terminalState.slackUp !== 1 ? 's' : ''} → flow ${flow}→${newFlow}`
                            }
                          </Typography>
                        ))}
                        {nb && (
                          <Typography variant="caption" color="text.secondary"
                            sx={{ display: 'block', lineHeight: 1.5, mt: 0.25 }}>
                            {formalismLevel === 'pro'
                              ? `Next bottleneck after upgrade: ${nb[0]}→${nb[1]}.`
                              : `After that, a different pipe becomes the next bottleneck.`}
                          </Typography>
                        )}
                        {formalismLevel === 'pro' && bbTerminal?.state.optimalValue && (
                          <Typography variant="caption" sx={{ color: '#4ade80', display: 'block', mt: 0.5 }}>
                            Est. crop value after upgrade: ${Math.round((bbTerminal.state.optimalValue as number) * 1.05)} (stage-wise estimate)
                          </Typography>
                        )}
                      </>
                    );
                  })()}
                </Collapse>
              </Box>
            )}
          </Box>
        </Paper>

        {/* Pipe upgrade panel */}
        {selectedPipe && (
          <Paper sx={{ mt: 1, p: 1.5, borderRadius: 2, border: '1px solid #7c3aed' }}>
            <Box sx={{ display: 'flex', gap: 2, alignItems: 'center', flexWrap: 'wrap' }}>
              <Box>
                <Typography variant="subtitle2" sx={{ color: '#c084fc', fontWeight: 700 }}>
                  Pipe: {selectedPipe.from} → {selectedPipe.to}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  Drag to upgrade — triggers full P1→P2→P3 chain automatically.
                </Typography>
                {upgrading && (
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mt: 0.25 }}>
                    <CircularProgress size={10} />
                    <Typography variant="caption" color="text.secondary">Re-solving…</Typography>
                  </Box>
                )}
              </Box>
              <Box sx={{ flex: 1, minWidth: 200, px: 1 }}>
                <Slider
                  value={capDraft}
                  min={1}
                  max={Math.max(capDraft + 10, 20)}
                  step={1}
                  valueLabelDisplay="on"
                  onChange={(_, v) => handleCapSlider(v as number)}
                  sx={{ color: '#a855f7' }}
                />
              </Box>
              <Box sx={{ display: 'flex', gap: 1 }}>
                <Button size="small" variant="contained" sx={{ bgcolor: '#7c3aed' }}
                  onClick={handleApplyUpgrade}>
                  Apply ({capDraft})
                </Button>
                <Button size="small" variant="outlined"
                  onClick={() => { setSelectedPipe(null); setUpgradeResult(null); }}>
                  Cancel
                </Button>
              </Box>
            </Box>
          </Paper>
        )}

        {/* Action trace log (Phases 1 / 2 / 3) */}
        {(activeSteps.length > 0 || bbFrames.length > 0 || schedFrames.length > 0) && (
          <Paper sx={{ mt: 1, p: 1.5, borderRadius: 2 }}>
            <Box onClick={() => setTraceOpen(o => !o)}
              sx={{ display: 'flex', alignItems: 'center', gap: 0.5, cursor: 'pointer', mb: traceOpen ? 0.5 : 0 }}>
              <Typography variant="caption" sx={{ fontSize: 10, color: '#94a3b8' }}>
                {traceOpen ? '▾' : '▸'}
              </Typography>
              <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                Algorithm trace
              </Typography>
            </Box>
            <Collapse in={traceOpen}>
              <Box sx={{ maxHeight: 240, overflowY: 'auto' }}>
                {phaseEnabled.p1 && activeSteps.length > 0 && (
                  <>
                    <Typography variant="caption" sx={{ color: '#94a3b8', fontSize: 10, display: 'block', px: 0.5, pt: 0.25, pb: 0.25 }}>
                      Phase 1 — Max-flow
                    </Typography>
                    {activeSteps.map((s, i) => (
                      <Box key={i}
                        onClick={e => { e.stopPropagation(); setStepIdx(i); }}
                        sx={{
                          display: 'flex', gap: 1, py: 0.3, px: 0.5, borderRadius: 1,
                          cursor: 'pointer',
                          bgcolor: i === stepIdx ? '#333333' : 'transparent',
                          '&:hover': { bgcolor: '#2a2a2a' },
                        }}>
                        <Typography variant="caption" color="text.secondary" sx={{ minWidth: 20 }}>{i + 1}.</Typography>
                        <Typography variant="caption" sx={{ color: i === stepIdx ? '#93c5fd' : 'text.secondary', fontSize: 11 }}>
                          {s.action}
                        </Typography>
                      </Box>
                    ))}
                  </>
                )}
                {phaseEnabled.p2 && bbFrames.length > 0 && (
                  <>
                    <Typography variant="caption" sx={{ color: '#94a3b8', fontSize: 10, display: 'block', px: 0.5, pt: 0.5, pb: 0.25 }}>
                      Phase 2 — Branch &amp; Bound
                    </Typography>
                    {bbFrames.map((s, i) => (
                      <Box key={i}
                        onClick={e => { e.stopPropagation(); setBBStepIdx(i); }}
                        sx={{
                          display: 'flex', gap: 1, py: 0.3, px: 0.5, borderRadius: 1,
                          cursor: 'pointer',
                          bgcolor: i === bbStepIdx ? '#333333' : 'transparent',
                          '&:hover': { bgcolor: '#2a2a2a' },
                        }}>
                        <Typography variant="caption" color="text.secondary" sx={{ minWidth: 20 }}>{i + 1}.</Typography>
                        <Typography variant="caption" sx={{ color: i === bbStepIdx ? '#a78bfa' : 'text.secondary', fontSize: 11 }}>
                          {s.action}
                        </Typography>
                      </Box>
                    ))}
                  </>
                )}
                {phaseEnabled.p3 && schedFrames.length > 0 && (
                  <>
                    <Typography variant="caption" sx={{ color: '#94a3b8', fontSize: 10, display: 'block', px: 0.5, pt: 0.5, pb: 0.25 }}>
                      Phase 3 — Scheduling
                    </Typography>
                    {schedFrames.map((s, i) => (
                      <Box key={i}
                        onClick={e => { e.stopPropagation(); setSchedStepIdx(i); }}
                        sx={{
                          display: 'flex', gap: 1, py: 0.3, px: 0.5, borderRadius: 1,
                          cursor: 'pointer',
                          bgcolor: i === schedStepIdx ? '#333333' : 'transparent',
                          '&:hover': { bgcolor: '#2a2a2a' },
                        }}>
                        <Typography variant="caption" color="text.secondary" sx={{ minWidth: 20 }}>{i + 1}.</Typography>
                        <Typography variant="caption" sx={{ color: i === schedStepIdx ? '#22d3ee' : 'text.secondary', fontSize: 11 }}>
                          {s.action}
                        </Typography>
                      </Box>
                    ))}
                  </>
                )}
              </Box>
            </Collapse>
          </Paper>
        )}

        {/* ── G.2 Scenario diff & export (pro only) ── */}
        {formalismLevel === 'pro' && (baselineDiff || diffLoading) && (
          <Paper sx={{ mt: 1.5, p: 1.5, borderRadius: 2, border: '1px solid #7c3aed' }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
              <Typography variant="subtitle2" sx={{ fontWeight: 700, color: '#c084fc' }}>
                Scenario vs. Baseline
                {baselineDiff?.committed_at && (
                  <Typography component="span" variant="caption" color="text.secondary" sx={{ ml: 1 }}>
                    (committed {new Date(baselineDiff.committed_at).toLocaleDateString()})
                  </Typography>
                )}
              </Typography>
              <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
                {diffLoading && <CircularProgress size={14} />}
                {baselineDiff && (
                  <Button size="small" variant="outlined"
                    sx={{ color: '#c084fc', borderColor: '#7c3aed', fontSize: 11 }}
                    onClick={() => {
                      const bbTerm = bbFrames[bbFrames.length - 1];
                      const mf = terminal?.metrics.max_flow ?? terminal?.metrics.cut_capacity;
                      const scenario = {
                        network_snapshot: { source: network.source, sink: network.sink, pipes: network.pipes },
                        scenario: {
                          max_flow: mf,
                          selected_farms: (bbTerm?.state.selectedFarms ?? []) as string[],
                          total_value: bbTerm?.state.optimalValue,
                          schedule_mode: schedMode,
                          schedule: (schedFrames[schedFrames.length - 1]?.state.schedule ?? []),
                          exported_at: new Date().toISOString(),
                          note: 'Exported from Water Allocation Lab — what-if scenario. Hand off to overnight batch solver.',
                        },
                        diff: baselineDiff,
                      };
                      const blob = new Blob([JSON.stringify(scenario, null, 2)], { type: 'application/json' });
                      const a = document.createElement('a');
                      a.href = URL.createObjectURL(blob);
                      a.download = `water_scenario_${new Date().toISOString().slice(0, 10)}.json`;
                      a.click();
                    }}>
                    Export scenario →
                  </Button>
                )}
              </Box>
            </Box>
            {baselineDiff && (
              <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
                {[
                  ['Max flow', `${baselineDiff.baseline_flow} → ${baselineDiff.scenario_flow}`, baselineDiff.delta_flow > 0 ? '#4ade80' : baselineDiff.delta_flow < 0 ? '#f87171' : '#94a3b8'],
                  ['Crop value', `$${baselineDiff.baseline_value} → $${baselineDiff.scenario_value}`, baselineDiff.delta_value > 0 ? '#4ade80' : baselineDiff.delta_value < 0 ? '#f87171' : '#94a3b8'],
                ].map(([label, val, color]) => (
                  <Box key={label as string} sx={{ bgcolor: '#2a2a2a', borderRadius: 1, p: 1, minWidth: 150 }}>
                    <Typography variant="caption" color="text.secondary" sx={{ fontSize: 10 }}>{label}</Typography>
                    <Typography variant="body2" sx={{ fontWeight: 700, color: color as string, fontSize: 12 }}>{val}</Typography>
                  </Box>
                ))}
                {baselineDiff.farms_added.length > 0 && (
                  <Box sx={{ bgcolor: '#052e16', borderRadius: 1, p: 1 }}>
                    <Typography variant="caption" color="text.secondary" sx={{ fontSize: 10 }}>Farms added</Typography>
                    <Typography variant="body2" sx={{ color: '#4ade80', fontSize: 11 }}>{baselineDiff.farms_added.join(', ')}</Typography>
                  </Box>
                )}
                {baselineDiff.farms_removed.length > 0 && (
                  <Box sx={{ bgcolor: '#1c0a0a', borderRadius: 1, p: 1 }}>
                    <Typography variant="caption" color="text.secondary" sx={{ fontSize: 10 }}>Farms removed</Typography>
                    <Typography variant="body2" sx={{ color: '#f87171', fontSize: 11 }}>{baselineDiff.farms_removed.join(', ')}</Typography>
                  </Box>
                )}
                {baselineDiff.pipe_changes.length > 0 && (
                  <Box sx={{ bgcolor: '#2a2a2a', borderRadius: 1, p: 1 }}>
                    <Typography variant="caption" color="text.secondary" sx={{ fontSize: 10 }}>Pipe upgrades</Typography>
                    {baselineDiff.pipe_changes.map(pc => (
                      <Typography key={pc.pipe} variant="body2" sx={{ color: '#fbbf24', fontSize: 11 }}>
                        {pc.pipe}: {pc.baseline_capacity}→{pc.scenario_capacity} ({pc.delta > 0 ? '+' : ''}{pc.delta})
                      </Typography>
                    ))}
                  </Box>
                )}
              </Box>
            )}
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1, fontSize: 10 }}>
              Explore here, commit there. Export to hand off to the overnight batch solver.
            </Typography>
          </Paper>
        )}

        {/* ── K-12 four-question dropdowns ────────────────────────────────── */}
        <Box sx={{ mt: 2 }}>
          {[
            {
              emoji: '📖',
              label: 'What is this problem?',
              content: (
                <>
                  <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                    A pipe network carries water from aquifers and reservoirs through canals and junctions to farms and towns.
                    The first question is: <strong>how much water can flow through the network?</strong> — answered by
                    finding the <em>max-flow / min-cut</em> (the narrowest bottleneck that limits total delivery).
                  </Typography>
                  <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                    Once we know the total daily supply, the second question is: <strong>which farms should receive water today?</strong> —
                    a selection problem (branch-and-bound knapsack: maximize crop value without exceeding the water quota).
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    Finally: <strong>when should each farm be watered?</strong> — a scheduling problem (graph coloring, bin-packing,
                    or job-shop, depending on the constraints) that fits irrigations into time slots without conflicts.
                  </Typography>
                </>
              ),
            },
            {
              emoji: '🌍',
              label: 'Who needs this solved in real life?',
              content: (
                <>
                  <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                    <strong>Irrigation districts</strong> manage shared canals across dozens of farms and must allocate limited
                    water fairly and efficiently — especially during drought years when demand exceeds supply.
                  </Typography>
                  <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                    <strong>Tribal water managers</strong> — for example at the Fort Hall Aquifer (Idaho), stewarded by the
                    Shoshone-Bannock Tribes in partnership with ISU and the NSF-EPSCoR program — must balance agricultural
                    demand with long-term aquifer preservation, where over-extraction harms future generations.
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    <strong>Drought planners and water utilities</strong> use similar models to decide which crops, users, or
                    regions get priority when supply is critically low — a decision with direct economic and humanitarian impact.
                  </Typography>
                </>
              ),
            },
            {
              emoji: '🧠',
              label: 'How do computers solve it?',
              content: (
                <>
                  <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                    <strong>Phase 1 — Max-flow / Min-cut:</strong> The Edmonds-Karp algorithm repeatedly finds the shortest
                    augmenting path (BFS from source to sink) and pushes flow along it, updating residual capacities, until
                    no more paths exist. A dual BFS then identifies the min-cut — the set of pipes whose removal disconnects
                    all source-to-sink routes. These are the bottlenecks worth upgrading.
                  </Typography>
                  <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                    <strong>Phase 2 — Farm selection (Branch &amp; Bound):</strong> A search tree explores subsets of farms,
                    pruning branches whose upper bound (fractional relaxation or network-feasibility bound) falls below the
                    current best known solution. An FPTAS kicks in for large instances to guarantee a solution within 0.1% of optimal.
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    <strong>Phase 3 — Scheduling:</strong> Depending on constraints, the engine uses graph coloring
                    (conflict-free time-slot assignment), bin-packing (fitting irrigations into daily quotas), or job-shop
                    scheduling (ordered operations with machine constraints). Greedy heuristics provide fast feasible solutions;
                    exact methods run when the instance is small enough.
                  </Typography>
                </>
              ),
            },
            {
              emoji: '⚡',
              label: 'How fast? Comparing the algorithms',
              content: (
                <>
                  <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                    <strong>Phase 1 — Polynomial:</strong> Edmonds-Karp runs in O(VE²) time — fast enough for networks
                    with hundreds of nodes and pipes to solve in milliseconds. The min-cut dual BFS adds negligible overhead.
                  </Typography>
                  <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                    <strong>Phase 2 — NP-hard (exact):</strong> The farm selection problem is a variant of 0/1 knapsack, which
                    is NP-hard in general. Branch-and-bound finds exact solutions quickly for realistic farm counts (tens to
                    low hundreds), but worst-case scaling is exponential. For large instances, the FPTAS approximation delivers
                    a solution guaranteed to be within 0.1% of optimal in polynomial time.
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    <strong>Phase 3 — NP-hard (heuristic + exact):</strong> Graph coloring, bin-packing, and job-shop
                    scheduling are all NP-hard. Greedy heuristics run fast (near-linear) and produce good solutions for
                    practical schedules. Exact solvers are used when the schedule is small; a 5-second timeout falls back to
                    the greedy result. No algorithm here "defeats" NP-hardness — we get tractable solutions for realistic sizes.
                  </Typography>
                </>
              ),
            },
          ].map(({ emoji, label, content }) => (
            <Accordion
              key={label}
              disableGutters
              sx={{
                borderRadius: '10px !important',
                border: '1px solid',
                borderColor: 'divider',
                bgcolor: 'rgba(255,255,255,0.03)',
                '&:before': { display: 'none' },
                mb: 0.75,
                overflow: 'hidden',
              }}
            >
              <AccordionSummary expandIcon={<ExpandMoreIcon />} sx={{ px: 2, py: 1 }}>
                <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                  {emoji} {label}
                </Typography>
              </AccordionSummary>
              <AccordionDetails sx={{ px: 2, pb: 2, pt: 0 }}>
                {content}
              </AccordionDetails>
            </Accordion>
          ))}
        </Box>

        {/* Instructions when idle */}
        {steps.length === 0 && !anyPropagating && (
          <Paper sx={{ mt: 1.5, p: 2, borderRadius: 2, bgcolor: '#1a1a1a' }}>
            <Typography variant="subtitle2" sx={{ mb: 1 }}>How to use</Typography>
            {(formalismLevel === 'kid' ? [
              '1. Click "Solve All Phases" to see water flow, farm selection, and schedule all at once.',
              '2. Click any pipe on the map, then drag the slider to make it wider — watch the water flow change!',
              '3. Hover over a farm dot to see it light up everywhere on the page.',
              '4. Right-click an empty spot on the map to add a new farm or junction.',
              '5. Right-click any node or pipe to edit its values or delete it.',
              '6. Left-click drag any node to move it. Hover a pipe and drag its midpoint dot to curve it.',
            ] : [
              '1. Click "Solve All Phases" — runs Edmonds-Karp → B&B farm selection → scheduling in one gesture.',
              '2. Or click a pipe on the network canvas, drag the capacity slider — all three panels update automatically.',
              '3. Right-click a farm node → Edit Farm Data (demand, value, duration, scheduling conflicts).',
              '4. Right-click a pipe → Edit Capacity or Delete Pipe.',
              '5. Right-click empty canvas → Add Farm / Junction / Aquifer (positions at click coordinates).',
              '6. Left-click drag any node to reposition it in the layout.',
              '7. Hover a pipe and drag its purple midpoint handle to curve it; double-click to reset.',
              '8. Step through each phase frame-by-frame with the Prev/Next controls.',
              '9. Hover a farm node anywhere — it highlights in all three panels.',
            ]).map(t => (
              <Typography key={t} variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.5 }}>
                {t}
              </Typography>
            ))}
          </Paper>
        )}
      </Box>

      {/* ── Context menu (fixed-position) ─────────────────────────────────── */}
      {ctxMenu && (
        <>
          <Box sx={{ position: 'fixed', inset: 0, zIndex: 9998 }} onClick={() => setCtxMenu(null)} />
          <Paper elevation={8} sx={{
            position: 'fixed', top: ctxMenu.sy, left: ctxMenu.sx,
            zIndex: 9999, bgcolor: '#2a2a2a', border: '1px solid #334155',
            borderRadius: 1, py: 0.5, minWidth: 180,
          }}>
            {ctxMenu.kind === 'node' && (() => {
              const node = allNodes.find(n => n.id === ctxMenu.nodeId);
              const fid = node?.kind === 'farm' ? nodeToFarmId.get(ctxMenu.nodeId) : null;
              const isSource = ctxMenu.nodeId === network.source;
              return (
                <>
                  <Typography variant="caption" sx={{ px: 1.5, py: 0.5, display: 'block', color: '#64748b', fontSize: 10, borderBottom: '1px solid #2a2a2a' }}>
                    {node?.kind ?? 'node'}: {ctxMenu.nodeId}
                  </Typography>
                  <Button fullWidth size="small"
                    sx={{ justifyContent: 'flex-start', px: 1.5, py: 0.5, color: '#93c5fd', fontSize: 12, textTransform: 'none' }}
                    onClick={() => { setEditTarget({ kind: 'renameNode', nodeId: ctxMenu.nodeId }); setCtxMenu(null); }}>
                    Rename…
                  </Button>
                  {fid && (
                    <Button fullWidth size="small"
                      sx={{ justifyContent: 'flex-start', px: 1.5, py: 0.5, color: '#c084fc', fontSize: 12, textTransform: 'none' }}
                      onClick={() => { setEditTarget({ kind: 'editFarm', farmId: fid }); setCtxMenu(null); }}>
                      Edit Farm Data…
                    </Button>
                  )}
                  {isSource ? (
                    <Typography variant="caption" sx={{ px: 1.5, py: 0.75, display: 'block', color: '#475569', fontSize: 11 }}>
                      (source node — cannot delete)
                    </Typography>
                  ) : (
                    <Button fullWidth size="small"
                      sx={{ justifyContent: 'flex-start', px: 1.5, py: 0.5, color: '#f87171', fontSize: 12, textTransform: 'none' }}
                      onClick={() => handleDeleteNode(ctxMenu.nodeId)}>
                      Delete Node
                    </Button>
                  )}
                </>
              );
            })()}

            {ctxMenu.kind === 'edge' && (
              <>
                <Typography variant="caption" sx={{ px: 1.5, py: 0.5, display: 'block', color: '#64748b', fontSize: 10 }}>
                  pipe: {ctxMenu.from} → {ctxMenu.to}
                </Typography>
                <Button fullWidth size="small"
                  sx={{ justifyContent: 'flex-start', px: 1.5, py: 0.5, color: '#c084fc', fontSize: 12, textTransform: 'none' }}
                  onClick={() => { setEditTarget({ kind: 'editEdge', from: ctxMenu.from, to: ctxMenu.to }); setCtxMenu(null); }}>
                  Edit Capacity…
                </Button>
                <Button fullWidth size="small"
                  sx={{ justifyContent: 'flex-start', px: 1.5, py: 0.5, color: '#f87171', fontSize: 12, textTransform: 'none' }}
                  onClick={() => handleDeletePipe(ctxMenu.from, ctxMenu.to)}>
                  Delete Pipe
                </Button>
              </>
            )}

            {ctxMenu.kind === 'canvas' && (
              <>
                <Typography variant="caption" sx={{ px: 1.5, py: 0.5, display: 'block', color: '#64748b', fontSize: 10 }}>
                  Add node at ({Math.round(ctxMenu.vx)}, {Math.round(ctxMenu.vy)})
                </Typography>
                {(['source', 'junction', 'sink'] as const).map(kind => (
                  <Button key={kind} fullWidth size="small"
                    sx={{ justifyContent: 'flex-start', px: 1.5, py: 0.5, color: '#94a3b8', fontSize: 12, textTransform: 'none' }}
                    onClick={() => { setEditTarget({ kind: 'addNode', nodeKind: kind, vx: ctxMenu.vx, vy: ctxMenu.vy }); setCtxMenu(null); }}>
                    + {kind.charAt(0).toUpperCase() + kind.slice(1)}
                  </Button>
                ))}
              </>
            )}
          </Paper>
        </>
      )}

      {/* ── Edit / Add modals ─────────────────────────────────────────────── */}
      {editTarget?.kind === 'editFarm' && (() => {
        const farm = network.farms.find(f => f.id === editTarget.farmId);
        if (!farm) return null;
        return (
          <EditFarmModal
            farm={farm}
            allFarms={network.farms}
            onClose={() => setEditTarget(null)}
            onApply={patch => {
              const newNbrs = patch.neighbors ?? farm.neighbors;
              const updatedFarms = network.farms.map(f => {
                if (f.id === farm.id) return { ...f, ...patch };
                const shouldBe = newNbrs.includes(f.id);
                const isCur   = f.neighbors.includes(farm.id);
                if (shouldBe && !isCur) return { ...f, neighbors: [...f.neighbors, farm.id] };
                if (!shouldBe && isCur) return { ...f, neighbors: f.neighbors.filter(n => n !== farm.id) };
                return f;
              });
              commitNetworkEdit({ ...network, farms: updatedFarms });
            }}
          />
        );
      })()}

      {editTarget?.kind === 'editEdge' && (() => {
        const pipe = network.pipes.find(p => p.from === editTarget.from && p.to === editTarget.to);
        if (!pipe) return null;
        return (
          <EditEdgeModal
            pipe={pipe}
            onClose={() => setEditTarget(null)}
            onApply={cap => commitNetworkEdit({
              ...network,
              pipes: network.pipes.map(p =>
                p.from === editTarget.from && p.to === editTarget.to ? { ...p, capacity: cap } : p,
              ),
            })}
          />
        );
      })()}

      {editTarget?.kind === 'addNode' && (
        <AddNodeModal
          nodeKind={editTarget.nodeKind}
          vx={editTarget.vx}
          vy={editTarget.vy}
          existingIds={[...network.nodes.map(n => n.id), ...network.farms.map(f => f.id), network.sink]}
          allFarms={network.farms}
          onClose={() => setEditTarget(null)}
          onApply={(node, farm) => {
            const newFarms = farm
              ? (() => {
                  const withNew = [...network.farms, farm];
                  return withNew.map(f => {
                    if (f.id === farm.id) return f;
                    if (farm.neighbors.includes(f.id) && !f.neighbors.includes(farm.id))
                      return { ...f, neighbors: [...f.neighbors, farm.id] };
                    return f;
                  });
                })()
              : network.farms;
            commitNetworkEdit({ ...network, nodes: [...network.nodes, node], farms: newFarms });
          }}
        />
      )}

      {editTarget?.kind === 'addEdge' && (
        <AddEdgeModal
          from={editTarget.from}
          to={editTarget.to}
          onClose={() => setEditTarget(null)}
          onApply={cap => commitNetworkEdit({
            ...network,
            pipes: [...network.pipes, { from: editTarget.from, to: editTarget.to, capacity: cap }],
          })}
        />
      )}

      {editTarget?.kind === 'renameNode' && (
        <RenameNodeModal
          nodeId={editTarget.nodeId}
          existingIds={[...network.nodes.map(n => n.id), ...network.farms.map(f => f.id), network.sink]}
          onClose={() => setEditTarget(null)}
          onApply={newId => { handleRenameNode(editTarget.nodeId, newId); setEditTarget(null); }}
        />
      )}
    </Box>
  );
}

// ─── Wrapper that provides the coordination context ───────────────────────────

export default function WaterAllocationWorkspace() {
  return (
    <WaterCoordinationProvider>
      <WorkspaceInner />
    </WaterCoordinationProvider>
  );
}

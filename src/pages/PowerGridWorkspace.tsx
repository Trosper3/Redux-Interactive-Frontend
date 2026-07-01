import React, { useState, useCallback, useRef } from 'react';
import {
  Box, Paper, Button, Typography, Alert, Slider,
  Select, MenuItem, FormControl, Chip, Divider,
  Dialog, DialogTitle, DialogContent, DialogActions,
  TextField, Switch, FormControlLabel,
} from '@mui/material';
import TopBanner from '../components/TopBanner';

// ── Types ─────────────────────────────────────────────────────────────────────

interface BusData { id: number; name: string; x: number; y: number; isGen: boolean; Pd: number; }
interface GenData  { busId: number; cap: number; cost: number; name: string; }
interface LineData { id: number; from: number; to: number; X: number; Pmax: number; name: string; }

interface GridResult {
  angles:          Map<number, number>;
  lineFlows:       Map<number, number>;
  lineLoading:     Map<number, number>;
  genDispatch:     Map<number, number>;
  slackMW:         number;
  totalLoad:       number;
  totalGen:        number;
  overloadedLineIds: number[];
  islandedBusIds:  number[];
  slackBusId:      number;
  isStable:        boolean;
  infeasible:      boolean;
}

// ── IEEE 14-bus initial data ───────────────────────────────────────────────────

const INIT_BUSES: BusData[] = [
  { id: 1,  name:'B1',  x:75,  y:200, isGen:true,  Pd:0    },
  { id: 2,  name:'B2',  x:210, y:118, isGen:true,  Pd:21.7 },
  { id: 3,  name:'B3',  x:192, y:322, isGen:true,  Pd:94.2 },
  { id: 4,  name:'B4',  x:338, y:238, isGen:false, Pd:47.8 },
  { id: 5,  name:'B5',  x:218, y:224, isGen:false, Pd:7.6  },
  { id: 6,  name:'B6',  x:398, y:104, isGen:true,  Pd:11.2 },
  { id: 7,  name:'B7',  x:432, y:214, isGen:false, Pd:0    },
  { id: 8,  name:'B8',  x:498, y:108, isGen:true,  Pd:0    },
  { id: 9,  name:'B9',  x:488, y:294, isGen:false, Pd:29.5 },
  { id: 10, name:'B10', x:538, y:354, isGen:false, Pd:9.0  },
  { id: 11, name:'B11', x:478, y:174, isGen:false, Pd:3.5  },
  { id: 12, name:'B12', x:572, y:78,  isGen:false, Pd:6.1  },
  { id: 13, name:'B13', x:602, y:154, isGen:false, Pd:13.5 },
  { id: 14, name:'B14', x:612, y:324, isGen:false, Pd:14.9 },
];

const INIT_GENS: GenData[] = [
  { busId:1, cap:250, cost:20, name:'G1 (Slack)' },
  { busId:2, cap:80,  cost:25, name:'G2' },
  { busId:3, cap:60,  cost:35, name:'G3' },
  { busId:6, cap:50,  cost:30, name:'G6' },
  { busId:8, cap:50,  cost:28, name:'G8' },
];

const INIT_LINES: LineData[] = [
  { id:0,  from:1,  to:2,  X:0.05917, Pmax:180, name:'L1-2'   },
  { id:1,  from:1,  to:5,  X:0.22304, Pmax:80,  name:'L1-5'   },
  { id:2,  from:2,  to:3,  X:0.19797, Pmax:80,  name:'L2-3'   },
  { id:3,  from:2,  to:4,  X:0.17632, Pmax:80,  name:'L2-4'   },
  { id:4,  from:2,  to:5,  X:0.17388, Pmax:80,  name:'L2-5'   },
  { id:5,  from:3,  to:4,  X:0.17103, Pmax:80,  name:'L3-4'   },
  { id:6,  from:4,  to:5,  X:0.04211, Pmax:100, name:'L4-5'   },
  { id:7,  from:4,  to:7,  X:0.20912, Pmax:80,  name:'L4-7'   },
  { id:8,  from:4,  to:9,  X:0.55618, Pmax:80,  name:'L4-9'   },
  { id:9,  from:5,  to:6,  X:0.25202, Pmax:80,  name:'L5-6'   },
  { id:10, from:6,  to:11, X:0.19890, Pmax:50,  name:'L6-11'  },
  { id:11, from:6,  to:12, X:0.25581, Pmax:50,  name:'L6-12'  },
  { id:12, from:6,  to:13, X:0.13027, Pmax:50,  name:'L6-13'  },
  { id:13, from:7,  to:8,  X:0.17615, Pmax:50,  name:'L7-8'   },
  { id:14, from:7,  to:9,  X:0.11001, Pmax:80,  name:'L7-9'   },
  { id:15, from:9,  to:10, X:0.08450, Pmax:50,  name:'L9-10'  },
  { id:16, from:9,  to:14, X:0.27038, Pmax:50,  name:'L9-14'  },
  { id:17, from:10, to:11, X:0.19207, Pmax:50,  name:'L10-11' },
  { id:18, from:12, to:13, X:0.19988, Pmax:30,  name:'L12-13' },
  { id:19, from:13, to:14, X:0.34802, Pmax:50,  name:'L13-14' },
];

// ── Math helpers ───────────────────────────────────────────────────────────────

function gaussElim(A: number[][], b: number[]): number[] {
  const n = A.length;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let col = 0; col < n; col++) {
    let maxRow = col;
    for (let r = col + 1; r < n; r++) {
      if (Math.abs(M[r][col]) > Math.abs(M[maxRow][col])) maxRow = r;
    }
    [M[col], M[maxRow]] = [M[maxRow], M[col]];
    if (Math.abs(M[col][col]) < 1e-12) continue;
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const f = M[r][col] / M[col][col];
      for (let j = col; j <= n; j++) M[r][j] -= f * M[col][j];
    }
  }
  return M.map((row, i) => (Math.abs(row[i]) < 1e-12 ? 0 : row[n] / row[i]));
}

function ptSegDist(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
  const dx = x2 - x1, dy = y2 - y1, lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-10) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
  return Math.hypot(x1 + t * dx - px, y1 + t * dy - py);
}

// ── DC power flow ──────────────────────────────────────────────────────────────

function runDCFlow(
  buses: BusData[], lines: LineData[], gens: GenData[],
  opts: { loadFactor: number; removedLineId: number | null; removedGenBus: number | null }
): GridResult {
  const busToIdx = new Map<number, number>();
  buses.forEach((b, i) => busToIdx.set(b.id, i));
  const n = buses.length;

  // Slack = cheapest generator bus
  const sortedGens = [...gens].sort((a, b) => a.cost - b.cost);
  const slackBusId = sortedGens[0]?.busId ?? buses[0]?.id ?? 1;
  const slackIdx   = busToIdx.get(slackBusId) ?? 0;

  const activeLines = lines.filter(l => l.id !== opts.removedLineId);
  const activeGens  = gens.filter(g => g.busId !== opts.removedGenBus);

  const totalLoad = buses.reduce((s, b) => s + b.Pd * opts.loadFactor, 0);

  // Economic dispatch (merit order, non-slack first)
  const Pg = new Map<number, number>(buses.map(b => [b.id, 0]));
  const nonSlack = activeGens.filter(g => g.busId !== slackBusId).sort((a, b) => a.cost - b.cost);
  let remaining = totalLoad;
  for (const g of nonSlack) {
    const d = Math.min(g.cap, Math.max(0, remaining));
    Pg.set(g.busId, (Pg.get(g.busId) ?? 0) + d);
    remaining -= d;
  }
  const slackGen = activeGens.find(g => g.busId === slackBusId);
  const slackMW  = Math.min(slackGen?.cap ?? 9999, Math.max(0, remaining));
  Pg.set(slackBusId, slackMW);

  // Net injection per unit (100 MVA base)
  const P_pu = buses.map(b => ((Pg.get(b.id) ?? 0) - b.Pd * opts.loadFactor) / 100);

  // Build B matrix
  const B: number[][] = Array.from({ length: n }, () => new Array(n).fill(0));
  for (const l of activeLines) {
    const i = busToIdx.get(l.from), j = busToIdx.get(l.to);
    if (i === undefined || j === undefined) continue;
    const b = 1 / l.X;
    B[i][i] += b; B[j][j] += b; B[i][j] -= b; B[j][i] -= b;
  }

  // BFS from slack to find reachable buses
  const reachable = new Set<number>([slackIdx]);
  const queue = [slackIdx];
  while (queue.length > 0) {
    const cur = queue.shift()!;
    for (const l of activeLines) {
      const ni = busToIdx.get(l.from) ?? -1, nj = busToIdx.get(l.to) ?? -1;
      if (ni === cur && !reachable.has(nj) && nj >= 0) { reachable.add(nj); queue.push(nj); }
      if (nj === cur && !reachable.has(ni) && ni >= 0) { reachable.add(ni); queue.push(ni); }
    }
  }
  const islandedBusIds = buses.filter((_, i) => !reachable.has(i)).map(b => b.id);

  // Solve reduced system
  const solveBusIdxs = [...reachable].filter(i => i !== slackIdx).sort((a, b) => a - b);
  const angles = new Map<number, number>(buses.map(b => [b.id, 0]));

  if (solveBusIdxs.length > 0) {
    const m = solveBusIdxs.length;
    const Bred = Array.from({ length: m }, (_, ri) =>
      Array.from({ length: m }, (_, rj) => B[solveBusIdxs[ri]][solveBusIdxs[rj]])
    );
    const Pred = solveBusIdxs.map(i => P_pu[i]);
    const theta = gaussElim(Bred, Pred);
    solveBusIdxs.forEach((busIdx, ri) => angles.set(buses[busIdx].id, theta[ri]));
  }

  // Line flows
  const lineFlows   = new Map<number, number>();
  const lineLoading = new Map<number, number>();
  for (const l of lines) {
    if (l.id === opts.removedLineId) { lineFlows.set(l.id, 0); lineLoading.set(l.id, 0); continue; }
    const flow = ((angles.get(l.from) ?? 0) - (angles.get(l.to) ?? 0)) / l.X * 100;
    lineFlows.set(l.id, flow);
    lineLoading.set(l.id, Math.abs(flow) / l.Pmax);
  }

  const overloadedLineIds = lines
    .filter(l => l.id !== opts.removedLineId && (lineLoading.get(l.id) ?? 0) > 1.0)
    .map(l => l.id);

  const genDispatch = new Map<number, number>(gens.map(g => [g.busId, Pg.get(g.busId) ?? 0]));
  const totalGen    = [...Pg.values()].reduce((s, v) => s + Math.max(0, v), 0);
  const infeasible  = slackMW >= (slackGen?.cap ?? 9999) - 0.5 && remaining > 0.5;

  return {
    angles, lineFlows, lineLoading, genDispatch, slackMW, totalLoad, totalGen,
    overloadedLineIds, islandedBusIds, slackBusId,
    isStable: overloadedLineIds.length === 0 && islandedBusIds.length === 0 && !infeasible,
    infeasible,
  };
}

// ── Component ──────────────────────────────────────────────────────────────────

type ScenarioType = 'base' | 'contingency-line' | 'contingency-gen' | 'load-increase';
type EditMode     = 'move' | 'connect';

const NODE_R   = 14;
const VB_W     = 700;
const VB_H     = 420;

const PowerGridWorkspace: React.FC = () => {
  // ── Grid state ───────────────────────────────────────────────────────────
  const [buses,   setBuses]   = useState<BusData[]>([...INIT_BUSES]);
  const [lines,   setLines]   = useState<LineData[]>([...INIT_LINES]);
  const [gens,    setGens]    = useState<GenData[]>([...INIT_GENS]);
  const [nextBusId, setNextBusId] = useState(15);
  const [nextLineId, setNextLineId] = useState(20);

  // ── Scenario / results ───────────────────────────────────────────────────
  const [scenario,        setScenario]        = useState<ScenarioType>('base');
  const [contingencyLine, setContingencyLine] = useState(0);
  const [contingencyGen,  setContingencyGen]  = useState(1);
  const [loadFactor,      setLoadFactor]      = useState(1.0);
  const [results,         setResults]         = useState<GridResult | null>(null);
  const [hasRun,          setHasRun]          = useState(false);

  // ── Canvas interaction ───────────────────────────────────────────────────
  const [editMode,  setEditMode]  = useState<EditMode>('move');
  const [nodeDrag,  setNodeDrag]  = useState<{ id: number; ox: number; oy: number } | null>(null);
  const [edgeDrag,  setEdgeDrag]  = useState<{ fromId: number; x: number; y: number } | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  // ── Add-bus dialog ───────────────────────────────────────────────────────
  const [addBusAt,    setAddBusAt]    = useState<{ x: number; y: number } | null>(null);
  const [newBusName,  setNewBusName]  = useState('');
  const [newBusLoad,  setNewBusLoad]  = useState('0');
  const [newBusIsGen, setNewBusIsGen] = useState(false);
  const [newBusCap,   setNewBusCap]   = useState('50');
  const [newBusCost,  setNewBusCost]  = useState('30');

  // ── Add-line dialog ──────────────────────────────────────────────────────
  const [addLinePair, setAddLinePair] = useState<{ fromId: number; toId: number } | null>(null);
  const [newLineX,    setNewLineX]    = useState('0.20');
  const [newLinePmax, setNewLinePmax] = useState('80');

  // ── Helpers ──────────────────────────────────────────────────────────────
  const toSvg = useCallback((e: React.MouseEvent): { x: number; y: number } => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0 };
    const pt = svg.createSVGPoint();
    pt.x = e.clientX; pt.y = e.clientY;
    const m = svg.getScreenCTM();
    if (!m) return { x: 0, y: 0 };
    const p = pt.matrixTransform(m.inverse());
    return { x: p.x, y: p.y };
  }, []);

  const busAt = useCallback((x: number, y: number, excludeId?: number) =>
    buses.find(b => b.id !== excludeId && Math.hypot(x - b.x, y - b.y) <= NODE_R),
  [buses]);

  // ── Mouse handlers ────────────────────────────────────────────────────────
  const onMouseDown = useCallback((e: React.MouseEvent<SVGSVGElement>) => {
    if (e.button !== 0) return;
    const { x, y } = toSvg(e);
    const hit = busAt(x, y);
    if (!hit) return;
    e.preventDefault();
    if (editMode === 'connect') {
      setEdgeDrag({ fromId: hit.id, x, y });
    } else {
      setNodeDrag({ id: hit.id, ox: x - hit.x, oy: y - hit.y });
    }
  }, [editMode, busAt, toSvg]);

  const onMouseMove = useCallback((e: React.MouseEvent<SVGSVGElement>) => {
    const { x, y } = toSvg(e);
    if (nodeDrag) {
      setBuses(prev => prev.map(b =>
        b.id === nodeDrag.id ? { ...b, x: x - nodeDrag.ox, y: y - nodeDrag.oy } : b
      ));
    } else if (edgeDrag) {
      setEdgeDrag(prev => prev ? { ...prev, x, y } : null);
    }
  }, [nodeDrag, edgeDrag, toSvg]);

  const onMouseUp = useCallback((e: React.MouseEvent<SVGSVGElement>) => {
    if (edgeDrag) {
      const { x, y } = toSvg(e);
      const target = busAt(x, y, edgeDrag.fromId);
      if (target) {
        // Prevent duplicate lines
        const exists = lines.some(l =>
          (l.from === edgeDrag.fromId && l.to === target.id) ||
          (l.from === target.id && l.to === edgeDrag.fromId)
        );
        if (!exists) {
          setAddLinePair({ fromId: edgeDrag.fromId, toId: target.id });
          setNewLineX('0.20'); setNewLinePmax('80');
        }
      }
      setEdgeDrag(null);
    }
    setNodeDrag(null);
  }, [edgeDrag, busAt, lines, toSvg]);

  const onContextMenu = useCallback((e: React.MouseEvent<SVGSVGElement>) => {
    e.preventDefault();
    const { x, y } = toSvg(e);

    // Right-click on bus → remove bus + connected lines
    const hitBus = busAt(x, y);
    if (hitBus) {
      setBuses(prev  => prev.filter(b => b.id !== hitBus.id));
      setLines(prev  => prev.filter(l => l.from !== hitBus.id && l.to !== hitBus.id));
      setGens(prev   => prev.filter(g => g.busId !== hitBus.id));
      setResults(null);
      return;
    }

    // Right-click on line → remove line
    for (const l of lines) {
      const src = buses.find(b => b.id === l.from);
      const tgt = buses.find(b => b.id === l.to);
      if (!src || !tgt) continue;
      if (ptSegDist(x, y, src.x, src.y, tgt.x, tgt.y) < 6) {
        setLines(prev => prev.filter(ll => ll.id !== l.id));
        setResults(null);
        return;
      }
    }

    // Right-click on empty canvas → add bus
    setAddBusAt({ x, y });
    setNewBusName(`B${nextBusId}`);
    setNewBusLoad('0');
    setNewBusIsGen(false);
    setNewBusCap('50');
    setNewBusCost('30');
  }, [toSvg, busAt, buses, lines, nextBusId]);

  // ── CRUD ──────────────────────────────────────────────────────────────────
  const confirmAddBus = useCallback(() => {
    if (!addBusAt) return;
    const newBus: BusData = {
      id: nextBusId, name: newBusName || `B${nextBusId}`,
      x: addBusAt.x, y: addBusAt.y,
      isGen: newBusIsGen, Pd: Math.max(0, parseFloat(newBusLoad) || 0),
    };
    setBuses(prev => [...prev, newBus]);
    if (newBusIsGen) {
      setGens(prev => [...prev, {
        busId: nextBusId, cap: Math.max(1, parseFloat(newBusCap) || 50),
        cost: Math.max(1, parseFloat(newBusCost) || 30), name: `G${nextBusId}`,
      }]);
    }
    setNextBusId(n => n + 1);
    setAddBusAt(null);
    setResults(null);
  }, [addBusAt, nextBusId, newBusName, newBusLoad, newBusIsGen, newBusCap, newBusCost]);

  const confirmAddLine = useCallback(() => {
    if (!addLinePair) return;
    const src = buses.find(b => b.id === addLinePair.fromId);
    const tgt = buses.find(b => b.id === addLinePair.toId);
    const newLine: LineData = {
      id: nextLineId,
      from: addLinePair.fromId, to: addLinePair.toId,
      X: Math.max(0.001, parseFloat(newLineX) || 0.20),
      Pmax: Math.max(1, parseFloat(newLinePmax) || 80),
      name: `L${src?.name.slice(1) ?? addLinePair.fromId}-${tgt?.name.slice(1) ?? addLinePair.toId}`,
    };
    setLines(prev => [...prev, newLine]);
    setNextLineId(n => n + 1);
    setAddLinePair(null);
    setResults(null);
  }, [addLinePair, nextLineId, newLineX, newLinePmax, buses]);

  const handleReset = useCallback(() => {
    setBuses([...INIT_BUSES]); setLines([...INIT_LINES]); setGens([...INIT_GENS]);
    setNextBusId(15); setNextLineId(20); setResults(null); setHasRun(false);
  }, []);

  const handleRun = useCallback(() => {
    const removedLineId = scenario === 'contingency-line' ? (lines[contingencyLine]?.id ?? null) : null;
    let removedGenBus: number | null = null;
    if (scenario === 'contingency-gen') {
      const slackId = [...gens].sort((a, b) => a.cost - b.cost)[0]?.busId;
      const nsg = gens.filter(g => g.busId !== slackId);
      removedGenBus = nsg[Math.min(contingencyGen, nsg.length - 1)]?.busId ?? null;
    }
    const lf = scenario === 'load-increase' ? loadFactor : 1.0;
    setResults(runDCFlow(buses, lines, gens, { loadFactor: lf, removedLineId, removedGenBus }));
    setHasRun(true);
  }, [scenario, contingencyLine, contingencyGen, loadFactor, buses, lines, gens]);

  // ── SVG color helpers ──────────────────────────────────────────────────────
  const lineStroke = (l: LineData): string => {
    if (!results) return '#ff9800';
    const loading = results.lineLoading.get(l.id) ?? 0;
    if (loading > 1.0) return '#f44336';
    if (loading > 0.9) return '#ff5722';
    if (loading > 0.7) return '#ff9800';
    return '#4caf50';
  };
  const lineThick = (l: LineData): number => {
    if (!results) return 1.5;
    const pct = results.lineLoading.get(l.id) ?? 0;
    return pct > 1.0 ? 3.5 : pct > 0.7 ? 2.5 : 1.5;
  };
  const busRing = (b: BusData): string => {
    if (results?.islandedBusIds.includes(b.id)) return '#666';
    if (results?.overloadedLineIds.some(id => { const l = lines.find(ll => ll.id === id); return l?.from === b.id || l?.to === b.id; })) return '#f44336';
    return b.isGen ? '#90caf9' : '#78909c';
  };
  const busFill = (b: BusData): string => {
    if (results?.islandedBusIds.includes(b.id)) return '#2a2a2a';
    return b.isGen ? '#0d47a1' : '#37474f';
  };

  const nonSlackGens = gens.filter(g => g.busId !== [...gens].sort((a,b) => a.cost - b.cost)[0]?.busId);

  return (
    <Box sx={{ bgcolor: 'background.default', minHeight: '100vh', pb: 4 }}>
      <TopBanner title="Power Grid — IEEE 14-Bus" />

      <Box sx={{ maxWidth: 940, mx: 'auto', px: 2, pt: 2 }}>

        {/* ── Visualization ──────────────────────────────────────────────── */}
        <Paper elevation={0} sx={{ p: 2, mb: 2, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1.5, flexWrap: 'wrap', gap: 1 }}>
            <Typography variant="subtitle2" color="primary" sx={{ fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.5 }}>
              Visualization
            </Typography>
            <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
              <Typography variant="caption" color="text.secondary" sx={{ mr: 0.5 }}>Mode:</Typography>
              <Button size="small" variant={editMode === 'move'    ? 'contained' : 'outlined'} onClick={() => setEditMode('move')}    sx={{ minWidth: 70, fontSize: '0.7rem' }}>✥ Move</Button>
              <Button size="small" variant={editMode === 'connect' ? 'contained' : 'outlined'} onClick={() => setEditMode('connect')} sx={{ minWidth: 80, fontSize: '0.7rem' }}>⌒ Connect</Button>
            </Box>
          </Box>

          <Typography variant="caption" color="text.disabled" sx={{ display: 'block', mb: 1, fontSize: '0.68rem' }}>
            Right-click canvas → add bus · Right-click bus/line → remove · {editMode === 'move' ? 'Drag bus → move' : 'Drag bus → bus → add line'}
          </Typography>

          <Box sx={{ width: '100%', height: 420, bgcolor: 'background.default', border: '1px solid', borderColor: 'divider', borderRadius: 2, overflow: 'hidden', cursor: editMode === 'connect' ? 'crosshair' : 'default' }}>
            <svg ref={svgRef} viewBox={`0 0 ${VB_W} ${VB_H}`} preserveAspectRatio="xMidYMid meet"
              style={{ display: 'block', width: '100%', height: '100%', userSelect: 'none' }}
              onMouseDown={onMouseDown} onMouseMove={onMouseMove}
              onMouseUp={onMouseUp} onMouseLeave={onMouseUp}
              onContextMenu={onContextMenu}>

              {/* Edge drag preview */}
              {edgeDrag && (() => {
                const src = buses.find(b => b.id === edgeDrag.fromId);
                if (!src) return null;
                return <line x1={src.x} y1={src.y} x2={edgeDrag.x} y2={edgeDrag.y}
                  stroke="#ff9800" strokeWidth={1.5} strokeDasharray="5,3" opacity={0.7} />;
              })()}

              {/* Transmission lines */}
              {lines.map(l => {
                const src = buses.find(b => b.id === l.from);
                const tgt = buses.find(b => b.id === l.to);
                if (!src || !tgt) return null;
                const mx = (src.x + tgt.x) / 2, my = (src.y + tgt.y) / 2;
                const flowMW = results?.lineFlows.get(l.id) ?? null;
                const color  = lineStroke(l);
                return (
                  <g key={`line-${l.id}`}>
                    <line x1={src.x} y1={src.y} x2={tgt.x} y2={tgt.y}
                      stroke={color} strokeWidth={lineThick(l)} opacity={0.88} />
                    {flowMW !== null && Math.abs(flowMW) > 0.5 && (
                      <g style={{ pointerEvents: 'none' }}>
                        <rect x={mx - 17} y={my - 7} width={34} height={14} rx={2} fill="rgba(0,0,0,0.82)" />
                        <text x={mx} y={my} textAnchor="middle" dominantBaseline="central"
                          fill={color} fontSize={9} fontWeight="bold">
                          {Math.abs(flowMW).toFixed(0)}MW
                        </text>
                      </g>
                    )}
                  </g>
                );
              })}

              {/* Bus nodes */}
              {buses.map(b => {
                const genEntry = gens.find(g => g.busId === b.id);
                const dispMW   = results?.genDispatch.get(b.id);
                return (
                  <g key={`bus-${b.id}`} style={{ cursor: editMode === 'move' ? 'grab' : 'crosshair' }}>
                    {b.isGen && <circle cx={b.x} cy={b.y} r={NODE_R + 5} fill="transparent"
                      stroke={busRing(b)} strokeWidth={1} strokeDasharray="3,2" opacity={0.5} />}
                    <circle cx={b.x} cy={b.y} r={NODE_R} fill={busFill(b)} stroke={busRing(b)} strokeWidth={2} />
                    <text x={b.x} y={b.y} textAnchor="middle" dominantBaseline="central"
                      fill="#fff" fontSize={8.5} fontWeight="bold">{b.name}</text>
                    {dispMW != null && (
                      <text x={b.x} y={b.y + NODE_R + 11} textAnchor="middle" fill="#90caf9" fontSize={8}>
                        {dispMW.toFixed(0)}MW
                      </text>
                    )}
                    {genEntry && dispMW == null && (
                      <text x={b.x} y={b.y + NODE_R + 11} textAnchor="middle" fill="#546e7a" fontSize={8}>
                        {genEntry.cap}MW cap
                      </text>
                    )}
                  </g>
                );
              })}

              {/* Legend */}
              <g transform="translate(8,8)">
                {[{ c:'#4caf50',t:'<70%' },{ c:'#ff9800',t:'70–90%' },{ c:'#f44336',t:'>100%' }].map(({ c, t }, i) => (
                  <g key={i} transform={`translate(0,${i * 15})`}>
                    <rect x={0} y={1} width={16} height={7} rx={2} fill={c} />
                    <text x={20} y={7.5} fill="#9ca3af" fontSize={8.5}>{t}</text>
                  </g>
                ))}
                <g transform="translate(0,50)"><circle cx={8} cy={4} r={6} fill="#0d47a1" stroke="#90caf9" strokeWidth={1.5} /><text x={18} y={8} fill="#9ca3af" fontSize={8.5}>Gen bus</text></g>
                <g transform="translate(0,65)"><circle cx={8} cy={4} r={6} fill="#37474f" stroke="#78909c" strokeWidth={1.5} /><text x={18} y={8} fill="#9ca3af" fontSize={8.5}>Load bus</text></g>
              </g>
            </svg>
          </Box>
        </Paper>

        {/* ── Controls ───────────────────────────────────────────────────── */}
        <Paper elevation={0} sx={{ p: 2, mb: 2, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
          <Typography variant="subtitle2" color="primary" sx={{ mb: 1.5, fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.5 }}>
            Controls
          </Typography>

          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.75 }}>Scenario</Typography>
          <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', mb: 2 }}>
            {([
              { key:'base',             label:'Base Case'     },
              { key:'contingency-line', label:'N-1 Line'      },
              { key:'contingency-gen',  label:'N-1 Generator' },
              { key:'load-increase',    label:'Load Increase' },
            ] as { key: ScenarioType; label: string }[]).map(s => (
              <Button key={s.key} size="small" variant={scenario === s.key ? 'contained' : 'outlined'}
                onClick={() => setScenario(s.key)} sx={{ fontWeight: scenario === s.key ? 700 : 400 }}>
                {s.label}
              </Button>
            ))}
          </Box>

          {scenario === 'contingency-line' && lines.length > 0 && (
            <Box sx={{ mb: 2 }}>
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.75 }}>Remove Line</Typography>
              <FormControl size="small" sx={{ minWidth: 180 }}>
                <Select value={Math.min(contingencyLine, lines.length - 1)} onChange={e => setContingencyLine(Number(e.target.value))}>
                  {lines.map((l, i) => <MenuItem key={l.id} value={i}>{l.name}</MenuItem>)}
                </Select>
              </FormControl>
            </Box>
          )}

          {scenario === 'contingency-gen' && nonSlackGens.length > 0 && (
            <Box sx={{ mb: 2 }}>
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.75 }}>Remove Generator</Typography>
              <FormControl size="small" sx={{ minWidth: 180 }}>
                <Select value={Math.min(contingencyGen, nonSlackGens.length - 1)} onChange={e => setContingencyGen(Number(e.target.value))}>
                  {nonSlackGens.map((g, i) => <MenuItem key={g.busId} value={i}>{g.name} ({g.cap} MW)</MenuItem>)}
                </Select>
              </FormControl>
            </Box>
          )}

          {scenario === 'load-increase' && (
            <Box sx={{ mb: 2, maxWidth: 340 }}>
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.75 }}>
                Load Factor: {(loadFactor * 100).toFixed(0)}%
              </Typography>
              <Slider value={loadFactor} min={0.5} max={2.2} step={0.05}
                marks={[{ value:1.0, label:'100%' }, { value:2.0, label:'200%' }]}
                onChange={(_, v) => setLoadFactor(v as number)} sx={{ color:'primary.main' }} />
            </Box>
          )}

          <Box sx={{ display:'flex', gap:1.5, mt: 0.5 }}>
            <Button variant="contained" onClick={handleRun} sx={{ fontWeight:'bold', minWidth:130 }}>
              Run Analysis
            </Button>
            <Button variant="outlined" onClick={handleReset} sx={{ minWidth:100 }}>
              Reset Grid
            </Button>
          </Box>
        </Paper>

        {/* ── Results ────────────────────────────────────────────────────── */}
        {hasRun && results && (
          <Paper elevation={0} sx={{ p: 2, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
            <Typography variant="subtitle2" color="primary" sx={{ mb: 1.5, fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.5 }}>
              Results
            </Typography>

            <Typography variant="h6" sx={{ fontWeight:'bold', mb: 1.5, color: results.isStable ? 'success.main' : 'error.main' }}>
              {results.isStable ? '✓ STABLE' : '✗ OVERLOADED'}
            </Typography>

            <Box sx={{ display:'flex', gap:3, mb:2, flexWrap:'wrap' }}>
              <Box>
                <Typography variant="caption" color="text.secondary">Total Load</Typography>
                <Typography variant="body2" sx={{ fontWeight:'bold' }}>{results.totalLoad.toFixed(1)} MW</Typography>
              </Box>
              <Box>
                <Typography variant="caption" color="text.secondary">Total Generation</Typography>
                <Typography variant="body2" sx={{ fontWeight:'bold' }}>{results.totalGen.toFixed(1)} MW</Typography>
              </Box>
              <Box>
                <Typography variant="caption" color="text.secondary">Slack Bus (B{results.slackBusId})</Typography>
                <Typography variant="body2" sx={{ fontWeight:'bold', color: results.infeasible ? 'error.main' : 'inherit' }}>
                  {results.slackMW.toFixed(1)} MW{results.infeasible ? ' ⚠ at cap' : ''}
                </Typography>
              </Box>
            </Box>

            <Divider sx={{ my:1.5 }} />

            <Typography variant="caption" color="text.secondary" sx={{ fontWeight:600, textTransform:'uppercase', letterSpacing:0.5, display:'block', mb:1 }}>
              Generator Dispatch
            </Typography>
            <Box sx={{ display:'flex', gap:0.75, flexWrap:'wrap', mb:2 }}>
              {gens.map(g => {
                const mw  = results.genDispatch.get(g.busId) ?? 0;
                const pct = mw / g.cap;
                return (
                  <Chip key={g.busId} size="small" variant="outlined"
                    label={`${g.name}: ${mw.toFixed(0)} MW (${(pct*100).toFixed(0)}%)`}
                    color={pct > 0.95 ? 'warning' : 'default'} sx={{ fontSize:'0.7rem' }} />
                );
              })}
            </Box>

            <Divider sx={{ my:1.5 }} />

            <Typography variant="caption" color="text.secondary" sx={{ fontWeight:600, textTransform:'uppercase', letterSpacing:0.5, display:'block', mb:1 }}>
              Line Loading
            </Typography>
            <Box sx={{ display:'flex', gap:0.75, flexWrap:'wrap' }}>
              {lines.map(l => {
                const pct = (results.lineLoading.get(l.id) ?? 0) * 100;
                return (
                  <Chip key={l.id} size="small"
                    label={`${l.name}: ${pct.toFixed(0)}%`}
                    variant={pct > 100 ? 'filled' : 'outlined'}
                    color={pct > 100 ? 'error' : pct > 90 ? 'warning' : 'default'}
                    sx={{ fontSize:'0.65rem' }} />
                );
              })}
            </Box>

            {results.infeasible && (
              <Alert severity="error" sx={{ mt:2, borderRadius:2 }}>Generation infeasible — demand exceeds all available capacity.</Alert>
            )}
            {results.islandedBusIds.length > 0 && (
              <Alert severity="error" sx={{ mt:1.5, borderRadius:2 }}>
                Islanded buses (disconnected): {results.islandedBusIds.map(id => buses.find(b => b.id === id)?.name ?? `B${id}`).join(', ')}
              </Alert>
            )}
            {results.overloadedLineIds.length > 0 && !results.infeasible && (
              <Alert severity="warning" sx={{ mt:1.5, borderRadius:2 }}>
                Thermal overload: {results.overloadedLineIds.map(id => lines.find(l => l.id === id)?.name ?? id).join(', ')}
              </Alert>
            )}
          </Paper>
        )}
      </Box>

      {/* ── Add Bus Dialog ──────────────────────────────────────────────── */}
      <Dialog open={!!addBusAt} onClose={() => setAddBusAt(null)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontWeight:600 }}>Add Bus</DialogTitle>
        <DialogContent sx={{ display:'flex', flexDirection:'column', gap:2, pt:'12px !important' }}>
          <TextField label="Bus Name" size="small" value={newBusName} onChange={e => setNewBusName(e.target.value)} />
          <TextField label="Load (MW)" size="small" type="number" value={newBusLoad} onChange={e => setNewBusLoad(e.target.value)} />
          <FormControlLabel
            control={<Switch checked={newBusIsGen} onChange={e => setNewBusIsGen(e.target.checked)} color="primary" />}
            label="Has Generator"
          />
          {newBusIsGen && (
            <Box sx={{ display:'flex', gap:1.5 }}>
              <TextField label="Capacity (MW)" size="small" type="number" value={newBusCap} onChange={e => setNewBusCap(e.target.value)} sx={{ flex:1 }} />
              <TextField label="Cost ($/MWh)" size="small" type="number" value={newBusCost} onChange={e => setNewBusCost(e.target.value)} sx={{ flex:1 }} />
            </Box>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setAddBusAt(null)}>Cancel</Button>
          <Button variant="contained" onClick={confirmAddBus} sx={{ fontWeight:'bold' }}>Add</Button>
        </DialogActions>
      </Dialog>

      {/* ── Add Line Dialog ─────────────────────────────────────────────── */}
      <Dialog open={!!addLinePair} onClose={() => setAddLinePair(null)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontWeight:600 }}>
          Add Transmission Line
          {addLinePair && ` — ${buses.find(b => b.id === addLinePair.fromId)?.name} → ${buses.find(b => b.id === addLinePair.toId)?.name}`}
        </DialogTitle>
        <DialogContent sx={{ display:'flex', flexDirection:'column', gap:2, pt:'12px !important' }}>
          <TextField
            label="Reactance X (per-unit, 100 MVA base)"
            helperText="Lower X = stronger line. Typical: 0.05–0.55"
            size="small" type="number" value={newLineX}
            onChange={e => setNewLineX(e.target.value)}
          />
          <TextField
            label="Thermal Limit Pmax (MW)"
            helperText="Maximum power this line can carry"
            size="small" type="number" value={newLinePmax}
            onChange={e => setNewLinePmax(e.target.value)}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setAddLinePair(null)}>Cancel</Button>
          <Button variant="contained" onClick={confirmAddLine} sx={{ fontWeight:'bold' }}>Add Line</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default PowerGridWorkspace;

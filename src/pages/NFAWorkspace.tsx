import React, { useState, useMemo, useCallback, useEffect } from 'react';
import { Box, Paper, Button, TextField, Typography, CircularProgress, Alert, Switch, FormControlLabel, Divider } from '@mui/material';
import AutomatonCanvas from '../components/automaton/AutomatonCanvas';
import TopBanner from '../components/TopBanner';
import { AnimationControlsUI } from '../components/AnimationControlsUI';
import { useAnimationPlayer } from '../hooks/useAnimationPlayer';
import type { AutomatonData, ANode, SolveStep } from '../components/automaton/automatonTypes';

const DEFAULT_NFA: AutomatonData = {
  nodes: [
    { id: 'q0', name: 'q0', x: 380, y: 100, isAccept: false },
    { id: 'q1', name: 'q1', x: 490, y: 285, isAccept: false },
    { id: 'q2', name: 'q2', x: 270, y: 285, isAccept: true  },
  ],
  edges: [
    { id: 'e0', source: 'q0', target: 'q0', label: '0', curvature: 0 },
    { id: 'e1', source: 'q0', target: 'q1', label: '0', curvature: 0 },
    { id: 'e2', source: 'q1', target: 'q2', label: '1', curvature: 0 },
    { id: 'e3', source: 'q1', target: 'q0', label: 'ε', curvature: 0 },
  ],
  startId: 'q0',
};

// ── types ──────────────────────────────────────────────────────────────────────

type TraceEntry  = { action: string };
type ThreadTrace = { trace: TraceEntry[]; finalState: string };

// ── helpers ────────────────────────────────────────────────────────────────────

function automatonToInputs(data: AutomatonData, alphabetRaw: string, inputString: string) {
  const nm: Record<string, ANode> = Object.fromEntries(data.nodes.map(n => [n.id, n]));
  return {
    states:       data.nodes.map(n => n.name).join(', '),
    alphabet:     alphabetRaw,
    // expand multi-label edges: "0,1" on q0→q1 becomes two lines
    transitions:  data.edges.flatMap(e =>
      e.label.split(',').map((lbl: string) => lbl.trim()).filter(Boolean)
        .map(lbl => `${nm[e.source]?.name},${lbl}->${nm[e.target]?.name}`)
    ).join('\n'),
    startState:   data.startId ? nm[data.startId]?.name ?? '' : '',
    acceptStates: data.nodes.filter(n => n.isAccept).map(n => n.name).join(', '),
    inputString,
  };
}

function buildCSharpInstance(inputs: Record<string, any>): string {
  const nodes  = String(inputs.states    ?? '').split(',').map((s: string) => s.trim()).filter(Boolean);
  const alpha  = String(inputs.alphabet  ?? '').split(',').map((s: string) => s.trim()).filter(Boolean);
  const accept = String(inputs.acceptStates ?? '').split(',').map((s: string) => s.trim()).filter(Boolean);
  const start  = String(inputs.startState ?? '').trim();
  const input  = String(inputs.inputString ?? '').trim() || 'ε';
  const edges  = String(inputs.transitions ?? '').split(/\r?\n/).map((l: string) => l.trim()).filter(Boolean).map((l: string) => {
    const ai = l.indexOf('->'), ci = l.indexOf(',');
    return `(${l.substring(0, ci).trim()},${l.substring(ci + 1, ai).trim()},${l.substring(ai + 2).trim()})`;
  });
  return `(({${nodes.join(',')}},{${alpha.join(',')}},{${edges.join(',')}},${start},{${accept.join(',')}}),${input})`;
}

function simulateNFAFrames(inputs: Record<string, any>): SolveStep[] {
  type Edge = { source: string; target: string; label: string };
  const transMap: Record<string, Record<string, string[]>> = {};
  String(inputs.transitions ?? '').split(/\r?\n/).map((l: string) => l.trim()).filter(Boolean).forEach((l: string) => {
    const ai = l.indexOf('->'), ci = l.indexOf(',');
    const from = l.substring(0, ci).trim(), sym = l.substring(ci + 1, ai).trim(), to = l.substring(ai + 2).trim();
    if (!transMap[from]) transMap[from] = {};
    if (!transMap[from][sym]) transMap[from][sym] = [];
    transMap[from][sym].push(to);
  });

  const epsilonClose = (states: string[]): { closure: string[]; epsEdges: Edge[] } => {
    const cls = new Set(states); const stack = [...states]; const epsEdges: Edge[] = [];
    while (stack.length) {
      const s = stack.pop()!;
      for (const t of (transMap[s]?.['ε'] ?? [])) {
        epsEdges.push({ source: s, target: t, label: 'ε' });
        if (!cls.has(t)) { cls.add(t); stack.push(t); }
      }
    }
    return { closure: Array.from(cls), epsEdges };
  };

  const dedup = (arr: Edge[]) => { const seen = new Set<string>(); return arr.filter(e => { const k = `${e.source}|${e.target}|${e.label}`; if (seen.has(k)) return false; seen.add(k); return true; }); };

  const accept     = String(inputs.acceptStates ?? '').split(',').map((s: string) => s.trim()).filter(Boolean);
  const startState = String(inputs.startState ?? '').trim();
  const chars      = Array.from(String(inputs.inputString ?? ''));

  const { closure: init, epsEdges: initEps } = epsilonClose([startState]);
  let active = init;
  let cumEdges: Edge[] = [...initEps];
  const frames: SolveStep[] = [];

  const makeFrame = (action: string, act: string[], step: Edge[], cum: Edge[], isLast: boolean): SolveStep => {
    const isGarbage = act.length === 0;
    const effectiveAct = isGarbage ? ['garbage'] : act;
    const isActuallyTerminal = isLast || isGarbage;
    const accepted = isActuallyTerminal && !isGarbage && act.some(s => accept.includes(s));
    return {
      action,
      state: {
        activeNodes:            effectiveAct,
        activeEdges:            dedup(step),
        allActiveEdges:         dedup(cum),
        acceptStates:           accept,
        isTerminal:             isActuallyTerminal,
        isAccepted:             accepted,
        acceptedEndpointStates: isActuallyTerminal && !isGarbage ? act.filter(s => accept.includes(s))  : [],
        rejectedEndpointStates: isActuallyTerminal ? (isGarbage ? ['garbage'] : act.filter(s => !accept.includes(s))) : [],
      },
    };
  };

  frames.push(makeFrame(`Start: ε-closure({${startState}}) = {${init.join(', ')}}`, init, initEps, cumEdges, chars.length === 0));

  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    const symEdges: Edge[] = [];
    const nextRaw = new Set<string>();
    for (const s of active) {
      for (const t of (transMap[s]?.[ch] ?? [])) { symEdges.push({ source: s, target: t, label: ch }); nextRaw.add(t); }
    }
    const { closure: next, epsEdges: stepEps } = epsilonClose(Array.from(nextRaw));
    active = next;
    const stepEdges = [...symEdges, ...stepEps];
    cumEdges = [...cumEdges, ...stepEdges];
    const isLast = i === chars.length - 1;
    frames.push(makeFrame(`Read '${ch}': {${active.length ? active.join(', ') : '∅'}}`, active, stepEdges, cumEdges, isLast));
    if (!active.length) break;
  }
  return frames;
}

// DFS through all individual NFA execution paths
function computeNFAThreads(inputs: Record<string, any>): { accepted: ThreadTrace[]; rejected: ThreadTrace[] } {
  const transMap: Record<string, Record<string, string[]>> = {};
  String(inputs.transitions ?? '').split(/\r?\n/).map((l: string) => l.trim()).filter(Boolean).forEach((l: string) => {
    const ai = l.indexOf('->'), ci = l.indexOf(',');
    if (ai < 0 || ci < 0) return;
    const from = l.substring(0, ci).trim(), sym = l.substring(ci + 1, ai).trim(), to = l.substring(ai + 2).trim();
    if (!transMap[from]) transMap[from] = {};
    if (!transMap[from][sym]) transMap[from][sym] = [];
    transMap[from][sym].push(to);
  });

  const accept     = String(inputs.acceptStates ?? '').split(',').map((s: string) => s.trim()).filter(Boolean);
  const startState = String(inputs.startState ?? '').trim();
  const chars      = Array.from(String(inputs.inputString ?? ''));
  const results: ThreadTrace[] = [];

  function dfs(state: string, charIdx: number, trace: TraceEntry[], epsVisited: Set<string>) {
    const epsTargets = (transMap[state]?.['ε'] ?? []).filter(t => !epsVisited.has(`${t}@${charIdx}`));
    const symTargets = charIdx < chars.length ? (transMap[state]?.[chars[charIdx]] ?? []) : [];

    if (epsTargets.length === 0 && symTargets.length === 0) {
      if (charIdx < chars.length) {
        results.push({ trace: [...trace, { action: `Read '${chars[charIdx]}': no transition from ${state} → garbage` }], finalState: 'garbage' });
      } else {
        results.push({ trace, finalState: state });
      }
      return;
    }

    for (const tgt of epsTargets) {
      const nv = new Set(epsVisited);
      nv.add(`${tgt}@${charIdx}`);
      dfs(tgt, charIdx, [...trace, { action: `ε: ${state} → ${tgt}` }], nv);
    }

    if (charIdx < chars.length) {
      for (const tgt of symTargets) {
        dfs(tgt, charIdx + 1, [...trace, { action: `Read '${chars[charIdx]}': ${state} → ${tgt}` }], new Set<string>([`${tgt}@${charIdx + 1}`]));
      }
    }
  }

  dfs(startState, 0, [{ action: `Start: ${startState}` }], new Set<string>([`${startState}@0`]));

  const cap = (arr: ThreadTrace[]) => arr.slice(0, 20);
  return {
    accepted: cap(results.filter(r => r.finalState !== 'garbage' && accept.includes(r.finalState))),
    rejected: cap(results.filter(r => r.finalState === 'garbage'  || !accept.includes(r.finalState))),
  };
}

// ── PathColumn ─────────────────────────────────────────────────────────────────

interface PathColumnProps { paths: ThreadTrace[]; label: 'Accepted' | 'Rejected'; }

const PathColumn: React.FC<PathColumnProps> = ({ paths, label }) => {
  const [openIdx, setOpenIdx] = useState<number | null>(null);
  const color = label === 'Accepted' ? 'success.main' : 'error.main';
  return (
    <Box sx={{ flex: 1, minWidth: 0 }}>
      <Typography variant="caption" color={color} sx={{ fontWeight: 700, mb: 1, display: 'block', textTransform: 'uppercase', letterSpacing: 0.5 }}>
        {label} Paths
      </Typography>
      {paths.length === 0 ? (
        <Typography variant="caption" color="text.disabled">None</Typography>
      ) : (
        paths.map((path, i) => (
          <Box key={i} sx={{ mb: 0.75 }}>
            <Box
              onClick={() => setOpenIdx(openIdx === i ? null : i)}
              sx={{ display: 'flex', alignItems: 'center', gap: 0.75, cursor: 'pointer', border: '1px solid', borderColor: 'divider', borderRadius: 1, px: 1, py: 0.5, '&:hover': { bgcolor: 'action.hover' }, userSelect: 'none' }}
            >
              <Typography variant="caption" color={color} sx={{ fontSize: '0.6rem' }}>{openIdx === i ? '▼' : '▶'}</Typography>
              <Typography variant="caption" color={color} sx={{ fontWeight: 600 }}>Path {i + 1}</Typography>
            </Box>
            {openIdx === i && (
              <Box sx={{ pl: 1.5, pt: 0.5, borderLeft: '2px solid', borderColor: 'divider', ml: 0.5 }}>
                {path.trace.map((entry, j) => (
                  <Typography key={j} variant="caption" color="text.secondary" sx={{ display: 'block', lineHeight: 1.9 }}>
                    {entry.action}
                  </Typography>
                ))}
              </Box>
            )}
          </Box>
        ))
      )}
    </Box>
  );
};

// ── component ──────────────────────────────────────────────────────────────────

const NFAWorkspace: React.FC = () => {
  const [automaton,   setAutomaton]   = useState<AutomatonData>(DEFAULT_NFA);
  const [alphabet,    setAlphabet]    = useState('0, 1');
  const [inputString, setInputString] = useState('01');
  const [steps,       setSteps]       = useState<SolveStep[]>([]);
  const [isLoading,   setIsLoading]   = useState(false);
  const [error,       setError]       = useState<string | null>(null);
  const [animEnabled, setAnimEnabled] = useState(false);
  const [hasSolved,   setHasSolved]   = useState(false);
  const [nfaThreads,  setNfaThreads]  = useState<{ accepted: ThreadTrace[]; rejected: ThreadTrace[] }>({ accepted: [], rejected: [] });

  const animation    = useAnimationPlayer(steps.length);
  const currentStep  = steps[animation.currentStep] ?? null;
  const finalStep    = steps.length > 0 ? steps[steps.length - 1] : null;
  const alphabetList = useMemo(() => alphabet.split(',').map(s => s.trim()).filter(Boolean), [alphabet]);

  useEffect(() => {
    if (alphabetList.length === 0) return;
    const validSet = new Set([...alphabetList, 'ε']);
    setAutomaton(prev => ({
      ...prev,
      edges: prev.edges.map(e => {
        const valid = e.label.split(',').map(l => l.trim()).filter(l => l && validSet.has(l));
        return { ...e, label: valid.length > 0 ? valid.join(',') : alphabetList[0] };
      }),
    }));
  }, [alphabetList]);

  const handleSolve = useCallback(async () => {
    if (!automaton.startId) { setError('No start state defined.'); return; }
    setIsLoading(true); setError(null); setSteps([]); animation.reset();
    setAnimEnabled(false); setHasSolved(true);
    const inputs = automatonToInputs(automaton, alphabet, inputString);
    setNfaThreads(computeNFAThreads(inputs));

    let csReachable = false;
    try {
      const instance = buildCSharpInstance(inputs);
      const res = await fetch('/csharp-api/ProblemProvider/solve?solver=NFASolver', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(instance),
      });
      csReachable = true;
      if (!res.ok) throw new Error(`C# backend (${res.status}): ${await res.text().catch(() => '')}`);
      const data: string = await res.json();
      if (data.startsWith('No Solution: Input contains')) throw new Error(data);
      const frames = simulateNFAFrames(inputs);
      setSteps(frames);
      animation.jump(frames.length - 1);
      setIsLoading(false);
      return;
    } catch (e: any) {
      if (csReachable) { setError(e.message); setIsLoading(false); return; }
    }

    try {
      const res = await fetch('http://localhost:8000/api/solve', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ problem_id: 'nfa', inputs }),
      });
      if (!res.ok) throw new Error(await res.text().catch(() => `HTTP ${res.status}`));
      const data = await res.json();
      const frames: SolveStep[] = Array.isArray(data) ? data : Array.isArray(data?.steps) ? data.steps : [];
      setSteps(frames);
      animation.jump(Math.max(0, frames.length - 1));
    } catch (e: any) {
      setError(e.message ?? 'Solver failed');
    } finally {
      setIsLoading(false);
    }
  }, [automaton, alphabet, inputString, animation]);

  const overlay = steps.length > 0
    ? (animEnabled ? currentStep?.state ?? null : finalStep?.state ?? null)
    : null;

  return (
    <Box sx={{ bgcolor: 'background.default', minHeight: '100vh', pb: 4 }}>
      <TopBanner title="Nondeterministic Finite Automaton" />

      <Box sx={{ maxWidth: 940, mx: 'auto', px: 2, pt: 2 }}>

        {/* ── Visualization ── */}
        <Paper elevation={0} sx={{ p: 2, mb: 2, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
          <Typography variant="subtitle2" color="primary" sx={{ mb: 1.5, fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.5 }}>
            Visualization
          </Typography>
          <Box sx={{ display: 'flex', gap: 2, mb: 1.5, flexWrap: 'wrap' }}>
            <Box>
              <Typography variant="caption" color="text.secondary">Input String</Typography>
              <TextField size="small" value={inputString} onChange={e => setInputString(e.target.value)}
                sx={{ display: 'block', mt: 0.5, width: 160 }} />
            </Box>
            <Box>
              <Typography variant="caption" color="text.secondary">Alphabet (comma-separated)</Typography>
              <TextField size="small" value={alphabet} onChange={e => setAlphabet(e.target.value)}
                sx={{ display: 'block', mt: 0.5, width: 200 }} />
            </Box>
          </Box>

          {hasSolved ? (
            <AutomatonCanvas data={automaton} onChange={setAutomaton} alphabet={alphabetList} allowEpsilon stepOverlay={overlay} canvasHeight={460} />
          ) : (
            <Box sx={{ height: 460, display: 'flex', alignItems: 'center', justifyContent: 'center', border: '1px solid', borderColor: 'divider', borderRadius: 2, bgcolor: 'background.default' }}>
              <Typography color="text.secondary">Press Solve to load the automaton</Typography>
            </Box>
          )}

          {currentStep && animEnabled && (
            <Box sx={{ mt: 1.5, px: 1.5, py: 1, bgcolor: 'action.hover', borderRadius: 1.5, border: '1px solid', borderColor: 'divider' }}>
              <Typography variant="body2" color="text.secondary">{currentStep.action}</Typography>
            </Box>
          )}
        </Paper>

        {/* ── Controls ── */}
        <Paper elevation={0} sx={{ p: 2, mb: 2, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
          <Typography variant="subtitle2" color="primary" sx={{ mb: 1.5, fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.5 }}>
            Controls
          </Typography>
          <Box sx={{ display: 'flex', gap: 2, alignItems: 'center', flexWrap: 'wrap' }}>
            <Button variant="contained" onClick={handleSolve} disabled={isLoading} sx={{ fontWeight: 'bold', minWidth: 100 }}>
              {isLoading ? <CircularProgress size={20} color="inherit" /> : 'Solve'}
            </Button>
            <FormControlLabel
              control={<Switch checked={animEnabled} onChange={e => setAnimEnabled(e.target.checked)} color="primary" />}
              label={<Typography variant="body2">Animations</Typography>}
            />
          </Box>
          {animEnabled && steps.length > 0 && (
            <>
              <Divider sx={{ my: 1.5 }} />
              <AnimationControlsUI animation={animation} compact />
            </>
          )}
        </Paper>

        {/* ── Output ── */}
        {error && <Alert severity="error" sx={{ mb: 2, borderRadius: 2 }}>{error}</Alert>}
        {finalStep && (
          <Paper elevation={0} sx={{ p: 2, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
            <Typography variant="subtitle2" color="primary" sx={{ mb: 1.5, fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.5 }}>
              Result
            </Typography>
            <Typography variant="h6" sx={{ fontWeight: 'bold', color: finalStep.state.isAccepted ? 'success.main' : 'error.main' }}>
              {finalStep.state.isAccepted ? '✓ ACCEPTED' : '✗ REJECTED'}
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, mb: 1.5 }}>
              Input: "{inputString}"
            </Typography>
            <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.5, display: 'block', mb: 1 }}>
              Trace
            </Typography>
            <Box sx={{ display: 'flex', gap: 2 }}>
              <PathColumn paths={nfaThreads.accepted} label="Accepted" />
              <Divider orientation="vertical" flexItem />
              <PathColumn paths={nfaThreads.rejected} label="Rejected" />
            </Box>
          </Paper>
        )}
      </Box>
    </Box>
  );
};

export default NFAWorkspace;

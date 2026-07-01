import React, { useState, useCallback } from 'react';
import { Box, Paper, Button, TextField, Typography, CircularProgress, Alert, Switch, FormControlLabel, Divider } from '@mui/material';
import { GraphCanvas } from '../components/canvas/GraphCanvas';
import TopBanner from '../components/TopBanner';
import { AnimationControlsUI } from '../components/AnimationControlsUI';
import { useAnimationPlayer } from '../hooks/useAnimationPlayer';

interface SolveStep {
  action: string;
  state: Record<string, any>;
  metrics?: Record<string, any>;
}

type TraceEntry  = { action: string };
type ThreadTrace = { trace: TraceEntry[]; finalState: string };

// ── ε-closure expansion ────────────────────────────────────────────────────────
// Post-processes backend step frames so that every frame's activeNodes/activeEdges
// include all states reachable via ε from the reported active states.

function expandEpsilonClosure(frames: SolveStep[]): SolveStep[] {
  if (frames.length === 0) return frames;
  const graphEdges: { source: string; target: string; label: string }[] =
    (frames[0]?.state?.edges as any[] ?? []).map((e: any) => ({
      source: String(e.source ?? ''),
      target: String(e.target ?? ''),
      label:  String(e.label  ?? ''),
    }));
  const epsEdges = graphEdges.filter(e => e.label === 'ε');
  if (epsEdges.length === 0) return frames;

  function epsClosure(states: string[]): { closure: string[]; edges: { source: string; target: string; label: string }[] } {
    const visited = new Set(states);
    const queue = [...states];
    const addedEdges: { source: string; target: string; label: string }[] = [];
    while (queue.length > 0) {
      const s = queue.shift()!;
      for (const e of epsEdges) {
        if (e.source === s && !visited.has(e.target)) {
          visited.add(e.target);
          addedEdges.push(e);
          queue.push(e.target);
        }
      }
    }
    return { closure: Array.from(visited), edges: addedEdges };
  }

  const dedup = (arr: any[]) => {
    const seen = new Set<string>();
    return arr.filter(e => {
      const k = `${e.source}|${e.target}|${e.label}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  };

  return frames.map(frame => {
    const state = frame.state as any;
    const activeNodes: string[]  = state.activeNodes  ?? [];
    const activeEdges: any[]     = state.activeEdges  ?? [];
    const allActiveEdges: any[]  = state.allActiveEdges ?? [];
    const { closure, edges: epsExpanded } = epsClosure(activeNodes);
    return {
      ...frame,
      state: {
        ...state,
        activeNodes:   closure,
        activeEdges:   dedup([...activeEdges,    ...epsExpanded]),
        allActiveEdges: dedup([...allActiveEdges, ...epsExpanded]),
      },
    };
  });
}

// ── individual path computation (NFA-DFS on Thompson NFA) ──────────────────────

function computeREThreads(firstState: any, inputString: string): { accepted: ThreadTrace[]; rejected: ThreadTrace[] } {
  if (!firstState) return { accepted: [], rejected: [] };
  const graphEdges: { source: string; target: string; label: string }[] =
    (firstState.edges as any[] ?? []).map((e: any) => ({
      source: String(e.source ?? ''),
      target: String(e.target ?? ''),
      label:  String(e.label  ?? ''),
    }));
  const startState   = String(firstState.startState ?? firstState.nodes?.[0] ?? '');
  const acceptStates: string[] = firstState.acceptStates ?? [];

  const transMap: Record<string, Record<string, string[]>> = {};
  for (const e of graphEdges) {
    if (!transMap[e.source]) transMap[e.source] = {};
    if (!transMap[e.source][e.label]) transMap[e.source][e.label] = [];
    transMap[e.source][e.label].push(e.target);
  }

  const chars = Array.from(inputString);
  const results: ThreadTrace[] = [];

  function dfs(state: string, charIdx: number, trace: TraceEntry[], epsVisited: Set<string>) {
    if (results.length >= 20) return;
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

  if (!startState) return { accepted: [], rejected: [] };
  dfs(startState, 0, [{ action: `Start: ${startState}` }], new Set<string>([`${startState}@0`]));

  return {
    accepted: results.filter(r => r.finalState !== 'garbage' && acceptStates.includes(r.finalState)).slice(0, 20),
    rejected: results.filter(r => r.finalState === 'garbage'  || !acceptStates.includes(r.finalState)).slice(0, 20),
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

const REWorkspace: React.FC = () => {
  const [pattern,     setPattern]     = useState('a(b|c)*');
  const [inputString, setInputString] = useState('ab');
  const [steps,       setSteps]       = useState<SolveStep[]>([]);
  const [isLoading,   setIsLoading]   = useState(false);
  const [error,       setError]       = useState<string | null>(null);
  const [animEnabled, setAnimEnabled] = useState(false);
  const [solveKey,    setSolveKey]    = useState(0);
  const [reThreads,   setReThreads]   = useState<{ accepted: ThreadTrace[]; rejected: ThreadTrace[] }>({ accepted: [], rejected: [] });

  const animation   = useAnimationPlayer(steps.length);
  const currentStep = steps[animation.currentStep] ?? null;
  const finalStep   = steps.length > 0 ? steps[steps.length - 1] : null;

  const handleSolve = useCallback(async () => {
    if (!pattern.trim()) { setError('Pattern is required.'); return; }
    setIsLoading(true); setError(null); setSteps([]); animation.reset();
    setAnimEnabled(false); setSolveKey(k => k + 1);
    try {
      const res = await fetch('http://localhost:8000/api/solve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ problem_id: 'regex', inputs: { pattern: pattern.trim(), inputString: inputString.trim() } }),
      });
      if (!res.ok) {
        const msg = await res.text().catch(() => `HTTP ${res.status}`);
        throw new Error(msg);
      }
      const data = await res.json();
      const rawFrames: SolveStep[] = Array.isArray(data) ? data : Array.isArray(data?.steps) ? data.steps : [];
      const frames = expandEpsilonClosure(rawFrames);
      const threads = computeREThreads(rawFrames[0]?.state, inputString.trim());
      setReThreads(threads);
      setSteps(frames);
      animation.jump(Math.max(0, frames.length - 1));
    } catch (e: any) {
      setError(e.message ?? 'Solver failed');
    } finally {
      setIsLoading(false);
    }
  }, [pattern, inputString, animation]);

  const activeFrame = steps.length > 0 ? (animEnabled ? currentStep : finalStep) : null;

  return (
    <Box sx={{ bgcolor: 'background.default', minHeight: '100vh', pb: 4 }}>
      <TopBanner title="Regular Expressions" />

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
              <Typography variant="caption" color="text.secondary">Pattern</Typography>
              <TextField size="small" value={pattern} onChange={e => setPattern(e.target.value)}
                sx={{ display: 'block', mt: 0.5, width: 220 }}
                helperText='e.g. a(b|c)*' />
            </Box>
          </Box>

          <Box sx={{ width: '100%', height: 460, bgcolor: 'background.default', border: '1px solid', borderColor: 'divider', borderRadius: 2, overflow: 'hidden' }}>
            {steps.length === 0 ? (
              <Box sx={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Typography color="text.secondary">
                  {isLoading ? 'Building Thompson NFA…' : 'Enter a pattern and press Solve to visualize the NFA'}
                </Typography>
              </Box>
            ) : (
              <GraphCanvas
                key={solveKey}
                stepFrame={activeFrame as any}
                problemId="regex"
                height={460}
              />
            )}
          </Box>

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
              <PathColumn paths={reThreads.accepted} label="Accepted" />
              <Divider orientation="vertical" flexItem />
              <PathColumn paths={reThreads.rejected} label="Rejected" />
            </Box>
          </Paper>
        )}
      </Box>
    </Box>
  );
};

export default REWorkspace;

import React, { useState, useMemo, useCallback, useEffect } from 'react';
import { Box, Paper, Button, TextField, Typography, CircularProgress, Alert, Switch, FormControlLabel, Divider } from '@mui/material';
import AutomatonCanvas from '../components/automaton/AutomatonCanvas';
import TopBanner from '../components/TopBanner';
import { AnimationControlsUI } from '../components/AnimationControlsUI';
import { useAnimationPlayer } from '../hooks/useAnimationPlayer';
import type { AutomatonData, ANode, SolveStep } from '../components/automaton/automatonTypes';

const DEFAULT_DFA: AutomatonData = {
  nodes: [
    { id: 'q0', name: 'q0', x: 380, y: 100, isAccept: false },
    { id: 'q1', name: 'q1', x: 490, y: 285, isAccept: false },
    { id: 'q2', name: 'q2', x: 270, y: 285, isAccept: true  },
  ],
  edges: [
    { id: 'e0', source: 'q0', target: 'q1', label: '0', curvature: 0 },
    { id: 'e1', source: 'q1', target: 'q2', label: '1', curvature: 0 },
    { id: 'e2', source: 'q2', target: 'q0', label: '0', curvature: 0 },
  ],
  startId: 'q0',
};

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
    const ai = l.indexOf('->');
    const ci = l.indexOf(',');
    return `(${l.substring(0, ci).trim()},${l.substring(ci + 1, ai).trim()},${l.substring(ai + 2).trim()})`;
  });
  return `(({${nodes.join(',')}},{${alpha.join(',')}},{${edges.join(',')}},${start},{${accept.join(',')}}),${input})`;
}

function simulateDFAPath(inputs: Record<string, any>): string[] {
  const trans: Record<string, string> = {};
  String(inputs.transitions ?? '').split(/\r?\n/).map((l: string) => l.trim()).filter(Boolean).forEach((l: string) => {
    const ai = l.indexOf('->'), ci = l.indexOf(',');
    trans[`${l.substring(0, ci).trim()},${l.substring(ci + 1, ai).trim()}`] = l.substring(ai + 2).trim();
  });
  const path = [String(inputs.startState ?? '').trim()];
  let cur = path[0];
  for (const ch of String(inputs.inputString ?? '')) {
    const next = trans[`${cur},${ch}`];
    if (!next) { path.push('garbage'); break; }
    cur = next;
    path.push(cur);
  }
  return path;
}

function buildDFAFrames(path: string[], inputs: Record<string, any>): SolveStep[] {
  const accept = String(inputs.acceptStates ?? '').split(',').map((s: string) => s.trim()).filter(Boolean);
  const chars  = Array.from(String(inputs.inputString ?? ''));
  const finalState = path[path.length - 1];
  const accepted   = finalState !== 'garbage' && accept.includes(finalState);
  return path.map((_, i) => {
    const cur      = path[i];
    const historic = path.slice(0, i).map((src, j) => ({ source: src, target: path[j + 1], label: chars[j] ?? '' }));
    const terminal = i === path.length - 1;
    return {
      action: i === 0 ? `Start at ${path[0]}` : `Read '${chars[i - 1]}' → ${cur}`,
      state: {
        activeNodes:            [cur],
        activeEdges:            i > 0 ? [{ source: path[i - 1], target: cur, label: chars[i - 1] ?? '' }] : [],
        allActiveEdges:         historic,
        acceptStates:           accept,
        isTerminal:             terminal,
        isAccepted:             terminal ? accepted : false,
        acceptedEndpointStates: terminal && accepted  ? [finalState] : [],
        rejectedEndpointStates: terminal && !accepted ? [finalState] : [],
      },
    };
  });
}

// ── component ──────────────────────────────────────────────────────────────────

const DFAWorkspace: React.FC = () => {
  const [automaton,   setAutomaton]   = useState<AutomatonData>(DEFAULT_DFA);
  const [alphabet,    setAlphabet]    = useState('0, 1');
  const [inputString, setInputString] = useState('01');
  const [steps,       setSteps]       = useState<SolveStep[]>([]);
  const [isLoading,   setIsLoading]   = useState(false);
  const [error,       setError]       = useState<string | null>(null);
  const [animEnabled, setAnimEnabled] = useState(false);
  const [hasSolved,   setHasSolved]   = useState(false);

  const animation    = useAnimationPlayer(steps.length);
  const currentStep  = steps[animation.currentStep] ?? null;
  const finalStep    = steps.length > 0 ? steps[steps.length - 1] : null;
  const alphabetList = useMemo(() => alphabet.split(',').map(s => s.trim()).filter(Boolean), [alphabet]);

  useEffect(() => {
    if (alphabetList.length === 0) return;
    setAutomaton(prev => ({
      ...prev,
      edges: prev.edges.map(e => {
        // Filter each sub-label; keep those in the alphabet, reset edge to first value if none remain
        const valid = e.label.split(',').map(l => l.trim()).filter(l => l && alphabetList.includes(l));
        return { ...e, label: valid.length > 0 ? valid.join(',') : alphabetList[0] };
      }),
    }));
  }, [alphabetList]);

  const handleSolve = useCallback(async () => {
    if (!automaton.startId) { setError('No start state defined.'); return; }
    setIsLoading(true); setError(null); setSteps([]); animation.reset();
    setAnimEnabled(false); setHasSolved(true);
    const inputs = automatonToInputs(automaton, alphabet, inputString);

    let csReachable = false;
    try {
      const instance = buildCSharpInstance(inputs);
      const res = await fetch('/csharp-api/ProblemProvider/solve?solver=DFASolver', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(instance),
      });
      csReachable = true;
      if (!res.ok) throw new Error(`C# backend (${res.status}): ${await res.text().catch(() => '')}`);
      const data: string = await res.json();
      let path: string[];
      if (data.startsWith('The sequence of states to accept is:')) {
        path = data.replace('The sequence of states to accept is:', '').trim().split(',').map(s => s.trim());
      } else {
        path = simulateDFAPath(inputs);
      }
      const frames = buildDFAFrames(path, inputs);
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
        body: JSON.stringify({ problem_id: 'dfa', inputs }),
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
      <TopBanner title="Deterministic Finite Automaton" />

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
            <AutomatonCanvas
              data={automaton}
              onChange={setAutomaton}
              alphabet={alphabetList}
              allowEpsilon={false}
              dfa
              stepOverlay={overlay}
              canvasHeight={460}
            />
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
            <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.5, display: 'block', mb: 0.5 }}>
              Trace
            </Typography>
            {steps.map((step, i) => (
              <Typography key={i} variant="caption" color="text.secondary" sx={{ display: 'block', lineHeight: 1.9 }}>
                {step.action}
              </Typography>
            ))}
          </Paper>
        )}
      </Box>
    </Box>
  );
};

export default DFAWorkspace;

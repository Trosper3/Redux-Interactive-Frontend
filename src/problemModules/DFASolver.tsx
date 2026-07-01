﻿﻿﻿import React, { useEffect, useMemo, useState } from 'react';
import { Box, Checkbox, FormControlLabel, Paper, Typography, Button, CircularProgress } from '@mui/material';
import { AnimationControlsUI } from '../components/AnimationControlsUI';
import { ProblemInputCard } from '../components/ProblemInputCard';
import { ProblemMetadataHeader } from '../components/ProblemMetadataHeader';
import { ProblemWorkspaceLayout } from '../components/ProblemWorkspaceLayout';
import { useAnimationPlayer } from '../hooks/useAnimationPlayer';
import { getProblemSpec } from '../problemData/problemSpecs';
import { DFAGraph, isBlankOrEpsilonInput, normalizeInputSymbols } from './dfaNfaShared';

type DFAAnimationFrame = {
  activePath: { source: string; target: string; symbol?: string; type?: 'accept' | 'garbage' }[];
  reachedNodes: string[];
  terminalNodes: { id: string; type: 'accept' | 'reject' | 'garbage_end' }[];
  stepLabel: string;
};

type DFASimulationResult = {
  error: string | null;
  errorField: 'transitions' | 'inputString' | null;
  activePath: { source: string; target: string; symbol?: string; type?: 'accept' | 'garbage' }[];
  isAccepted: boolean;
  isRejected: boolean;
  traceOutput: {
    inputString: string;
    traceTimeline: string;
    acceptPaths: string[];
    rejectPaths: string[];
  } | null;
  visualStates: string;
  reachedNodes: string[];
  terminalNodes: { id: string; type: 'accept' | 'reject' | 'garbage_end' }[];
  terminalNodesForGraph: { id: string; type: 'accept' | 'reject' | 'garbage_end' }[];
  animationFrames: DFAAnimationFrame[];
};

const parseCommaSeparatedValues = (value: string) => value.split(',').map(item => item.trim()).filter(Boolean);

const buildCSharpInstance = (
  statesStr: string,
  alphabetStr: string,
  transitionsStr: string,
  startStateStr: string,
  acceptStatesStr: string,
  inputStr: string
): string => {
  const nodesList = statesStr.split(',').map(s => s.trim()).filter(Boolean);
  const alphaList = alphabetStr.split(',').map(s => s.trim()).filter(Boolean);
  const acceptList = acceptStatesStr.split(',').map(s => s.trim()).filter(Boolean);
  const start = startStateStr.trim();
  const input = inputStr.trim() || 'ε';
  const edgeList = transitionsStr.split(/\r?\n/)
    .map(line => line.trim())
    .filter(Boolean)
    .map(line => {
      const arrowIdx = line.indexOf('->');
      const left = line.substring(0, arrowIdx);
      const to = line.substring(arrowIdx + 2).trim();
      const commaIdx = left.indexOf(',');
      const from = left.substring(0, commaIdx).trim();
      const symbol = left.substring(commaIdx + 1).trim();
      return `(${from},${symbol},${to})`;
    });
  return `(({${nodesList.join(',')}},{${alphaList.join(',')}},{${edgeList.join(',')}},${start},{${acceptList.join(',')}}),${input})`;
};

const simulateDFAPath = (
  transitionsStr: string,
  startStateStr: string,
  inputStr: string
): string[] => {
  const transMap: Record<string, string> = {};
  transitionsStr.split(/\r?\n/).map(l => l.trim()).filter(Boolean).forEach(line => {
    const arrowIdx = line.indexOf('->');
    const left = line.substring(0, arrowIdx);
    const to = line.substring(arrowIdx + 2).trim();
    const commaIdx = left.indexOf(',');
    const from = left.substring(0, commaIdx).trim();
    const symbol = left.substring(commaIdx + 1).trim();
    transMap[`${from},${symbol}`] = to;
  });
  const path = [startStateStr.trim()];
  let current = startStateStr.trim();
  for (const char of inputStr) {
    const next = transMap[`${current},${char}`];
    if (next === undefined) {
      path.push('garbage');
      break;
    }
    current = next;
    path.push(current);
  }
  return path;
};

const DFASolver = () => {
  const dfaSpec = getProblemSpec('dfa');
  const [states, setStates] = useState('q0, q1, q2');
  const [alphabet, setAlphabet] = useState('0, 1');
  const [transitions, setTransitions] = useState('q0,0->q1\nq1,1->q2\nq2,0->q0');
  const [startState, setStartState] = useState('q0');
  const [acceptStates, setAcceptStates] = useState('q2');
  const [inputString, setInputString] = useState('01');
  const [enableAnimation, setEnableAnimation] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [simulationResult, setSimulationResult] = useState<DFASimulationResult | null>(null);

  useEffect(() => {
    setSimulationResult(null);
  }, [states, alphabet, transitions, startState, acceptStates, inputString]);

  const handleSolve = async () => {
    setIsLoading(true);
    setSimulationResult(null);

    const alphabetSet = alphabet.split(',').map(s => s.trim()).filter(Boolean);
    const acceptStatesSet = acceptStates.split(',').map(s => s.trim()).filter(Boolean);
    const inputSymbols = normalizeInputSymbols(inputString);

    try {
      let data: any = null;

      // 1. Try C# backend on port 27000
      let csReachable = false;
      try {
        const instance = buildCSharpInstance(states, alphabet, transitions, startState, acceptStates, inputString);
        const csRes = await fetch('/csharp-api/ProblemProvider/solve?solver=DFASolver', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(instance),
        });
        csReachable = true;

        if (csRes.ok) {
          const csData: string = await csRes.json();
          if (csData.startsWith('The sequence of states to accept is:')) {
            const pathStr = csData.replace('The sequence of states to accept is:', '').trim();
            data = pathStr.split(',').map((s: string) => s.trim());
          } else {
            // Rejected or error: simulate path locally for visualization
            data = simulateDFAPath(transitions, startState, inputString);
          }
        } else {
          // Server reachable but returned an error — surface it, don't silently fall back
          const errText = await csRes.text().catch(() => `HTTP ${csRes.status}`);
          throw new Error(`C# backend (${csRes.status}): ${errText}`);
        }
      } catch (csErr: any) {
        if (csReachable) throw csErr; // Server error — surface it
        // Otherwise: network error (port 27000 not running) — fall through to port 8000
      }

      // 2. Fall back to Python backend on port 8000
      if (data === null) {
        const response = await fetch('http://localhost:8000/api/solve', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            problem_id: 'dfa',
            inputs: {
              states,
              alphabet,
              transitions,
              startState,
              acceptStates,
              inputString,
            }
          }),
        });

        if (!response.ok) {
          const errorData = await response.json().catch(() => ({}));
          throw new Error(errorData.detail || 'Solver failed');
        }

        data = await response.json();
      }

      // 3. Detect C# Backend (Returns a flat array of strings)
      if (Array.isArray(data) && typeof data[0] === 'string') {
        console.log("C# Backend detected! Running local adapter...");
        
        const visitedStates = data as string[];
        const finalState = visitedStates[visitedStates.length - 1];
        const isAccepted = finalState !== 'garbage' && acceptStatesSet.includes(finalState);

        const frames = visitedStates.map((_, i) => {
          const frameHistory = visitedStates.slice(0, i + 1);
          const activeFramePath = frameHistory.slice(0, -1).map((source, index) => ({
            source,
            target: frameHistory[index + 1],
            symbol: inputSymbols[index],
            type: isAccepted ? 'accept' as const : 'garbage' as const,
          }));

          return {
            activePath: activeFramePath,
            reachedNodes: Array.from(new Set(frameHistory)),
            terminalNodes: i === visitedStates.length - 1 
              ? [{ id: finalState, type: finalState === 'garbage' ? 'garbage_end' as const : (isAccepted ? 'accept' as const : 'reject' as const) }] 
              : [],
            stepLabel: i === 0 ? `Start at ${visitedStates[0]}` : `Consumed '${inputSymbols[i - 1]}'`,
          };
        });

        const activePath = frames.length > 0 ? frames[frames.length - 1].activePath : [];
        const reachedNodes = Array.from(new Set(visitedStates));
        const terminalNodesForGraph = [{ id: finalState, type: finalState === 'garbage' ? 'garbage_end' as const : (isAccepted ? 'accept' as const : 'reject' as const) }];
        
        const stepTraces: string[] = [];
        for (let i = 1; i < visitedStates.length; i++) {
          const sym = inputSymbols[i - 1];
          if (i === 1) {
            stepTraces.push(`${visitedStates[0]}, ${sym}->${visitedStates[1]}`);
          } else {
            stepTraces.push(`${sym}->${visitedStates[i]}`);
          }
        }
        
        const linearPathStr = visitedStates.join(' -> ');

        setSimulationResult({
          error: null,
          errorField: null,
          activePath,
          isAccepted,
          isRejected: !isAccepted,
          traceOutput: {
            inputString: inputString || 'ε',
            traceTimeline: stepTraces.join('  '),
            acceptPaths: isAccepted ? [linearPathStr] : [],
            rejectPaths: !isAccepted ? [linearPathStr] : [],
          },
          visualStates: visitedStates.includes('garbage') ? `${states}, garbage` : states,
          reachedNodes,
          terminalNodes: terminalNodesForGraph,
          terminalNodesForGraph,
          animationFrames: frames,
        });

      } 
      // 2. Detect Python Backend (Returns rich objects)
      else if (Array.isArray(data) && typeof data[0] === 'object') {
        console.log("Python Backend detected! Using native frames...");
        
        const frames = data as any[];
        const finalFrame = frames[frames.length - 1];
        const isAccepted = finalFrame.state.isAccepted;
        const activePathHistory = finalFrame.state.allActiveEdges.map((e: any) => ({
          source: e.source,
          target: e.target,
          symbol: e.label,
          type: isAccepted ? 'accept' as const : 'garbage' as const,
        }));

        const visitedStates = finalFrame.state.path as string[];
        const terminalNodesForGraph = [
          ...(finalFrame.state.acceptedEndpointStates || []).map((id: string) => ({ id, type: 'accept' as const })),
          ...(finalFrame.state.rejectedEndpointStates || []).map((id: string) => ({ id, type: id === 'garbage' ? 'garbage_end' as const : 'reject' as const }))
        ];

        setSimulationResult({
          error: null,
          errorField: null,
          activePath: activePathHistory,
          isAccepted,
          isRejected: !isAccepted,
          traceOutput: {
            inputString: inputString || 'ε',
            traceTimeline: finalFrame.metrics.traceTimeline,
            acceptPaths: isAccepted ? [visitedStates.join(' -> ')] : [],
            rejectPaths: !isAccepted ? [visitedStates.join(' -> ')] : [],
          },
          visualStates: visitedStates.includes('garbage') ? `${states}, garbage` : states,
          reachedNodes: Array.from(new Set(visitedStates)),
          terminalNodes: terminalNodesForGraph,
          terminalNodesForGraph,
          animationFrames: frames.map((f, i) => ({
            activePath: f.state.allActiveEdges.map((e: any) => ({
              source: e.source,
              target: e.target,
              symbol: e.label,
              type: isAccepted ? 'accept' as const : 'garbage' as const,
            })),
            reachedNodes: Array.from(new Set(visitedStates.slice(0, i + 1))),
            terminalNodes: f.state.isTerminal ? terminalNodesForGraph : [],
            stepLabel: f.action,
          })),
        });
      }
    } catch (err: any) {
      setSimulationResult({
        error: err.message,
        errorField: null,
        activePath: [],
        isAccepted: false,
        isRejected: false,
        traceOutput: null,
        visualStates: states,
        reachedNodes: [],
        terminalNodes: [],
        terminalNodesForGraph: [],
        animationFrames: [],
          });
        } finally {
          setIsLoading(false);
        }
      };

  const error = simulationResult?.error ?? null;
  const errorField = simulationResult?.errorField ?? null;
  const activePath = simulationResult?.activePath ?? [];
  const isAccepted = simulationResult?.isAccepted ?? false;
  const isRejected = simulationResult?.isRejected ?? false;
  const traceOutput = simulationResult?.traceOutput ?? null;
  const visualStates = simulationResult?.visualStates ?? states;
  const reachedNodes = simulationResult?.reachedNodes ?? [];
  const terminalNodes = simulationResult?.terminalNodes ?? [];
  const terminalNodesForGraph = simulationResult?.terminalNodesForGraph ?? [];
  const animationFrames = simulationResult?.animationFrames ?? [];

  const animation = useAnimationPlayer(animationFrames.length);

  useEffect(() => {
    animation.reset();
  }, [animationFrames.length, animation.reset]);

  const currentAnimationFrame = animationFrames[Math.min(animation.currentStep, Math.max(0, animationFrames.length - 1))] ?? null;
  const animatedActivePath = currentAnimationFrame?.activePath ?? activePath;
  const animatedReachedNodes = currentAnimationFrame?.reachedNodes ?? reachedNodes;
  const animatedTerminalNodes = currentAnimationFrame?.terminalNodes ?? terminalNodesForGraph;
  const animatedStepLabel = currentAnimationFrame?.stepLabel ?? 'Start';

  const displayedActivePath = enableAnimation ? animatedActivePath : activePath;
  const displayedReachedNodes = enableAnimation ? animatedReachedNodes : reachedNodes;
  const displayedTerminalNodes = enableAnimation ? animatedTerminalNodes : terminalNodesForGraph;

  const leftPanel = (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      <ProblemMetadataHeader
        spec={dfaSpec}
        fallbackTitle="Deterministic Finite Automaton"
        fallbackDescription="Simulate a DFA and trace acceptance or rejection of input strings."
        showLearningGoals
        showExamples
        showComplexity
      />

      {dfaSpec?.inputs?.[0] && (
        <ProblemInputCard
          inputSpec={dfaSpec.inputs[0]}
          fallbackLabel="States"
          value={states}
          onChange={setStates}
        />
      )}

      {dfaSpec?.inputs?.[1] && (
        <ProblemInputCard
          inputSpec={dfaSpec.inputs[1]}
          fallbackLabel="Alphabet"
          value={alphabet}
          onChange={setAlphabet}
        />
      )}

      {dfaSpec?.inputs?.[2] && (
        <ProblemInputCard
          inputSpec={dfaSpec.inputs[2]}
          fallbackLabel="Transitions"
          value={transitions}
          onChange={setTransitions}
          multiline
          rows={4}
          supportingText={errorField === 'transitions' ? error ?? undefined : undefined}
        />
      )}

      {dfaSpec?.inputs?.[3] && (
        <ProblemInputCard
          inputSpec={dfaSpec.inputs[3]}
          fallbackLabel="Start State"
          value={startState}
          onChange={setStartState}
        />
      )}

      {dfaSpec?.inputs?.[4] && (
        <ProblemInputCard
          inputSpec={dfaSpec.inputs[4]}
          fallbackLabel="Accept States"
          value={acceptStates}
          onChange={setAcceptStates}
        />
      )}

      {dfaSpec?.inputs?.[5] && (
        <ProblemInputCard
          inputSpec={dfaSpec.inputs[5]}
          fallbackLabel="Input String"
          value={inputString}
          onChange={setInputString}
          supportingText={errorField === 'inputString' ? error ?? undefined : undefined}
        />
      )}

      <Button variant="contained" onClick={handleSolve} disabled={isLoading} sx={{ alignSelf: 'flex-start', fontWeight: 'bold' }}>
        {isLoading ? <><CircularProgress size={18} sx={{ mr: 1, color: 'inherit' }} />Solving...</> : 'Solve'}
      </Button>
    </Box>
  );

  const rightPanel = (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3, height: '100%', minHeight: 0 }}>
      {error ? (
        <Paper elevation={0} sx={{ p: 3, borderRadius: 3, border: '1px solid', borderColor: 'error.main', bgcolor: 'rgba(211, 47, 47, 0.1)' }}>
          <Typography variant="h5" color="error" gutterBottom sx={{ fontWeight: 'bold' }}>
            Configuration Error
          </Typography>
          <Typography variant="body1" color="text.primary">
            {error}
          </Typography>
        </Paper>
      ) : null}

      <Paper elevation={0} sx={{ p: 3, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 2, flexWrap: 'wrap' }}>
          <Box>
            <Typography variant="h5" color="primary.main" gutterBottom sx={{ fontWeight: 'bold' }}>
              DFA Simulation
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
              Trace execution on the input string.
            </Typography>
          </Box>

          <Box sx={{ px: 3, py: 1.5, borderRadius: 2, bgcolor: isAccepted ? 'rgba(76, 175, 80, 0.1)' : 'rgba(244, 67, 54, 0.1)', border: '1px solid', borderColor: isAccepted ? '#4caf50' : '#f44336', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
            <Typography variant="h6" color={isAccepted ? '#4caf50' : '#f44336'} sx={{ fontWeight: 'bold' }}>
              {isAccepted ? 'ACCEPTED' : 'REJECTED'}
            </Typography>
          </Box>
        </Box>

        {traceOutput && (
          <Box sx={{ mt: 2, display: 'flex', flexDirection: 'column', gap: 1.5, fontFamily: 'monospace', fontSize: '0.875rem', bgcolor: 'action.hover', p: 2, borderRadius: 2, border: '1px dashed', borderColor: 'divider' }}>
            <Box>
              <Typography variant="body2" component="span" sx={{ fontWeight: 'bold', fontFamily: 'inherit', color: 'text.primary' }}>
                Input: 
              </Typography>
              <Typography variant="body2" component="span" sx={{ fontFamily: 'inherit', color: 'primary.main', fontWeight: 'bold' }}>
                {traceOutput.inputString}
              </Typography>
            </Box>

            <Box>
              <Typography variant="body2" sx={{ fontWeight: 'bold', fontFamily: 'inherit', color: 'text.primary', mb: 0.5 }}>
                Trace:
              </Typography>
              <Typography variant="body2" sx={{ fontFamily: 'inherit', color: 'text.secondary', wordBreak: 'break-all' }}>
                {traceOutput.traceTimeline || 'None'}
              </Typography>
            </Box>

            <Box>
              <Typography variant="body2" component="div" sx={{ fontWeight: 'bold', fontFamily: 'inherit', color: '#4caf50', mb: 0.5 }}>
                Accept Paths:
              </Typography>
              {traceOutput.acceptPaths.length > 0 ? (
                traceOutput.acceptPaths.map((path, index) => (
                  <Typography key={`dfa-acc-path-${index}`} variant="body2" sx={{ fontFamily: 'inherit', color: '#4caf50', pl: 1 }}>
                    {path}
                  </Typography>
                ))
              ) : (
                <Typography variant="body2" sx={{ fontFamily: 'inherit', color: 'text.disabled', pl: 1 }}>
                  None
                </Typography>
              )}
            </Box>

            <Box>
              <Typography variant="body2" component="div" sx={{ fontWeight: 'bold', fontFamily: 'inherit', color: '#f44336', mb: 0.5 }}>
                Reject Paths:
              </Typography>
              {traceOutput.rejectPaths.length > 0 ? (
                traceOutput.rejectPaths.map((path, index) => (
                  <Typography key={`dfa-rej-path-${index}`} variant="body2" sx={{ fontFamily: 'inherit', color: '#f44336', pl: 1 }}>
                    {path}
                  </Typography>
                ))
              ) : (
                <Typography variant="body2" sx={{ fontFamily: 'inherit', color: 'text.disabled', pl: 1 }}>
                  None
                </Typography>
              )}
            </Box>
          </Box>
        )}
      </Paper>

      <Paper elevation={0} sx={{ flexGrow: 1, p: 3, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper', display: 'flex', flexDirection: 'column', gap: 1.5, minHeight: 0 }}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 2, flexWrap: 'wrap' }}>
          <Box>
            <Typography variant="h5" color="primary.main" gutterBottom sx={{ fontWeight: 'bold' }}>
              Interactive Visualization
            </Typography>
            <Typography variant="body2" color="text.secondary">
              View the DFA graph and optionally step through the run.
            </Typography>
          </Box>

          <FormControlLabel
            control={<Checkbox checked={enableAnimation} onChange={event => setEnableAnimation(event.target.checked)} />}
            label="Enable animations"
          />
        </Box>

        <Box sx={{ flexGrow: 1, minHeight: 200, position: 'relative', border: '2px dashed', borderColor: 'divider', borderRadius: 2, bgcolor: 'grey.900', overflow: 'hidden' }}>
          <Box sx={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, p: 2 }}>
            <DFAGraph
              statesStr={visualStates ?? states}
              transitionsStr={transitions}
              startState={startState}
              acceptStatesStr={acceptStates}
              activePath={displayedActivePath}
              accepts={isAccepted}
              reachedNodes={displayedReachedNodes}
              terminalNodes={displayedTerminalNodes}
              startArrowGreen={isBlankOrEpsilonInput(inputString) && parseCommaSeparatedValues(acceptStates).includes(startState)}
            />
          </Box>
        </Box>

        {enableAnimation && (
          <Box>
            <AnimationControlsUI animation={animation} label="DFA Animation" />
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1, px: 1 }}>
              {animatedStepLabel}
            </Typography>
          </Box>
        )}

        <Paper sx={{ p: 2, bgcolor: 'action.hover', border: '1px solid', borderColor: 'divider', borderRadius: 2 }}>
          <Typography variant="subtitle2" color="text.secondary" sx={{ fontWeight: 'bold', mb: 1 }}>
            Color Legend
          </Typography>
          <Box sx={{ display: 'grid', gap: 1 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
              <Box sx={{ width: 20, height: 20, bgcolor: 'transparent', border: '2px solid #2196f3' }} />
              <Typography variant="body2">Followed path / Active node</Typography>
            </Box>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
              <Box sx={{ width: 20, height: 20, bgcolor: 'transparent', border: '2px solid #ffeb3b' }} />
              <Typography variant="body2">Non-followed path</Typography>
            </Box>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
              <Box sx={{ width: 20, height: 20, bgcolor: 'transparent', border: '2px solid #2e7d32' }} />
              <Typography variant="body2">Accept state (endpoint)</Typography>
            </Box>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
              <Box sx={{ width: 20, height: 20, bgcolor: 'transparent', border: '2px solid #f44336' }} />
              <Typography variant="body2">Reject state (endpoint)</Typography>
            </Box>
          </Box>
        </Paper>
      </Paper>
    </Box>
  );

  return <ProblemWorkspaceLayout leftPanel={leftPanel} rightPanel={rightPanel} />;
};

export default DFASolver;

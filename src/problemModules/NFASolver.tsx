'use client';

import React, { useMemo, useState } from 'react';
import { Box, Paper, TextField, Typography, Checkbox, FormControlLabel } from '@mui/material';
import { DFAGraph, isBlankOrEpsilonInput } from './dfaNfaShared';
import { getProblemSpec } from '../problemData/problemSpecs';
import { ProblemMetadataHeader } from '../components/ProblemMetadataHeader';
import { ProblemInputCard } from '../components/ProblemInputCard';
import { ProblemWorkspaceLayout } from '../components/ProblemWorkspaceLayout';
import { AnimationControlsUI } from '../components/AnimationControlsUI';
import { useAnimationPlayer } from '../hooks/useAnimationPlayer';

interface TraceOutput {
  inputString: string;
  trace: string;
  traceTimeline: string;
  acceptPaths: string[];
  rejectPaths: string[];
  input: string;
}

interface ComputationState {
  states: Set<string>;
  position: number;
}

interface ReducedDFA {
  statesStr: string;
  transitionsStr: string;
  startState: string;
  acceptStatesStr: string;
  activePath: { source: string; target: string; symbol?: string; type?: 'accept' | 'garbage' }[];
  isAccepted: boolean;
  reachedNodes: string[];
  terminalNodes: { id: string; type: 'accept' | 'reject' | 'garbage_end' }[];
  startArrowGreen: boolean;
  summaryLines: Array<{ stateKey: string; shortName: string; transitions: string }>;
}

const NFASolver: React.FC = () => {
  const nfaSpec = getProblemSpec('nfa');
  
  const [states, setStates] = useState('q0,q1,q2');
  const [alphabet, setAlphabet] = useState('0,1');
  const [transitions, setTransitions] = useState('q0,0,q0;q0,0,q1;q0,1,q0;q1,1,q2;q2,0,q0;q2,1,q0');
  const [startState, setStartState] = useState('q0');
  const [acceptStates, setAcceptStates] = useState('q2');
  const [inputString, setInputString] = useState('01');
  const [enableAnimation, setEnableAnimation] = useState(true);
  const [showReduction, setShowReduction] = useState(false);

  const formatSubsetStateKey = (key: string): string => {
    const stateList = key.split('|').filter(s => s);
    return `{${stateList.join(', ')}}`;
  };

  const {
    error,
    errorField,
    activePath: graphEdges,
    isAccepted,
    visualStates,
    reachedNodes: displayedReachedNodes,
    terminalNodes: displayedTerminalNodes,
    traceOutput,
    reducedDfa,
    animationFrames,
  } = useMemo(() => {
    const stateList = states.split(',').map(s => s.trim()).filter(Boolean);
    const symbolList = alphabet.split(',').map(s => s.trim()).filter(Boolean);
    const acceptStateList = acceptStates.split(',').map(s => s.trim()).filter(Boolean);

    if (!stateList.length || !symbolList.length || !acceptStateList.length) {
      return {
        error: 'States, alphabet, and accept states must be non-empty.',
        errorField: 'states',
        activePath: [],
        isAccepted: false,
        visualStates: undefined,
        reachedNodes: [],
        terminalNodes: [],
        traceOutput: undefined,
        reducedDfa: undefined,
        animationFrames: [],
      };
    }

    if (!stateList.includes(startState) || !acceptStateList.every(s => stateList.includes(s))) {
      return {
        error: 'Invalid start state or accept states.',
        errorField: 'startState',
        activePath: [],
        isAccepted: false,
        visualStates: undefined,
        reachedNodes: [],
        terminalNodes: [],
        traceOutput: undefined,
        reducedDfa: undefined,
        animationFrames: [],
      };
    }

    interface NFATransition {
      from: string;
      symbol: string;
      to: string;
    }

    let nfaTransitions: NFATransition[] = [];
    if (transitions.trim()) {
      try {
        nfaTransitions = transitions
          .split(';')
          .map(t => t.trim())
          .filter(Boolean)
          .map(t => {
            const parts = t.split(',').map(p => p.trim());
            if (parts.length < 3) throw new Error('Invalid transition format');
            return { from: parts[0], symbol: parts[1], to: parts[2] };
          });
      } catch {
        return {
          error: 'Invalid transition format.',
          errorField: 'transitions',
          activePath: [],
          isAccepted: false,
          visualStates: undefined,
          reachedNodes: [],
          terminalNodes: [],
          traceOutput: undefined,
          reducedDfa: undefined,
          animationFrames: [],
        };
      }
    }

    const getEpsilonClosure = (stateSet: Set<string>): Set<string> => {
      const closure = new Set(stateSet);
      let changed = true;
      while (changed) {
        changed = false;
        closure.forEach(state => {
          nfaTransitions
            .filter(t => t.from === state && t.symbol === '')
            .forEach(t => {
              if (!closure.has(t.to)) {
                closure.add(t.to);
                changed = true;
              }
            });
        });
      }
      return closure;
    };

    const isBlankOrEpsilonInput = (input: string): boolean => !input || input.trim() === '';

    // Trace NFA execution
    let currentStates = getEpsilonClosure(new Set([startState]));
    let traceTimeline = `ε-closure({${startState}}) = {${Array.from(currentStates).sort().join(', ')}}`;
    const acceptPaths: string[] = [];
    const rejectPaths: string[] = [];
    const inputSymbols = (inputString || '').split('');
    const animatedPaths: { source: string; target: string; symbol?: string }[] = [];
    const reachedSet = new Set<string>(currentStates);
    let terminalNodes: { id: string; type: 'accept' | 'reject' }[] = [];
    const animationFrames: any[] = [];

    const buildFrame = (
      paths: { source: string; target: string; symbol?: string }[],
      label: string,
      terminals: { id: string; type: 'accept' | 'reject' }[]
    ) => {
      animationFrames.push({
        activePath: paths.length > 0 ? paths : [],
        reachedNodes: Array.from(new Set(paths.flatMap(p => [p.source, p.target]))),
        terminalNodes: terminals,
      });
    };

    if (isBlankOrEpsilonInput(inputString)) {
      const isAccepted = acceptStateList.some(s => currentStates.has(s));
      if (isAccepted) acceptPaths.push(`ε → {${Array.from(currentStates).sort().join(', ')}}`);
      else rejectPaths.push(`ε → {${Array.from(currentStates).sort().join(', ')}}`);
      terminalNodes = Array.from(currentStates).map(s => ({ id: s, type: acceptStateList.includes(s) ? 'accept' : 'reject' }));
    } else {
      inputSymbols.forEach((symbol, index) => {
        const nextStates = new Set<string>();
        currentStates.forEach(state => {
          nfaTransitions
            .filter(t => t.from === state && t.symbol === symbol)
            .forEach(t => {
              nextStates.add(t.to);
              animatedPaths.push({ source: state, target: t.to, symbol });
            });
        });

        if (nextStates.size === 0) {
          rejectPaths.push(`... after '${symbol}' → ∅`);
          return;
        }

        currentStates = getEpsilonClosure(nextStates);
        nextStates.forEach(s => reachedSet.add(s));
        traceTimeline += ` → [${symbol}] → {${Array.from(currentStates).sort().join(', ')}}`;

        if (index === inputSymbols.length - 1) {
          terminalNodes = Array.from(currentStates).map(s => ({ id: s, type: acceptStateList.includes(s) ? 'accept' : 'reject' }));
        }

        buildFrame(animatedPaths, `After '${symbol}'`, index === inputSymbols.length - 1 ? terminalNodes : []);
      });

      const isAccepted = acceptStateList.some(s => currentStates.has(s));
      if (isAccepted) acceptPaths.push(traceTimeline);
      else rejectPaths.push(traceTimeline);
    }

    const traceOutput: TraceOutput = {
      inputString,
      trace: traceTimeline,
      traceTimeline,
      acceptPaths,
      rejectPaths,
      input: inputString,
    };

    // Subset construction for DFA
    let reducedDfa: ReducedDFA | undefined;
    if (showReduction) {
      const subsetStates = new Map<string, Set<string>>();
      const queue: Set<string>[] = [getEpsilonClosure(new Set([startState]))];
      let stateCounter = 0;
      const stateMap = new Map<string, string>();

      const setToKey = (s: Set<string>): string => Array.from(s).sort().join('|');

      while (queue.length > 0) {
        const current = queue.shift()!;
        const currentKey = setToKey(current);

        if (stateMap.has(currentKey)) continue;

        const newState = `q${stateCounter++}`;
        stateMap.set(currentKey, newState);
        subsetStates.set(newState, current);

        symbolList.forEach(symbol => {
          const nextStates = new Set<string>();
          current.forEach(state => {
            nfaTransitions
              .filter(t => t.from === state && t.symbol === symbol)
              .forEach(t => nextStates.add(t.to));
          });

          if (nextStates.size > 0) {
            const nextClosure = getEpsilonClosure(nextStates);
            const nextKey = setToKey(nextClosure);

            if (!stateMap.has(nextKey)) {
              queue.push(nextClosure);
            }
          }
        });
      }

      const dfaStartKey = setToKey(getEpsilonClosure(new Set([startState])));
      const dfaStartState = stateMap.get(dfaStartKey) || 'q0';

      const dfaTransitions: string[] = [];
      subsetStates.forEach((nfaStateSet, dfaState) => {
        symbolList.forEach(symbol => {
          const nextNFAStates = new Set<string>();
          nfaStateSet.forEach(state => {
            nfaTransitions
              .filter(t => t.from === state && t.symbol === symbol)
              .forEach(t => nextNFAStates.add(t.to));
          });

          if (nextNFAStates.size > 0) {
            const nextClosure = getEpsilonClosure(nextNFAStates);
            const nextKey = setToKey(nextClosure);
            const nextDFAState = stateMap.get(nextKey);

            if (nextDFAState) {
              dfaTransitions.push(`${dfaState},${symbol},${nextDFAState}`);
            }
          }
        });
      });

      const dfaAcceptStates: string[] = [];
      subsetStates.forEach((nfaStateSet, dfaState) => {
        if (acceptStateList.some(s => nfaStateSet.has(s))) {
          dfaAcceptStates.push(dfaState);
        }
      });

      const summaryLines = Array.from(subsetStates).map(([dfaState, nfaStateSet]) => ({
        stateKey: setToKey(nfaStateSet),
        shortName: dfaState,
        transitions: `Has ${nfaTransitions.filter(t => nfaStateSet.has(t.from)).length} outgoing edges`,
      }));

      reducedDfa = {
        statesStr: Array.from(subsetStates.keys()).join(','),
        transitionsStr: dfaTransitions.join(';'),
        startState: dfaStartState,
        acceptStatesStr: dfaAcceptStates.join(','),
        activePath: [],
        isAccepted: dfaAcceptStates.some(s => s === dfaStartState) && isBlankOrEpsilonInput(inputString),
        reachedNodes: Array.from(subsetStates.keys()),
        terminalNodes: dfaAcceptStates.map(id => ({ id, type: 'accept' })),
        startArrowGreen: dfaAcceptStates.includes(dfaStartState) && isBlankOrEpsilonInput(inputString),
        summaryLines,
      };
    }

    // Deduplicate animatedPaths into structured activePath
    const activePathStructured = Array.from(new Map(animatedPaths.map(p => [`${p.source}->${p.target}`, p])).values());

    return {
      error: null,
      errorField: null,
      activePath: activePathStructured,
      isAccepted: acceptStateList.some(s => currentStates.has(s)),
      visualStates: undefined,
      reachedNodes: Array.from(reachedSet),
      terminalNodes,
      traceOutput,
      reducedDfa,
      animationFrames,
    };
  }, [states, alphabet, transitions, startState, acceptStates, inputString, showReduction]);

  const animation = useAnimationPlayer(animationFrames.length);
  const animatedStepLabel = animation.currentStep < animationFrames.length
    ? `Step ${animation.currentStep + 1} of ${animationFrames.length}`
    : 'Animation complete';

  const leftPanel = (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      {nfaSpec && <ProblemMetadataHeader spec={nfaSpec} fallbackTitle="Nondeterministic Finite Automaton" />}
      {nfaSpec && (
        <>
          <ProblemInputCard inputSpec={nfaSpec.inputs[0]} fallbackLabel="States" value={states} onChange={setStates} helperText={error && errorField === 'states' ? error : undefined} />
          <ProblemInputCard inputSpec={nfaSpec.inputs[1]} fallbackLabel="Alphabet" value={alphabet} onChange={setAlphabet} helperText={error && errorField === 'alphabet' ? error : undefined} />
          <ProblemInputCard inputSpec={nfaSpec.inputs[2]} fallbackLabel="Transitions" value={transitions} onChange={setTransitions} helperText={error && errorField === 'transitions' ? error : undefined} />
          <ProblemInputCard inputSpec={nfaSpec.inputs[3]} fallbackLabel="Start State" value={startState} onChange={setStartState} helperText={error && errorField === 'startState' ? error : undefined} />
          <ProblemInputCard inputSpec={nfaSpec.inputs[4]} fallbackLabel="Accept States" value={acceptStates} onChange={setAcceptStates} helperText={error && errorField === 'acceptStates' ? error : undefined} />
          <ProblemInputCard inputSpec={nfaSpec.inputs[5]} fallbackLabel="Input String" value={inputString} onChange={setInputString} helperText={error && errorField === 'inputString' ? error : undefined} />
        </>
      )}
    </Box>
  );

  const rightPanel = (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3, height: '100%', minHeight: 0 }}>
      {error ? (
        <Paper elevation={0} sx={{ p: 3, borderRadius: 3, border: '1px solid', borderColor: 'error.main', bgcolor: 'rgba(211, 47, 47, 0.1)' }}>
          <Typography variant="h5" color="error" gutterBottom sx={{ fontWeight: 'bold' }}>Configuration Error</Typography>
          <Typography variant="body1" color="text.primary">{error}</Typography>
        </Paper>
      ) : (
        <Paper elevation={0} sx={{ p: 3, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
            <Box>
              <Typography variant="h5" color="primary.main" gutterBottom sx={{ fontWeight: 'bold' }}>NFA Simulation</Typography>
              <Typography variant="body2" color="text.secondary">Trace execution on input string.</Typography>
            </Box>
            {inputString !== undefined && (
              <Box sx={{ px: 3, py: 1.5, borderRadius: 2, bgcolor: isAccepted ? 'rgba(76, 175, 80, 0.1)' : 'rgba(244, 67, 54, 0.1)', border: '1px solid', borderColor: isAccepted ? '#4caf50' : '#f44336', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                <Typography variant="h6" color={isAccepted ? '#4caf50' : '#f44336'} sx={{ fontWeight: 'bold' }}>{isAccepted ? 'ACCEPTED' : 'REJECTED'}</Typography>
              </Box>
            )}
          </Box>
          {traceOutput && (
            <Box sx={{ fontFamily: 'monospace', fontSize: '0.875rem', bgcolor: 'action.hover', p: 2, borderRadius: 2, border: '1px dashed', borderColor: 'divider' }}>
              <Typography variant="body2" sx={{ mb: 1 }}><strong>Input:</strong> {traceOutput.inputString}</Typography>
              <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap', wordBreak: 'break-all' }}><strong>Trace:</strong> {traceOutput.traceTimeline}</Typography>
            </Box>
          )}
        </Paper>
      )}
      {!error && (
        <Paper elevation={0} sx={{ flexGrow: 1, p: 3, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper', display: 'flex', flexDirection: 'column', minHeight: 0 }}>
          <Typography variant="h5" color="primary.main" gutterBottom sx={{ fontWeight: 'bold' }}>Interactive Visualization</Typography>
          <Box sx={{ mb: 1 }}>
            <FormControlLabel
              control={<Checkbox checked={enableAnimation} onChange={(e) => setEnableAnimation(e.target.checked)} />}
              label="Enable animations"
            />
          </Box>
          <Box sx={{ flexGrow: 1, minHeight: 200, position: 'relative', overflow: 'hidden', border: '2px dashed', borderColor: 'divider', borderRadius: 2, bgcolor: 'grey.900' }}>
            <Box sx={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, p: 2 }}>
              <DFAGraph statesStr={states} transitionsStr={transitions} startState={startState} acceptStatesStr={acceptStates} activePath={graphEdges} accepts={isAccepted} reachedNodes={displayedReachedNodes} terminalNodes={displayedTerminalNodes} startArrowGreen={isAccepted} />
            </Box>
          </Box>
          {enableAnimation && (
            <Box sx={{ mt: 2 }}>
              <AnimationControlsUI animation={animation} label="NFA Animation" />
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1, px: 1 }}>
                {animatedStepLabel}
              </Typography>
            </Box>
          )}
          <Paper sx={{ p: 2, bgcolor: 'action.hover', border: '1px solid', borderColor: 'divider', borderRadius: 2, mt: 2 }}>
            <Typography variant="subtitle2" color="text.secondary" sx={{ fontWeight: 'bold', mb: 1 }}>Color Legend</Typography>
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
      )}
      {!error && reducedDfa && (
        <Paper elevation={0} sx={{ p: 2.5, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2, flexWrap: 'wrap', mb: 2 }}>
            <Box>
              <Typography variant="h6" color="primary.main" sx={{ fontWeight: 'bold' }}>Equivalent DFA Conversion</Typography>
              <Typography variant="body2" color="text.secondary">Subset construction from the current NFA.</Typography>
            </Box>
            <FormControlLabel
              control={<Checkbox checked={showReduction} onChange={(e) => setShowReduction(e.target.checked)} />}
              label="Show conversion"
            />
          </Box>
          {showReduction && (
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: '1fr 1fr' }, gap: 2 }}>
              <Paper elevation={0} sx={{ p: 2, borderRadius: 2, bgcolor: 'action.hover', border: '1px dashed', borderColor: 'divider', maxHeight: 260, overflowY: 'auto' }}>
                <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 1 }}>Subset States</Typography>
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                  {reducedDfa.summaryLines.map(row => (
                    <Box key={row.stateKey} sx={{ p: 1.25, borderRadius: 1.5, bgcolor: 'rgba(255,255,255,0.03)', border: '1px solid', borderColor: 'rgba(255,255,255,0.08)' }}>
                      <Typography variant="body2" sx={{ fontWeight: 'bold', color: 'text.primary' }}>{row.shortName}</Typography>
                      <Typography variant="caption" sx={{ display: 'block', color: 'text.secondary' }}>
                        Represents: {formatSubsetStateKey(row.stateKey)}
                      </Typography>
                      <Typography variant="caption" sx={{ display: 'block', color: 'text.secondary' }}>
                        {row.transitions}
                      </Typography>
                    </Box>
                  ))}
                </Box>
              </Paper>
              <Paper elevation={0} sx={{ p: 2, borderRadius: 2, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper', minHeight: 360 }}>
                <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 1 }}>Equivalent DFA Graph</Typography>
                <Box sx={{ height: 320 }}>
                  <DFAGraph
                    statesStr={reducedDfa.statesStr}
                    transitionsStr={reducedDfa.transitionsStr}
                    startState={reducedDfa.startState}
                    acceptStatesStr={reducedDfa.acceptStatesStr}
                    activePath={reducedDfa.activePath}
                    accepts={reducedDfa.isAccepted}
                    reachedNodes={reducedDfa.reachedNodes}
                    terminalNodes={reducedDfa.terminalNodes}
                    startArrowGreen={reducedDfa.startArrowGreen}
                  />
                </Box>
              </Paper>
            </Box>
          )}
        </Paper>
      )}
    </Box>
  );

  return <ProblemWorkspaceLayout leftPanel={leftPanel} rightPanel={rightPanel} />;
};

export default NFASolver;

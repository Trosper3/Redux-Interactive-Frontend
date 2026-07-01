import React, { useMemo, useState } from 'react';
import { Typography, Box, Paper, TextField, Chip, Stack as MuiStack } from '@mui/material';
import { Grid, formatPdaStep, normalizePdaSymbol, parsePdaTransition, popStack, pushStack, stackToString } from './pushdownShared';
import { getProblemSpec } from '../problemData/problemSpecs';
import { ProblemMetadataHeader } from '../components/ProblemMetadataHeader';
import { ProblemInputCard } from '../components/ProblemInputCard';
import { ProblemWorkspaceLayout } from '../components/ProblemWorkspaceLayout';

const stackSymbolsFromString = (value: string) => value.split(',').map(part => part.trim()).filter(Boolean);

const DPDASolver = () => {
  const dpdaSpec = getProblemSpec('dpda');
  const [states, setStates] = useState('q0, q1, qf');
  const [alphabet, setAlphabet] = useState('a, b');
  const [stackAlphabet, setStackAlphabet] = useState('Z, A');
  const [transitions, setTransitions] = useState('q0,a,Z->q0,AZ\nq0,a,A->q0,AA\nq0,b,A->q1,ε\nq1,b,A->q1,ε\nq1,ε,Z->qf,Z');
  const [startState, setStartState] = useState('q0');
  const [acceptStates, setAcceptStates] = useState('qf');
  const [startStack, setStartStack] = useState('Z');
  const [inputString, setInputString] = useState('aabb');

  const { error, errorField, isAccepted, traceLines, currentState, currentStack, steps } = useMemo(() => {
    const alphabetSet = alphabet.split(',').map(s => s.trim()).filter(Boolean);
    const stateSet = new Set(states.split(',').map(s => s.trim()).filter(Boolean));
    const stackSet = new Set(stackAlphabet.split(',').map(s => s.trim()).filter(Boolean));
    const acceptStatesSet = acceptStates.split(',').map(s => s.trim()).filter(Boolean);
    const rawTransitions = transitions.split('\n').map(t => t.trim()).filter(Boolean);

    const parsedTransitions = rawTransitions.map(parsePdaTransition).filter(Boolean) as NonNullable<ReturnType<typeof parsePdaTransition>>[];
    let hasError: string | null = null;
    let hasErrorField: string | null = null;

    parsedTransitions.forEach(transition => {
      if (transition.input !== 'ε' && !alphabetSet.includes(transition.input)) {
        hasError = `Invalid transition "${formatPdaStep(transition)}": input symbol '${transition.input}' is not in the alphabet {${alphabetSet.join(', ')}}.`;
        hasErrorField = 'transitions';
      }
      if (transition.pop !== 'ε' && !stackSet.has(transition.pop)) {
        hasError = `Invalid transition "${formatPdaStep(transition)}": stack pop symbol '${transition.pop}' is not in the stack alphabet {${Array.from(stackSet).join(', ')}}.`;
        hasErrorField = 'transitions';
      }
      if (transition.push !== 'ε') {
        [...transition.push].forEach(symbol => {
          if (!stackSet.has(symbol)) {
            hasError = `Invalid transition "${formatPdaStep(transition)}": push symbol '${symbol}' is not in the stack alphabet {${Array.from(stackSet).join(', ')}}.`;
            hasErrorField = 'transitions';
          }
        });
      }
    });

    if (hasError) {
      return { error: hasError, errorField: hasErrorField, isAccepted: false, traceLines: [], currentState: startState, currentStack: [startStack], steps: [] };
    }

    const transitionMap = new Map<string, NonNullable<ReturnType<typeof parsePdaTransition>>[]>();
    parsedTransitions.forEach(transition => {
      const key = `${transition.source}|${transition.input}|${transition.pop}`;
      const list = transitionMap.get(key) ?? [];
      list.push(transition);
      transitionMap.set(key, list);
    });

    let currentState = startState;
    let stack = [startStack];
    const inputChars = inputString.trim() === '' || normalizePdaSymbol(inputString) === 'ε'
      ? []
      : inputString.split('').filter(Boolean);
    let inputIndex = 0;
    const steps: Array<NonNullable<ReturnType<typeof parsePdaTransition>> & { stackBefore: string[]; stackAfter: string[]; consumedInput: boolean }> = [];
    const visitedEpsilon = new Set<string>();

    const applyTransition = (transition: NonNullable<ReturnType<typeof parsePdaTransition>>, consumesInput: boolean) => {
      const stackBefore = [...stack];
      const { nextStack, popped } = popStack(stack);
      if (transition.pop !== 'ε' && popped !== transition.pop) {
        return false;
      }

      const pushedStack = pushStack(transition.pop === 'ε' ? stack : nextStack, transition.push);
      stack = pushedStack;
      currentState = transition.target;
      if (consumesInput) inputIndex += 1;
      steps.push({ ...transition, stackBefore, stackAfter: [...stack], consumedInput: consumesInput });
      return true;
    };

    let progressed = true;
    while (progressed) {
      progressed = false;
      const epsilonKey = `${currentState}|${inputIndex}|${stack.join('')}`;
      if (visitedEpsilon.has(epsilonKey)) break;
      visitedEpsilon.add(epsilonKey);

      const top = stack[stack.length - 1] ?? 'ε';
      const epsilonTransitions = transitionMap.get(`${currentState}|ε|${top}`) ?? transitionMap.get(`${currentState}|ε|ε`) ?? [];
      const matchingInput = inputChars[inputIndex];
      const inputTransitions = matchingInput ? (transitionMap.get(`${currentState}|${matchingInput}|${top}`) ?? transitionMap.get(`${currentState}|${matchingInput}|ε`) ?? []) : [];

      if (epsilonTransitions.length > 1) {
        hasError = `DPDA ambiguity at state '${currentState}' and stack top '${top}': multiple ε-transitions are defined.`;
        hasErrorField = 'transitions';
        break;
      }

      if (inputTransitions.length > 1) {
        hasError = `DPDA ambiguity at state '${currentState}', input '${matchingInput}' and stack top '${top}': multiple transitions are defined.`;
        hasErrorField = 'transitions';
        break;
      }

      if (epsilonTransitions.length > 0 && inputTransitions.length > 0) {
        hasError = `DPDA ambiguity at state '${currentState}' and stack top '${top}': both ε and consuming transitions are defined.`;
        hasErrorField = 'transitions';
        break;
      }

      const nextTransition = epsilonTransitions[0] ?? inputTransitions[0];
      if (!nextTransition) break;

      const consumesInput = nextTransition.input !== 'ε';
      if (consumesInput && !matchingInput) break;
      if (!applyTransition(nextTransition, consumesInput)) break;
      progressed = true;
    }

    if (hasError) {
      return { error: hasError, errorField: hasErrorField, isAccepted: false, traceLines: [], currentState: startState, currentStack: [startStack], steps: [] };
    }

    const isAccepted = inputIndex === inputChars.length && acceptStatesSet.includes(currentState);
    const traceLines = steps.map(step => ({
      type: isAccepted ? 'accept' as const : 'reject' as const,
      text: `${formatPdaStep(step)} | stack ${stackToString(step.stackBefore)} → ${stackToString(step.stackAfter)}`,
    }));

    return { error: null, errorField: null, isAccepted, traceLines, currentState, currentStack: stack, steps };
  }, [states, alphabet, stackAlphabet, transitions, startState, acceptStates, startStack, inputString]);

  const stackChips = currentStack.slice().reverse();

  const leftPanel = (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      {dpdaSpec && <ProblemMetadataHeader spec={dpdaSpec} fallbackTitle="Deterministic Pushdown Automaton" showLearningGoals showExamples showComplexity />}
      {dpdaSpec && dpdaSpec.inputs && (
        <>
          <ProblemInputCard inputSpec={dpdaSpec.inputs[0]} fallbackLabel="States" value={states} onChange={setStates} />
          <ProblemInputCard inputSpec={dpdaSpec.inputs[1]} fallbackLabel="Alphabet" value={alphabet} onChange={setAlphabet} />
          <ProblemInputCard inputSpec={dpdaSpec.inputs[2]} fallbackLabel="Stack Alphabet" value={stackAlphabet} onChange={setStackAlphabet} />
          <ProblemInputCard inputSpec={dpdaSpec.inputs[3]} fallbackLabel="Transitions" value={transitions} onChange={setTransitions} multiline rows={6} helperText={error && errorField === 'transitions' ? error : 'Format: q, a, Z -> p, AZ. Use ε for empty input or empty push.'} />
          <ProblemInputCard inputSpec={dpdaSpec.inputs[4]} fallbackLabel="Start State" value={startState} onChange={setStartState} />
          <ProblemInputCard inputSpec={dpdaSpec.inputs[5]} fallbackLabel="Accept States" value={acceptStates} onChange={setAcceptStates} />
          <ProblemInputCard inputSpec={dpdaSpec.inputs[6]} fallbackLabel="Start Stack" value={startStack} onChange={setStartStack} />
          <ProblemInputCard inputSpec={dpdaSpec.inputs[7]} fallbackLabel="Input String" value={inputString} onChange={setInputString} />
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
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 2 }}>
            <Box>
              <Typography variant="h5" color="primary.main" gutterBottom sx={{ fontWeight: 'bold' }}>DPDA Simulation</Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>Trace execution with stack operations.</Typography>
            </Box>
            <Box sx={{ px: 3, py: 1.5, borderRadius: 2, bgcolor: isAccepted ? 'rgba(76, 175, 80, 0.1)' : 'rgba(244, 67, 54, 0.1)', border: '1px solid', borderColor: isAccepted ? '#4caf50' : '#f44336', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
              <Typography variant="h6" color={isAccepted ? '#4caf50' : '#f44336'} sx={{ fontWeight: 'bold' }}>{isAccepted ? 'ACCEPTED' : 'REJECTED'}</Typography>
              <Typography variant="caption" color={isAccepted ? '#4caf50' : '#f44336'} sx={{ display: 'block' }}>{currentState}</Typography>
            </Box>
          </Box>
        </Paper>
      )}

      {!error && (
        <Paper elevation={0} sx={{ flexGrow: 1, p: 3, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper', display: 'flex', flexDirection: 'column', minHeight: 0 }}>
          <Typography variant="h5" color="primary.main" gutterBottom sx={{ fontWeight: 'bold' }}>Stack Visualization</Typography>
          <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 320px', gap: 2, flexGrow: 1, minHeight: 0 }}>
            <Box sx={{ border: '2px dashed', borderColor: 'divider', borderRadius: 2, p: 2, bgcolor: 'grey.900', overflowY: 'auto' }}>
              <Typography variant="subtitle1" color="text.secondary" sx={{ mb: 1 }}>Trace</Typography>
              <MuiStack spacing={1}>
                {traceLines.length > 0 ? traceLines.map((line, idx) => (
                  <Paper key={idx} sx={{ p: 1.25, bgcolor: line.type === 'accept' ? 'rgba(76,175,80,0.12)' : 'rgba(244,67,54,0.12)', border: '1px solid', borderColor: line.type === 'accept' ? '#4caf50' : '#f44336' }}>
                    <Typography variant="caption" color={line.type === 'accept' ? '#4caf50' : '#f44336'}>{line.text}</Typography>
                  </Paper>
                )) : (
                  <Typography variant="body2" color="text.secondary">No moves were made.</Typography>
                )}
              </MuiStack>
            </Box>
            <Box sx={{ border: '2px dashed', borderColor: 'divider', borderRadius: 2, p: 2, bgcolor: 'grey.900' }}>
              <Typography variant="subtitle1" color="text.secondary" sx={{ mb: 1 }}>Current Stack</Typography>
              <MuiStack spacing={1} sx={{ justifyContent: 'flex-end' }}>
                {stackChips.length > 0 ? stackChips.map((symbol, idx) => (
                  <Chip key={`${symbol}-${idx}`} label={symbol} sx={{ bgcolor: idx === 0 ? '#fdd835' : '#1f2937', color: idx === 0 ? '#111827' : '#fff', fontWeight: symbol === 'Z' ? 900 : 'bold' }} />
                )) : (
                  <Typography variant="body2" color="text.secondary">Empty stack</Typography>
                )}
              </MuiStack>
            </Box>
          </Box>
        </Paper>
      )}
    </Box>
  );

  return <ProblemWorkspaceLayout leftPanel={leftPanel} rightPanel={rightPanel} />;
};

export default DPDASolver;

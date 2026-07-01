import React, { useMemo, useState } from 'react';
import { Typography, Box, Paper, Chip, Stack as MuiStack } from '@mui/material';
import { formatPdaStep, normalizePdaSymbol, parsePdaTransition, popStack, pushStack, stackToString, pdaConfigKey } from './pushdownShared';
import { getProblemSpec } from '../problemData/problemSpecs';
import { ProblemMetadataHeader } from '../components/ProblemMetadataHeader';
import { ProblemInputCard } from '../components/ProblemInputCard';
import { ProblemWorkspaceLayout } from '../components/ProblemWorkspaceLayout';

type Branch = {
  state: string;
  inputIndex: number;
  stack: string[];
  path: Array<NonNullable<ReturnType<typeof parsePdaTransition>> & {
    stackBefore: string[];
    stackAfter: string[];
    consumedInput: boolean;
  }>;
};

const NPDASolver = () => {
  const npdaSpec = getProblemSpec('npda');
  const [states, setStates] = useState('q0, q1, q2, qf');
  const [alphabet, setAlphabet] = useState('a, b');
  const [stackAlphabet, setStackAlphabet] = useState('Z, A');
  const [transitions, setTransitions] = useState('q0,a,Z->q0,AZ\nq0,a,A->q0,AA\nq0,b,A->q1,ε\nq1,b,A->q1,ε\nq0,ε,Z->q2,Z\nq2,b,Z->qf,Z');
  const [startState, setStartState] = useState('q0');
  const [acceptStates, setAcceptStates] = useState('qf');
  const [startStack, setStartStack] = useState('Z');
  const [inputString, setInputString] = useState('aaabbb');

  const { error, errorField, isAccepted, traceLines, activeBranches, summaryStack } = useMemo(() => {
    const alphabetSet = alphabet.split(',').map(s => s.trim()).filter(Boolean);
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
      return { error: hasError, errorField: hasErrorField, isAccepted: false, traceLines: [], activeBranches: [], summaryStack: [startStack] };
    }

    const transitionMap = parsedTransitions.reduce((acc, transition) => {
      const key = `${transition.source}|${transition.input}|${transition.pop}`;
      if (!acc[key]) acc[key] = [];
      acc[key].push(transition);
      return acc;
    }, {} as Record<string, NonNullable<ReturnType<typeof parsePdaTransition>>[]>);

    const inputChars = inputString.trim() === '' || normalizePdaSymbol(inputString) === 'ε' ? [] : inputString.split('').filter(Boolean);
    const initialBranch: Branch = { state: startState, inputIndex: 0, stack: [startStack], path: [] };
    const visited = new Set<string>();

    const expandEpsilon = (inputBranches: Branch[]) => {
      const queue = [...inputBranches];
      const completed: Branch[] = [];

      while (queue.length > 0) {
        const branch = queue.shift()!;
        const key = pdaConfigKey(branch.state, branch.inputIndex, branch.stack);
        if (visited.has(key)) {
          completed.push(branch);
          continue;
        }
        visited.add(key);
        completed.push(branch);

        const top = branch.stack[branch.stack.length - 1] ?? 'ε';
        const epsilonTransitions = [
          ...(transitionMap[`${branch.state}|ε|${top}`] ?? []),
          ...(transitionMap[`${branch.state}|ε|ε`] ?? []),
        ];

        epsilonTransitions.forEach(transition => {
          const stackBefore = [...branch.stack];
          const { nextStack, popped } = popStack(branch.stack);
          if (transition.pop !== 'ε' && popped !== transition.pop) {
            return;
          }

          const pushedStack = pushStack(transition.pop === 'ε' ? branch.stack : nextStack, transition.push);
          queue.push({
            state: transition.target,
            inputIndex: branch.inputIndex,
            stack: pushedStack,
            path: [...branch.path, { ...transition, stackBefore, stackAfter: [...pushedStack], consumedInput: false }],
          });
        });
      }

      return completed;
    };

    let active = expandEpsilon([initialBranch]);
    const rejectedBranches: Branch[] = [];

    for (const symbol of inputChars) {
      if (!alphabetSet.includes(symbol)) {
        return { error: `Input string contains symbol '${symbol}' not in the alphabet.`, errorField: 'inputString', isAccepted: false, traceLines: [], activeBranches: [], summaryStack: [startStack] };
      }

      const nextBranches: Branch[] = [];
      active.forEach(branch => {
        const top = branch.stack[branch.stack.length - 1] ?? 'ε';
        const matching = [
          ...(transitionMap[`${branch.state}|${symbol}|${top}`] ?? []),
          ...(transitionMap[`${branch.state}|${symbol}|ε`] ?? []),
        ];

        if (matching.length === 0) {
          rejectedBranches.push(branch);
          return;
        }

        matching.forEach(transition => {
          const stackBefore = [...branch.stack];
          const { nextStack, popped } = popStack(branch.stack);
          if (transition.pop !== 'ε' && popped !== transition.pop) {
            return;
          }

          const pushedStack = pushStack(transition.pop === 'ε' ? branch.stack : nextStack, transition.push);
          nextBranches.push({
            state: transition.target,
            inputIndex: branch.inputIndex + 1,
            stack: pushedStack,
            path: [...branch.path, { ...transition, stackBefore, stackAfter: [...pushedStack], consumedInput: true }],
          });
        });
      });

      active = expandEpsilon(nextBranches);
    }

    const acceptedBranches = active.filter(branch => acceptStatesSet.includes(branch.state));
    const remainingRejectedBranches = active.filter(branch => !acceptStatesSet.includes(branch.state));
    const allRejected = [...rejectedBranches, ...remainingRejectedBranches];
    const isAccepted = acceptedBranches.length > 0;
    const traceLines = [
      ...acceptedBranches.map((branch, index) => ({ type: 'accept' as const, text: `Branch ${index + 1}: ${branch.path.map(step => formatPdaStep(step)).join(' | ') || `${startState}`}` })),
      ...allRejected.map((branch, index) => ({ type: 'reject' as const, text: `Branch ${index + 1}: ${branch.path.map(step => formatPdaStep(step)).join(' | ') || `${startState}`}` })),
    ];

    const activeBranches = [...acceptedBranches, ...remainingRejectedBranches].slice(0, 6);
    const summaryStack = (acceptedBranches[0] ?? activeBranches[0] ?? initialBranch).stack;

    return { error: null, errorField: null, isAccepted, traceLines, activeBranches, summaryStack };
  }, [states, alphabet, stackAlphabet, transitions, startState, acceptStates, startStack, inputString]);

  const stackChips = summaryStack.slice().reverse();

  const leftPanel = (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      {npdaSpec && <ProblemMetadataHeader spec={npdaSpec} fallbackTitle="Nondeterministic Pushdown Automaton" showLearningGoals showExamples showComplexity />}
      {npdaSpec && npdaSpec.inputs && (
        <>
          <ProblemInputCard inputSpec={npdaSpec.inputs[0]} fallbackLabel="States" value={states} onChange={setStates} />
          <ProblemInputCard inputSpec={npdaSpec.inputs[1]} fallbackLabel="Alphabet" value={alphabet} onChange={setAlphabet} />
          <ProblemInputCard inputSpec={npdaSpec.inputs[2]} fallbackLabel="Stack Alphabet" value={stackAlphabet} onChange={setStackAlphabet} />
          <ProblemInputCard inputSpec={npdaSpec.inputs[3]} fallbackLabel="Transitions" value={transitions} onChange={setTransitions} multiline rows={6} helperText={error && errorField === 'transitions' ? error : undefined} />
          <ProblemInputCard inputSpec={npdaSpec.inputs[4]} fallbackLabel="Start State" value={startState} onChange={setStartState} />
          <ProblemInputCard inputSpec={npdaSpec.inputs[5]} fallbackLabel="Accept States" value={acceptStates} onChange={setAcceptStates} />
          <ProblemInputCard inputSpec={npdaSpec.inputs[6]} fallbackLabel="Start Stack" value={startStack} onChange={setStartStack} />
          <ProblemInputCard inputSpec={npdaSpec.inputs[7]} fallbackLabel="Input String" value={inputString} onChange={setInputString} />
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
              <Typography variant="h5" color="primary.main" gutterBottom sx={{ fontWeight: 'bold' }}>NPDA Simulation</Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>All computation branches explored.</Typography>
            </Box>
            <Box sx={{ px: 3, py: 1.5, borderRadius: 2, bgcolor: isAccepted ? 'rgba(76, 175, 80, 0.1)' : 'rgba(244, 67, 54, 0.1)', border: '1px solid', borderColor: isAccepted ? '#4caf50' : '#f44336', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
              <Typography variant="h6" color={isAccepted ? '#4caf50' : '#f44336'} sx={{ fontWeight: 'bold' }}>{isAccepted ? 'ACCEPTED' : 'REJECTED'}</Typography>
            </Box>
          </Box>
        </Paper>
      )}

      {!error && (
        <Paper elevation={0} sx={{ flexGrow: 1, p: 3, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper', display: 'flex', flexDirection: 'column', minHeight: 0 }}>
          <Typography variant="h5" color="primary.main" gutterBottom sx={{ fontWeight: 'bold' }}>Execution Branches</Typography>
          <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 320px', gap: 2, flexGrow: 1, minHeight: 0 }}>
            <Box sx={{ border: '2px dashed', borderColor: 'divider', borderRadius: 2, p: 2, bgcolor: 'grey.900', overflowY: 'auto' }}>
              <Typography variant="subtitle1" color="text.secondary" sx={{ mb: 1 }}>All Branches</Typography>
              <MuiStack spacing={1}>
                {traceLines.length > 0 ? traceLines.map((line, idx) => (
                  <Paper key={idx} sx={{ p: 1.25, bgcolor: line.type === 'accept' ? 'rgba(76,175,80,0.12)' : 'rgba(244,67,54,0.12)', border: '1px solid', borderColor: line.type === 'accept' ? '#4caf50' : '#f44336' }}>
                    <Typography variant="caption" color={line.type === 'accept' ? '#4caf50' : '#f44336'}>{line.text}</Typography>
                  </Paper>
                )) : (
                  <Typography variant="body2" color="text.secondary">No execution attempted.</Typography>
                )}
              </MuiStack>
            </Box>
            <Box sx={{ border: '2px dashed', borderColor: 'divider', borderRadius: 2, p: 2, bgcolor: 'grey.900' }}>
              <Typography variant="subtitle1" color="text.secondary" sx={{ mb: 1 }}>Representative Stack</Typography>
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

export default NPDASolver;

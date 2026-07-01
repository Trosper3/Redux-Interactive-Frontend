import React, { useMemo, useState, useEffect } from 'react';
import { Box, Button, Checkbox, FormControlLabel, Paper, Typography } from '@mui/material';
import { useAnimationPlayer } from '../hooks/useAnimationPlayer';
import { AnimationControlsUI } from '../components/AnimationControlsUI';
import { ProblemMetadataHeader } from '../components/ProblemMetadataHeader';
import { ProblemInputCard } from '../components/ProblemInputCard';
import { ProblemWorkspaceLayout } from '../components/ProblemWorkspaceLayout';
import { getProblemSpec } from '../problemData/problemSpecs';
import { DFAGraph, Grid } from './problemShared';

type RegexToken =
  | { type: 'literal'; value: string }
  | { type: 'epsilon' }
  | { type: 'lparen' }
  | { type: 'rparen' }
  | { type: 'union' }
  | { type: 'concat' }
  | { type: 'star' };

type Transition = { source: string; symbol: string; target: string };

type ThompsonFragment = {
  start: string;
  accept: string;
  states: Set<string>;
  transitions: Transition[];
};

type RegexReductionState = {
  name: string;
  members: string[];
};

type RegexReduction = {
  nfa: {
    statesStr: string;
    transitionsStr: string;
    startState: string;
    acceptStatesStr: string;
  };
  dfa: {
    statesStr: string;
    transitionsStr: string;
    startState: string;
    acceptStatesStr: string;
    stateMappings: RegexReductionState[];
  };
};

const EPSILON = 'ε';
const regexSpec = getProblemSpec('regex');

const buildRandomRegexExample = () => {
  const atoms = ['a', 'b', 'c'];
  const pieces = Array.from({ length: 3 + Math.floor(Math.random() * 3) }, () => atoms[Math.floor(Math.random() * atoms.length)]);
  const pattern = `${pieces[0]}(${pieces[1]}|${pieces[2]})*${pieces[pieces.length - 1]}`;
  const samples = ['ab', 'ac', 'abbc', 'acc', 'abc', 'bca', 'aaa', 'cab'];
  return {
    pattern,
    samplesText: samples.slice(0, 5 + Math.floor(Math.random() * 3)).join('\n'),
  };
};

const isRegexMeta = (char: string) => ['(', ')', '|', '*', '+', '?', '.', '[', ']', '{', '}', '^', '$'].includes(char);

const isAtomStart = (token: RegexToken) => token.type === 'literal' || token.type === 'epsilon' || token.type === 'lparen';

const isAtomEnd = (token: RegexToken) => token.type === 'literal' || token.type === 'epsilon' || token.type === 'rparen' || token.type === 'star';

const graphSymbol = (symbol: string) => {
  if (symbol === EPSILON) return EPSILON;
  if (symbol === ',') return '[comma]';
  if (symbol === ' ') return '[space]';
  return symbol;
};

const shortNameForIndex = (index: number) => {
  let value = index;
  let result = '';

  do {
    result = String.fromCharCode(65 + (value % 26)) + result;
    value = Math.floor(value / 26) - 1;
  } while (value >= 0);

  return result;
};

const tokenizeRegex = (pattern: string) => {
  const tokens: RegexToken[] = [];
  let previousToken: RegexToken | null = null;

  const pushToken = (token: RegexToken) => {
    if (previousToken && isAtomEnd(previousToken) && isAtomStart(token)) {
      tokens.push({ type: 'concat' });
    }

    tokens.push(token);
    previousToken = token;
  };

  for (let index = 0; index < pattern.length; index++) {
    const char = pattern[index];

    if (char === '\\') {
      if (index + 1 >= pattern.length) {
        throw new Error('Trailing escape character in the regular expression.');
      }

      pushToken({ type: 'literal', value: pattern[index + 1] });
      index++;
      continue;
    }

    if (char === EPSILON) {
      pushToken({ type: 'epsilon' });
      continue;
    }

    if (char === '(') {
      pushToken({ type: 'lparen' });
      continue;
    }

    if (char === ')') {
      pushToken({ type: 'rparen' });
      continue;
    }

    if (char === '|') {
      pushToken({ type: 'union' });
      continue;
    }

    if (char === '*') {
      pushToken({ type: 'star' });
      continue;
    }

    if (isRegexMeta(char)) {
      throw new Error(`Unsupported regex operator '${char}' for reductions. Use literals, grouping, alternation, star, and ε.`);
    }

    pushToken({ type: 'literal', value: char });
  }

  return tokens;
};

const toPostfix = (tokens: RegexToken[]) => {
  const output: RegexToken[] = [];
  const stack: RegexToken[] = [];
  const precedence: Record<'union' | 'concat', number> = { union: 1, concat: 2 };

  tokens.forEach(token => {
    if (token.type === 'literal' || token.type === 'epsilon') {
      output.push(token);
      return;
    }

    if (token.type === 'star') {
      output.push(token);
      return;
    }

    if (token.type === 'lparen') {
      stack.push(token);
      return;
    }

    if (token.type === 'rparen') {
      while (stack.length > 0 && stack[stack.length - 1].type !== 'lparen') {
        output.push(stack.pop()!);
      }

      if (stack.length === 0) {
        throw new Error('Mismatched parentheses in the regular expression.');
      }

      stack.pop();
      return;
    }

    while (stack.length > 0) {
      const top = stack[stack.length - 1];
      if (top.type === 'lparen') break;
      if ((top.type === 'union' || top.type === 'concat') && precedence[top.type] >= precedence[token.type]) {
        output.push(stack.pop()!);
      } else {
        break;
      }
    }

    stack.push(token);
  });

  while (stack.length > 0) {
    const token = stack.pop()!;
    if (token.type === 'lparen' || token.type === 'rparen') {
      throw new Error('Mismatched parentheses in the regular expression.');
    }
    output.push(token);
  }

  return output;
};

const cloneFragment = (fragment: ThompsonFragment): ThompsonFragment => ({
  start: fragment.start,
  accept: fragment.accept,
  states: new Set(fragment.states),
  transitions: [...fragment.transitions],
});

const combineFragments = (...fragments: ThompsonFragment[]) => {
  const states = new Set<string>();
  const transitions: Transition[] = [];

  fragments.forEach(fragment => {
    fragment.states.forEach(state => states.add(state));
    transitions.push(...fragment.transitions);
  });

  return { states, transitions };
};

const buildThompsonNfa = (postfixTokens: RegexToken[]) => {
  const nextState = (() => {
    let index = 0;
    return () => `q${index++}`;
  })();

  const makeFragment = (start: string, accept: string, transitions: Transition[]): ThompsonFragment => ({
    start,
    accept,
    states: new Set([start, accept]),
    transitions,
  });

  const epsilonFragment = () => {
    const start = nextState();
    const accept = nextState();
    return makeFragment(start, accept, [{ source: start, symbol: EPSILON, target: accept }]);
  };

  const stack: ThompsonFragment[] = [];

  if (postfixTokens.length === 0) {
    return epsilonFragment();
  }

  postfixTokens.forEach(token => {
    if (token.type === 'literal') {
      const start = nextState();
      const accept = nextState();
      stack.push(makeFragment(start, accept, [{ source: start, symbol: token.value, target: accept }]));
      return;
    }

    if (token.type === 'epsilon') {
      stack.push(epsilonFragment());
      return;
    }

    if (token.type === 'concat') {
      if (stack.length < 2) {
        throw new Error('Concatenation needs two expressions.');
      }

      const right = stack.pop()!;
      const left = stack.pop()!;
      const merged = combineFragments(left, right);
      const transitions = [
        ...merged.transitions,
        { source: left.accept, symbol: EPSILON, target: right.start },
      ];

      stack.push({
        start: left.start,
        accept: right.accept,
        states: merged.states,
        transitions,
      });
      return;
    }

    if (token.type === 'union') {
      if (stack.length < 2) {
        throw new Error('Alternation needs two expressions.');
      }

      const right = stack.pop()!;
      const left = stack.pop()!;
      const start = nextState();
      const accept = nextState();
      const merged = combineFragments(left, right);

      const transitions = [
        ...merged.transitions,
        { source: start, symbol: EPSILON, target: left.start },
        { source: start, symbol: EPSILON, target: right.start },
        { source: left.accept, symbol: EPSILON, target: accept },
        { source: right.accept, symbol: EPSILON, target: accept },
      ];

      stack.push({
        start,
        accept,
        states: new Set([start, accept, ...merged.states]),
        transitions,
      });
      return;
    }

    if (token.type === 'star') {
      if (stack.length < 1) {
        throw new Error('Kleene star needs one expression.');
      }

      const fragment = stack.pop()!;
      const start = nextState();
      const accept = nextState();
      const merged = cloneFragment(fragment);

      const transitions = [
        ...merged.transitions,
        { source: start, symbol: EPSILON, target: fragment.start },
        { source: start, symbol: EPSILON, target: accept },
        { source: fragment.accept, symbol: EPSILON, target: fragment.start },
        { source: fragment.accept, symbol: EPSILON, target: accept },
      ];

      stack.push({
        start,
        accept,
        states: new Set([start, accept, ...merged.states]),
        transitions,
      });
    }
  });

  if (stack.length !== 1) {
    throw new Error('The regular expression could not be reduced to a single automaton fragment.');
  }

  return stack[0];
};

const formatSetKey = (set: Set<string>) => {
  const ordered = Array.from(set).sort();
  return ordered.length > 0 ? ordered.join('|') : '∅';
};

const epsilonClosure = (transitionMap: Record<string, Record<string, string[]>>, seedStates: Iterable<string>) => {
  const closure = new Set<string>();
  const queue: string[] = [];

  for (const state of seedStates) {
    if (!closure.has(state)) {
      closure.add(state);
      queue.push(state);
    }
  }

  while (queue.length > 0) {
    const state = queue.shift()!;
    (transitionMap[state]?.[EPSILON] ?? []).forEach(target => {
      if (!closure.has(target)) {
        closure.add(target);
        queue.push(target);
      }
    });
  }

  return closure;
};

const move = (transitionMap: Record<string, Record<string, string[]>>, sourceStates: Iterable<string>, symbol: string) => {
  const targets = new Set<string>();
  for (const state of sourceStates) {
    (transitionMap[state]?.[symbol] ?? []).forEach(target => targets.add(target));
  }
  return targets;
};

const buildRegexReduction = (pattern: string): RegexReduction => {
  const tokens = tokenizeRegex(pattern);
  const postfix = toPostfix(tokens);
  const nfa = buildThompsonNfa(postfix);

  const transitionMap = nfa.transitions.reduce((acc, transition) => {
    if (!acc[transition.source]) acc[transition.source] = {};
    if (!acc[transition.source][transition.symbol]) acc[transition.source][transition.symbol] = [];
    acc[transition.source][transition.symbol].push(transition.target);
    return acc;
  }, {} as Record<string, Record<string, string[]>>);

  const alphabet = Array.from(new Set(nfa.transitions.map(transition => transition.symbol).filter(symbol => symbol !== EPSILON)));

  const startClosure = epsilonClosure(transitionMap, [nfa.start]);
  const subsetStates = new Map<string, Set<string>>();
  const subsetNames = new Map<string, string>();
  const subsetRows = new Map<string, Record<string, string>>();
  const queue: string[] = [];

  const enqueueState = (set: Set<string>) => {
    const key = formatSetKey(set);
    if (!subsetStates.has(key)) {
      subsetStates.set(key, set);
      subsetNames.set(key, shortNameForIndex(subsetNames.size));
      queue.push(key);
    }
    return key;
  };

  enqueueState(startClosure);

  while (queue.length > 0) {
    const key = queue.shift()!;
    const stateSet = subsetStates.get(key)!;
    const row = subsetRows.get(key) ?? {};
    subsetRows.set(key, row);

    alphabet.forEach(symbol => {
      const nextClosure = epsilonClosure(transitionMap, move(transitionMap, stateSet, symbol));
      const nextKey = enqueueState(nextClosure);
      row[symbol] = nextKey;
    });
  }

  const dfaStates = Array.from(subsetStates.entries()).map(([key, members]) => ({
    key,
    name: subsetNames.get(key)!,
    members: Array.from(members).sort(),
  }));

  const dfaAcceptStates = dfaStates.filter(state => state.members.includes(nfa.accept)).map(state => state.name);
  const dfaTransitions = Array.from(subsetRows.entries()).flatMap(([key, row]) => {
    const sourceName = subsetNames.get(key)!;
    return Object.entries(row).map(([symbol, targetKey]) => `${sourceName},${graphSymbol(symbol)}->${subsetNames.get(targetKey)!}`);
  });

  return {
    nfa: {
      statesStr: Array.from(nfa.states).sort().join(', '),
      transitionsStr: nfa.transitions.map(transition => `${transition.source},${graphSymbol(transition.symbol)}->${transition.target}`).join('\n'),
      startState: nfa.start,
      acceptStatesStr: nfa.accept,
    },
    dfa: {
      statesStr: dfaStates.map(state => state.name).join(', '),
      transitionsStr: dfaTransitions.join('\n'),
      startState: subsetNames.get(formatSetKey(startClosure))!,
      acceptStatesStr: dfaAcceptStates.join(', '),
      stateMappings: dfaStates.map(state => ({
        name: state.name,
        members: state.members,
      })),
    },
  };
};

const RegexSolver = () => {
  const [pattern, setPattern] = useState('a(b|c)*');
  const [samplesText, setSamplesText] = useState('ab\nac\na\nabb\naaa\naccc');
  const [showFaReduction, setShowFaReduction] = useState(false);
  const [selectedSample, setSelectedSample] = useState<string | null>(null);
  const [enableDfaAnimation, setEnableDfaAnimation] = useState(false);
  const patternInputSpec = regexSpec?.inputs.find(input => input.key === 'pattern');
  const samplesInputSpec = regexSpec?.inputs.find(input => input.key === 'samples');

  const handleRandomExample = () => {
    const example = buildRandomRegexExample();
    setPattern(example.pattern);
    setSamplesText(example.samplesText);
  };

  const result = useMemo(() => {
    let regex: RegExp;
    try {
      regex = new RegExp(`^${pattern}$`);
    } catch (error) {
      return {
        error: `Invalid regular expression: ${(error as Error).message}`,
        samples: [] as string[],
        matches: [] as { sample: string; accepted: boolean; groups: string[] }[],
        reduction: null as RegexReduction | null,
        reductionError: null as string | null,
      };
    }

    const samples = samplesText.split('\n').map(line => line.trim()).filter(Boolean);
    const matches = samples.map(sample => {
      const found = regex.exec(sample);
      return {
        sample,
        accepted: Boolean(found),
        groups: found ? Array.from(found).filter(Boolean) : [],
      };
    });

    try {
      return { error: null as string | null, samples, matches, reduction: buildRegexReduction(pattern), reductionError: null as string | null };
    } catch (error) {
      return {
        error: null as string | null,
        samples,
        matches,
        reduction: null as RegexReduction | null,
        reductionError: (error as Error).message,
      };
    }
  }, [pattern, samplesText]);

  // Selected sample defaults to first sample when available
  useEffect(() => {
    if (!selectedSample && result.matches.length > 0) setSelectedSample(result.matches[0].sample);
  }, [result.matches, selectedSample]);

  // Helpers to parse transitions strings
  const parseTransitions = (transitionsStr: string) => {
    return transitionsStr.split('\n').map(line => line.trim()).filter(Boolean).map(line => {
      const [left, target] = line.split('->').map(s => s.trim());
      const [source, rawSymbol] = left.split(',').map(s => s.trim());
      return { source, symbol: rawSymbol, target };
    });
  };

  const simulateNfa = (input: string) => {
    if (!result.reduction) return null;
    const transitions = parseTransitions(result.reduction.nfa.transitionsStr);
    const transitionMap: Record<string, Record<string, string[]>> = {};
    transitions.forEach(t => {
      if (!transitionMap[t.source]) transitionMap[t.source] = {};
      if (!transitionMap[t.source][t.symbol]) transitionMap[t.source][t.symbol] = [];
      transitionMap[t.source][t.symbol].push(t.target);
    });

    const inputSymbols = input === '' ? [EPSILON] : input.split('');

    const getEpsilonClosure = (seeds: Iterable<string>) => {
      const closure = new Set<string>();
      const q: string[] = [];
      for (const s of seeds) { closure.add(s); q.push(s); }
      while (q.length) {
        const s = q.shift()!;
        (transitionMap[s]?.[EPSILON] ?? []).forEach(t => {
          if (!closure.has(t)) { closure.add(t); q.push(t); }
        });
      }
      return Array.from(closure);
    };

    let activePaths: string[][] = [getEpsilonClosure([result.reduction.nfa.startState])];
    const frames: any[] = [];
    // start frame
    frames.push({
      activePath: [],
      reachedNodes: Array.from(new Set(activePaths.flat())),
      terminalNodes: [],
      stepLabel: `Start at ${result.reduction.nfa.startState}`,
    });

    for (let i = 0; i < inputSymbols.length; i++) {
      const sym = inputSymbols[i];
      const nextPaths: string[][] = [];
      activePaths.forEach(path => {
        const leaf = path[path.length - 1];
        const targets = transitionMap[leaf]?.[sym] ?? [];
        if (targets.length === 0) {
          nextPaths.push([...path, 'garbage']);
        } else {
          targets.forEach(t => {
            const closure = getEpsilonClosure([t]);
            const newPath = [...path, ...closure];
            nextPaths.push(newPath);
          });
        }
      });

      const frameEdges: { source: string; target: string }[] = [];
      nextPaths.forEach(p => {
        for (let k = 0; k < p.length - 1; k++) frameEdges.push({ source: p[k], target: p[k + 1] });
      });

      // accumulate edges and reached nodes so the visualization shows full path so far
      const cumulativeIndexStart = frames.length === 0 ? 0 : 0;
      if (!('cumulativeEdges' in (frames as any))) {
        // not stored on frames object; use local accumulators
      }
      // store cumulative edges/nodes across steps
      // initialize accumulators on first iteration
      if (i === 0) {
        // create accumulators outside loop via closure variables
      }
      // (we'll maintain arrays above) -- implement below by building cumulative arrays
      // Build cumulative edges and reached nodes
      // Using persistent arrays declared above would be better; for simplicity, recompute cumulative from previous frames
      const prevEdges = frames.length > 0 ? (frames[frames.length - 1].activePath ?? []) : [];
      const nextEdges = [...prevEdges, ...frameEdges];
      const prevReached = frames.length > 0 ? (frames[frames.length - 1].reachedNodes ?? []) : [];
      const nextReached = Array.from(new Set([...prevReached, ...nextPaths.flat()]));

      frames.push({
        activePath: nextEdges,
        reachedNodes: nextReached,
        terminalNodes: [],
        stepLabel: i === 0 ? `Start, ${sym}` : `${sym}`,
      });

      activePaths = nextPaths;
    }

    // final terminal nodes
    const acceptState = result.reduction.nfa.acceptStatesStr;
    const finalEndpoints = Array.from(new Set(activePaths.map(p => p[p.length - 1])));
    const terminalNodesMap = new Map<string, { id: string; type: 'accept' | 'reject' | 'garbage_end' }>();

    finalEndpoints.forEach(id => {
      if (id === 'garbage') {
        terminalNodesMap.set(id, { id, type: 'garbage_end' });
      } else if (id === acceptState) {
        terminalNodesMap.set(id, { id, type: 'accept' });
      } else {
        // if any path contains the accept state, prefer marking accept
        const anyPathHasAccept = activePaths.some(p => p.includes(acceptState));
        if (anyPathHasAccept) {
          terminalNodesMap.set(acceptState, { id: acceptState, type: 'accept' });
        }
        // mark this endpoint as reject unless it's the accept state
        if (!terminalNodesMap.has(id)) terminalNodesMap.set(id, { id, type: 'reject' });
      }
    });

    // Ensure accept state is present if any reached path included it
    const reached = new Set(activePaths.flat());
    if (reached.has(acceptState)) terminalNodesMap.set(acceptState, { id: acceptState, type: 'accept' });

    const terminalNodes = Array.from(terminalNodesMap.values());
    if (frames.length) frames[frames.length - 1].terminalNodes = terminalNodes;

    return { frames, final: { activePath: frames[frames.length - 1].activePath, reachedNodes: frames[frames.length - 1].reachedNodes, terminalNodes } };
  };

  const simulateDfa = (input: string) => {
    if (!result.reduction) return null;
    const transitions = parseTransitions(result.reduction.dfa.transitionsStr);
    const transitionMap: Record<string, Record<string, string>> = {};
    transitions.forEach(t => {
      if (!transitionMap[t.source]) transitionMap[t.source] = {};
      transitionMap[t.source][t.symbol] = t.target;
    });

    const symbols = input === '' ? [EPSILON] : input.split('').map(s => graphSymbol(s));
    const frames: any[] = [];
    let current = result.reduction.dfa.startState;
    frames.push({ activePath: [], reachedNodes: [current], terminalNodes: [], stepLabel: `Start at ${current}` });

    for (let i = 0; i < symbols.length; i++) {
      const sym = symbols[i];
      const next = transitionMap[current]?.[sym] ?? 'garbage';
      const prevEdges = frames.length > 0 ? (frames[frames.length - 1].activePath ?? []) : [];
      const prevReached = frames.length > 0 ? (frames[frames.length - 1].reachedNodes ?? []) : [];
      const nextEdges = [...prevEdges, { source: current, target: next }];
      const nextReached = Array.from(new Set([...prevReached, current, next]));
      frames.push({ activePath: nextEdges, reachedNodes: nextReached, terminalNodes: [], stepLabel: i === 0 ? `Start, ${sym}` : `${sym}` });
      current = next;
    }

    const finalAccept = result.reduction.dfa.acceptStatesStr.split(',').map(s => s.trim()).includes(current);
    const terminalNodes = [{ id: current, type: current === 'garbage' ? 'garbage_end' : (finalAccept ? 'accept' : 'reject') }] as { id: string; type: 'accept' | 'reject' | 'garbage_end' }[];
    if (frames.length) frames[frames.length - 1].terminalNodes = terminalNodes;

    return { frames, final: { activePath: frames[frames.length - 1].activePath, reachedNodes: frames[frames.length - 1].reachedNodes, terminalNodes } };
  };

  // Build animation players (DFA only)
  const dfaSim = selectedSample !== null ? simulateDfa(selectedSample) : null;
  const dfaAnimation = useAnimationPlayer(dfaSim?.frames?.length ?? 0);
  useEffect(() => { dfaAnimation.reset(); }, [dfaSim?.frames?.length]);

  return (
    <ProblemWorkspaceLayout
      leftPanel={
        <>
          <ProblemInputCard
            inputSpec={patternInputSpec}
            fallbackLabel={regexSpec?.name ?? 'Regular Expression'}
            value={pattern}
            onChange={setPattern}
            helperText="Anchored automatically with ^ and $. Reductions support literals, grouping, alternation, star, and ε."
            supportingText={regexSpec?.details?.summary ?? regexSpec?.description ?? 'Match sample strings and visualize the equivalent DFA.'}
          />
          <ProblemInputCard
            inputSpec={samplesInputSpec}
            fallbackLabel="Sample Strings"
            value={samplesText}
            onChange={setSamplesText}
            helperText="One sample per line."
            multiline
            rows={9}
          />
          <Button variant="contained" onClick={handleRandomExample} sx={{ alignSelf: 'flex-start', fontWeight: 'bold' }}>
            Random Example
          </Button>
        </>
      }
      rightPanel={
        <>
          {result.error ? (
            <Paper elevation={0} sx={{ p: 3, borderRadius: 3, border: '1px solid', borderColor: 'error.main', bgcolor: 'rgba(211, 47, 47, 0.1)' }}>
              <Typography variant="h5" color="error" sx={{ fontWeight: 'bold' }}>Configuration Error</Typography>
              <Typography variant="body1" color="text.primary" sx={{ mt: 1 }}>{result.error}</Typography>
            </Paper>
          ) : (
            <Paper elevation={0} sx={{ p: 3, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
              <ProblemMetadataHeader
                spec={regexSpec}
                fallbackTitle="Regular Expression Summary"
                fallbackDescription="This page tests strings against the chosen expression and can optionally show a Thompson-style NFA and its equivalent DFA for supported syntax."
                showLearningGoals
                showExamples
                showNotes
                showComplexity
              />
              <Grid container spacing={2} sx={{ mt: 1 }}>
                <Grid xs={6} sm={3}><Paper sx={{ p: 2, bgcolor: 'grey.900' }}><Typography variant="caption" color="text.secondary">Samples</Typography><Typography variant="h6" color="primary.main">{result.matches.length}</Typography></Paper></Grid>
                <Grid xs={6} sm={3}><Paper sx={{ p: 2, bgcolor: 'grey.900' }}><Typography variant="caption" color="text.secondary">Accepted</Typography><Typography variant="h6" color="#4caf50">{result.matches.filter(match => match.accepted).length}</Typography></Paper></Grid>
                <Grid xs={6} sm={3}><Paper sx={{ p: 2, bgcolor: 'grey.900' }}><Typography variant="caption" color="text.secondary">Rejected</Typography><Typography variant="h6" color="#f44336">{result.matches.filter(match => !match.accepted).length}</Typography></Paper></Grid>
                <Grid xs={6} sm={3}><Paper sx={{ p: 2, bgcolor: 'grey.900' }}><Typography variant="caption" color="text.secondary">Pattern</Typography><Typography variant="h6" color="#42a5f5">OK</Typography></Paper></Grid>
              </Grid>
            </Paper>
          )}

          {!result.error && (
            <Paper elevation={0} sx={{ flexGrow: 1, p: 3, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper', display: 'flex', flexDirection: 'column', minHeight: 0 }}>
              <Typography variant="h5" color="primary.main" gutterBottom sx={{ fontWeight: 'bold' }}>Match Results</Typography>
              <Box sx={{ display: 'grid', gap: 1.25, maxHeight: 260, overflowY: 'auto' }}>
                {result.matches.map(match => (
                  <Paper
                    key={match.sample}
                    onClick={() => setSelectedSample(match.sample)}
                    sx={{
                      p: 1.5,
                      cursor: 'pointer',
                      bgcolor: selectedSample === match.sample ? 'rgba(33,150,243,0.08)' : (match.accepted ? 'rgba(76,175,80,0.12)' : 'rgba(244,67,54,0.12)'),
                      border: '1px solid',
                      borderColor: selectedSample === match.sample ? '#2196f3' : (match.accepted ? '#4caf50' : '#f44336')
                    }}
                  >
                    <Typography variant="body2" sx={{ fontWeight: 'bold', color: match.accepted ? '#4caf50' : '#f44336' }}>{match.sample}</Typography>
                    <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block' }}>
                      {match.accepted ? `Accepted${match.groups.length > 0 ? ` via ${match.groups.join(' | ')}` : ''}` : 'Rejected'}
                    </Typography>
                  </Paper>
                ))}
              </Box>
            </Paper>
          )}

          {!result.error && (
            <Paper elevation={0} sx={{ p: 2.5, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
              <Typography variant="h6" color="primary.main" gutterBottom sx={{ fontWeight: 'bold' }}>Conversions</Typography>
              <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                <FormControlLabel
                  control={<Checkbox checked={showFaReduction} onChange={(e) => setShowFaReduction(e.target.checked)} />}
                  label="Show DFA Conversion"
                />
              </Box>
            </Paper>
          )}

          {!result.error && showFaReduction && (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3, flexGrow: 1, minHeight: 0 }}>
                {result.reductionError ? (
                <Paper elevation={0} sx={{ p: 3, borderRadius: 3, border: '1px solid', borderColor: 'warning.main', bgcolor: 'rgba(237, 108, 2, 0.1)' }}>
                  <Typography variant="h6" color="warning.main" sx={{ fontWeight: 'bold' }}>Conversion unavailable</Typography>
                  <Typography variant="body2" color="text.primary" sx={{ mt: 1 }}>
                    {result.reductionError}
                  </Typography>
                  <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                    Conversions currently support literals, grouping, alternation, Kleene star, escaped characters, and ε.
                  </Typography>
                </Paper>
                  ) : result.reduction && (
                <>
                  {showFaReduction && (
                    <Paper elevation={0} sx={{ flexGrow: 1, p: 3, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper', display: 'flex', flexDirection: 'column', minHeight: 0 }}>
                      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2, mb: 1 }}>
                        <div>
                          <Typography variant="h5" color="primary.main" gutterBottom sx={{ fontWeight: 'bold' }}>Equivalent DFA</Typography>
                          <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>Subset construction applied to the generated NFA.</Typography>
                        </div>
                        <FormControlLabel control={<Checkbox checked={enableDfaAnimation} onChange={(e) => setEnableDfaAnimation(e.target.checked)} />} label="Enable animations" />
                      </Box>
                      {enableDfaAnimation && dfaSim && (
                        <Box sx={{ mb: 0.5 }}>
                          <AnimationControlsUI animation={dfaAnimation} label="DFA Conversion" compact />
                          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1, px: 1 }}>
                            {dfaSim.frames[dfaAnimation.currentStep]?.stepLabel}
                          </Typography>
                        </Box>
                      )}
                      {enableDfaAnimation && dfaSim ? (
                            <Box sx={{ flexGrow: 1, minHeight: 200, position: 'relative', border: '2px dashed', borderColor: 'divider', borderRadius: 2, bgcolor: 'grey.900', overflow: 'hidden', mt: 2 }}>
                            <Box sx={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, p: 2 }}>
                              <DFAGraph
                                statesStr={result.reduction.dfa.statesStr}
                                transitionsStr={result.reduction.dfa.transitionsStr}
                                startState={result.reduction.dfa.startState}
                                acceptStatesStr={result.reduction.dfa.acceptStatesStr}
                                nodeSizingMode="default"
                                activePath={dfaSim.frames[dfaAnimation.currentStep]?.activePath}
                                reachedNodes={dfaSim.frames[dfaAnimation.currentStep]?.reachedNodes}
                                terminalNodes={dfaSim.frames[dfaAnimation.currentStep]?.terminalNodes}
                              />
                            </Box>
                        </Box>
                      ) : (
                            <Box sx={{ flexGrow: 1, minHeight: 200, position: 'relative', border: '2px dashed', borderColor: 'divider', borderRadius: 2, bgcolor: 'grey.900', overflow: 'hidden', mt: 2 }}>
                            <Box sx={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, p: 2 }}>
                              <DFAGraph
                                statesStr={result.reduction.dfa.statesStr}
                                transitionsStr={result.reduction.dfa.transitionsStr}
                                startState={result.reduction.dfa.startState}
                                acceptStatesStr={result.reduction.dfa.acceptStatesStr}
                                nodeSizingMode="default"
                                activePath={dfaSim?.final.activePath}
                                reachedNodes={dfaSim?.final.reachedNodes}
                                terminalNodes={dfaSim?.final.terminalNodes}
                              />
                            </Box>
                        </Box>
                      )}
                    </Paper>
                  )}
                </>
              )}
            </Box>
          )}
        </>
      }
    />
  );
};

export default RegexSolver;
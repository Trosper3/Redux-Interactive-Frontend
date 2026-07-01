import React, { Suspense, useEffect, useMemo, useState } from 'react';
import { Alert, Box, Button, Card, CardContent, Chip, Divider, FormControlLabel, Paper, Stack, Switch, TextField, Typography } from '@mui/material';
import type { StandardStepFrame, VisualizationType } from '../problemData/problemSpec';
import { getCanvasComponent } from './canvas/canvasRegistry';

type ExerciseId = 'logic-painter' | 'dfa-architect' | 'greedy-thief';

type ValidationResult = {
  success: boolean;
  message: string;
  hint?: string | null;
  session_id: string;
  exercise_id: string;
  attempts: number;
  locked_elements: string[];
  comparison: Record<string, unknown>;
  timeline: StandardStepFrame[];
  state: Record<string, unknown>;
};

type ExerciseDefinition = {
  id: ExerciseId;
  title: string;
  concept: string;
  description: string;
  visualizationType: VisualizationType;
};

type DoorAnswer = 'open' | 'shut';

type DoorPolicy = {
  noPeople: DoorAnswer;
  singleSide: DoorAnswer;
  bothSides: DoorAnswer;
};

type DoorInputKey = 'none' | 'left' | 'right' | 'both';

const exercises: ExerciseDefinition[] = [
  {
    id: 'logic-painter',
    title: 'The Logic Painter',
    concept: 'P vs. NP',
    description: 'Color a graph with a limited palette and see whether the session stays conflict-free.',
    visualizationType: 'graphBuilder',
  },
  {
    id: 'dfa-architect',
    title: 'DFA Architect',
    concept: 'State Machines',
    description: 'Build an automatic door DFA from simple open-or-shut answers.',
    visualizationType: 'automaton',
  },
  {
    id: 'greedy-thief',
    title: 'The Greedy Thief',
    concept: 'Greedy vs. Optimal',
    description: 'Pick items for the bag and compare your choice against the optimal knapsack value.',
    visualizationType: 'dpgrid',
  },
];

const logicNodes = ['A', 'B', 'C', 'D'];
const logicEdges = [
  { source: 'A', target: 'B' },
  { source: 'B', target: 'C' },
  { source: 'C', target: 'D' },
  { source: 'D', target: 'A' },
];
const logicPalette = ['#e53935', '#8e24aa', '#1e88e5'];

const defaultDoorPolicy: DoorPolicy = {
  noPeople: 'shut',
  singleSide: 'open',
  bothSides: 'open',
};

const doorQuestions = [
  {
    id: 'single-side',
    question: 'One person is on a side of your door, but not on the other side?',
    helper: 'This covers either the left side or the right side.',
    field: 'singleSide' as const,
  },
  {
    id: 'both-sides',
    question: 'Two people are on either side of the door at the same time?',
    helper: 'Both sides are occupied at once.',
    field: 'bothSides' as const,
  },
  {
    id: 'no-people',
    question: 'No people are on the sides of the door?',
    helper: 'Nobody is standing near the door.',
    field: 'noPeople' as const,
  },
];

const doorTraceInputs: Array<{ key: DoorInputKey; label: string; sequence: DoorInputKey[] }> = [
  { key: 'none', label: 'No people', sequence: ['none'] },
  { key: 'left', label: 'One person left', sequence: ['left'] },
  { key: 'right', label: 'One person right', sequence: ['right'] },
  { key: 'both', label: 'Both sides', sequence: ['both'] },
];

const doorStates = ['Closed', 'Open'];
const doorLabelToPolicyKey: Record<DoorInputKey, keyof DoorPolicy> = {
  none: 'noPeople',
  left: 'singleSide',
  right: 'singleSide',
  both: 'bothSides',
};

const doorAnswerToState = (answer: DoorAnswer) => (answer === 'open' ? 'Open' : 'Closed');

const buildDoorTransitions = (policy: DoorPolicy) => doorStates.flatMap(source => (
  doorTraceInputs.map(input => ({
    source,
    target: doorAnswerToState(policy[doorLabelToPolicyKey[input.key]]),
    label: input.key,
  }))
));

const buildDoorTransitionText = (policy: DoorPolicy) => buildDoorTransitions(policy).map(edge => `${edge.source},${edge.label}->${edge.target}`).join('\n');

const buildDoorTraceFrames = (policy: DoorPolicy, sequence: DoorInputKey[]): StandardStepFrame[] => {
  const transitionLookup = new Map<string, Map<string, string>>();
  const doorTransitions = buildDoorTransitions(policy);
  doorTransitions.forEach(edge => {
    if (!transitionLookup.has(edge.source)) {
      transitionLookup.set(edge.source, new Map());
    }
    transitionLookup.get(edge.source)!.set(edge.label, edge.target);
  });

  const frames: StandardStepFrame[] = [];
  let currentState = 'Closed';
  let allActiveEdges: Array<{ source: string; target: string; label: string }> = [];

  frames.push({
    action: 'Start at Closed',
    state: {
      nodes: doorStates,
      edges: doorTransitions,
      activeNodes: [currentState],
      activeEdges: [],
      allActiveEdges: [],
      acceptStates: ['Open'],
      startState: 'Closed',
      isTerminal: false,
      isAccepted: false,
      message: 'The door starts closed.',
    },
  });

  sequence.forEach(symbol => {
    const nextState = transitionLookup.get(currentState)?.get(symbol) ?? '__missing__';
    const activeEdge = nextState === '__missing__' ? [] : [{ source: currentState, target: nextState, label: symbol }];
    allActiveEdges = [...allActiveEdges, ...activeEdge];

    frames.push({
      action: `Read '${symbol}'`,
      state: {
        nodes: doorStates,
        edges: doorTransitions,
        activeNodes: nextState === '__missing__' ? [] : [nextState],
        activeEdges: activeEdge,
        allActiveEdges: [...allActiveEdges],
        acceptStates: ['Open'],
        startState: 'Closed',
        isTerminal: false,
        isAccepted: false,
        message: nextState === 'Open' ? 'The door opens.' : (nextState === 'Closed' ? 'The door closes.' : 'No transition exists for that situation.'),
      },
    });

    if (nextState === '__missing__') {
      return;
    }
    currentState = nextState;
  });

  frames.push({
    action: `Execution complete — ${currentState === 'Open' ? 'OPEN' : 'CLOSED'}`,
    state: {
      nodes: doorStates,
      edges: doorTransitions,
      activeNodes: [currentState],
      activeEdges: [],
      allActiveEdges,
      acceptStates: ['Open'],
      startState: 'Closed',
      acceptedEndpointStates: currentState === 'Open' ? [currentState] : [],
      rejectedEndpointStates: currentState === 'Open' ? [] : [currentState],
      isTerminal: true,
      isAccepted: currentState === 'Open',
      message: currentState === 'Open' ? 'The door opens.' : 'The door stays closed.',
    },
  });

  return frames;
};

const knapsackItems = [
  { name: 'Tablet', weight: 4, value: 10 },
  { name: 'Camera', weight: 3, value: 9 },
  { name: 'Snack Box', weight: 2, value: 6 },
  { name: 'Notebook', weight: 2, value: 5 },
];

const buildKnapsackPreviewFrame = (selected: string[], bestValue: number, packedWeight: number, capacity = 10): StandardStepFrame => {
  const rows = [
    {
      item: 'Base',
      ...Object.fromEntries(Array.from({ length: capacity + 1 }, (_, index) => [`cap${index}`, 0])),
    },
  ];

  return {
    action: 'Student selected knapsack items',
    state: {
      rows,
      dp_table: rows.map(() => Array.from({ length: capacity + 1 }, () => 0)),
      decision_matrix: rows.map(() => Array.from({ length: capacity + 1 }, () => false)),
      active_pointer: [0, 0],
      selected_items: selected.map(name => knapsackItems.find(item => item.name === name)).filter(Boolean),
      best_value: bestValue,
      packed_weight: packedWeight,
      capacity,
      isTerminal: false,
      isAccepted: false,
    },
  };
};

const postExercise = async (exerciseId: ExerciseId, sessionId: string | null, payload: Record<string, unknown>): Promise<ValidationResult> => {
  const response = await fetch('http://localhost:8001/api/exercise', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ exercise_id: exerciseId, session_id: sessionId, action: 'submit', payload }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(errorText || `Failed to validate ${exerciseId}`);
  }

  return response.json();
};

const parseDfaTransitions = (text: string) => {
  const transitions: Array<{ source: string; target: string; label: string }> = [];
  text.split('\n').map(line => line.trim()).filter(Boolean).forEach(line => {
    if (!line.includes('->') || !line.includes(',')) return;
    const arrowIndex = line.indexOf('->');
    const left = line.slice(0, arrowIndex);
    const target = line.slice(arrowIndex + 2).trim();
    const commaIndex = left.indexOf(',');
    const sourceName = left.slice(0, commaIndex).trim();
    const labelName = left.slice(commaIndex + 1).trim();
    if (sourceName && labelName && target) {
      transitions.push({ source: sourceName, target, label: labelName });
    }
  });
  return transitions;
};

const K12ExerciseHub: React.FC = () => {
  const [activeExerciseId, setActiveExerciseId] = useState<ExerciseId>('logic-painter');
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [validation, setValidation] = useState<ValidationResult | null>(null);
  const [activeColor, setActiveColor] = useState(0);
  const [logicColoring, setLogicColoring] = useState<Record<string, number>>({});
  const [doorPolicy, setDoorPolicy] = useState<DoorPolicy>(defaultDoorPolicy);
  const [selectedDoorTrace, setSelectedDoorTrace] = useState<DoorInputKey>('none');
  const [traceStepIndex, setTraceStepIndex] = useState(0);
  const [knapsackSelected, setKnapsackSelected] = useState<string[]>(['Camera']);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showTimelines, setShowTimelines] = useState(true);

  const activeExercise = exercises.find(exercise => exercise.id === activeExerciseId) ?? exercises[0];
  const CanvasComponent = getCanvasComponent(activeExercise.visualizationType);
  const selectedDoorTraceInput = doorTraceInputs.find(trace => trace.key === selectedDoorTrace) ?? doorTraceInputs[0];
  const localDoorTraceFrames = useMemo(() => buildDoorTraceFrames(doorPolicy, selectedDoorTraceInput.sequence), [doorPolicy, selectedDoorTraceInput.sequence]);

  const submitExercise = async (exerciseId: ExerciseId, payload: Record<string, unknown>) => {
    setIsSubmitting(true);
    try {
      const result = await postExercise(exerciseId, sessionId, payload);
      setSessionId(result.session_id);
      setValidation(result);
      setTraceStepIndex(0);
      return result;
    } finally {
      setIsSubmitting(false);
    }
  };

  const renderExerciseCanvas = useMemo<StandardStepFrame | null>(() => {
    if (activeExerciseId === 'logic-painter') {
      return {
        action: 'Student colored graph nodes',
        metrics: { paletteSize: logicPalette.length, selectedColor: activeColor },
        state: {
          nodes: logicNodes,
          edges: logicEdges,
          coloring: logicColoring,
          colorPalette: logicPalette,
          colorCount: logicPalette.length,
          lockedNodes: validation?.locked_elements ?? [],
          message: validation?.message ?? 'Click a node after choosing a color.',
          isTerminal: Boolean(validation?.success),
          isAccepted: Boolean(validation?.success),
        },
      };
    }

    if (activeExerciseId === 'dfa-architect') {
      const timelineFrame = validation?.timeline?.[traceStepIndex] ?? localDoorTraceFrames[traceStepIndex] ?? localDoorTraceFrames[0] ?? null;
      const frameState = (timelineFrame?.state ?? {}) as Record<string, unknown>;
      return {
        action: 'Door scenario trace',
        state: {
          nodes: doorStates,
          edges: buildDoorTransitions(doorPolicy),
          startState: 'Closed',
          acceptStates: ['Open'],
          activeNodes: Array.isArray(frameState.activeNodes) ? frameState.activeNodes : ['Closed'],
          activeEdges: Array.isArray(frameState.activeEdges) ? frameState.activeEdges : [],
          allActiveEdges: Array.isArray(frameState.allActiveEdges) ? frameState.allActiveEdges : [],
          lockedStates: validation?.locked_elements ?? [],
          message: typeof frameState.message === 'string' ? frameState.message : (validation?.message ?? selectedDoorTraceInput.label),
          isTerminal: Boolean(frameState.isTerminal),
          isAccepted: Boolean(frameState.isAccepted),
          acceptedEndpointStates: Array.isArray(frameState.acceptedEndpointStates) ? frameState.acceptedEndpointStates : [],
          rejectedEndpointStates: Array.isArray(frameState.rejectedEndpointStates) ? frameState.rejectedEndpointStates : [],
        },
      };
    }

    const timeline = validation?.timeline ?? [];
    const lastFrame = timeline[timeline.length - 1];

    return lastFrame ?? {
      ...buildKnapsackPreviewFrame(
        knapsackSelected,
        Number(validation?.comparison?.optimal_value ?? 0),
        Number(validation?.comparison?.student_weight ?? 0),
        Number(validation?.comparison?.capacity ?? 10)
      ),
    };
  }, [activeColor, activeExerciseId, doorPolicy, localDoorTraceFrames, logicColoring, sessionId, traceStepIndex, validation, knapsackSelected, selectedDoorTraceInput.label]);

  const handleLogicNodeClick = async (node: string) => {
    const nextColoring = { ...logicColoring, [node]: activeColor };
    setLogicColoring(nextColoring);
    await submitExercise('logic-painter', {
      vertices: logicNodes,
      edges: logicEdges,
      coloring: nextColoring,
      color_limit: logicPalette.length,
      palette: logicPalette,
      action: `color_${node}`,
    });
  };

  const submitDoorPolicy = async (nextPolicy: DoorPolicy, traceKey: DoorInputKey) => {
    setTraceStepIndex(0);
    const traceInput = doorTraceInputs.find(input => input.key === traceKey) ?? doorTraceInputs[0];
    await submitExercise('dfa-architect', {
      states: doorStates.join(', '),
      acceptStates: 'Open',
      startState: 'Closed',
      transitions: buildDoorTransitionText(nextPolicy),
      target_language: 'door_user_defined',
      door_policy: nextPolicy,
      samples: doorTraceInputs.map(input => input.sequence),
      input_sequence: traceInput.sequence,
      probe_sequence: traceInput.sequence,
      action: `door_trace_${traceKey}`,
    });
  };

  const updateDoorPolicy = async (field: keyof DoorPolicy, value: DoorAnswer) => {
    const nextPolicy = { ...doorPolicy, [field]: value };
    setDoorPolicy(nextPolicy);
    await submitDoorPolicy(nextPolicy, selectedDoorTrace);
  };

  const handleDoorTrace = async (traceKey: DoorInputKey) => {
    setSelectedDoorTrace(traceKey);
    await submitDoorPolicy(doorPolicy, traceKey);
  };

  useEffect(() => {
    if (activeExerciseId === 'dfa-architect') {
      void submitDoorPolicy(doorPolicy, selectedDoorTrace);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeExerciseId]);

  const handleDfaValidate = async () => {
    await submitDoorPolicy(doorPolicy, selectedDoorTrace);
  };

  const traceCount = (validation?.timeline?.length ?? localDoorTraceFrames.length) || 0;
  const traceStepBack = () => setTraceStepIndex(index => Math.max(0, index - 1));
  const traceStepForward = () => setTraceStepIndex(index => Math.min(Math.max(0, traceCount - 1), index + 1));

  const toggleKnapsackItem = async (name: string) => {
    const next = knapsackSelected.includes(name)
      ? knapsackSelected.filter(entry => entry !== name)
      : [...knapsackSelected, name];
    setKnapsackSelected(next);
    await submitExercise('greedy-thief', {
      items: knapsackItems,
      capacity: 10,
      selected_items: next,
      action: `toggle_${name}`,
    });
  };

  return (
    <Paper
      elevation={0}
      sx={{
        p: 3,
        borderRadius: 4,
        border: '1px solid',
        borderColor: 'divider',
        mb: 3,
        backgroundImage: 'linear-gradient(135deg, rgba(66,165,245,0.10), rgba(255,255,255,0.03))',
      }}
    >
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} justifyContent="space-between" alignItems={{ xs: 'stretch', md: 'center' }}>
        <Box>
          <Typography variant="overline" sx={{ color: 'primary.main', fontWeight: 'bold' }}>
            Stateful Exercise Engines
          </Typography>
          <Typography variant="h4" sx={{ fontWeight: 'bold' }}>
            K-12 Exercise Lab
          </Typography>
          <Typography variant="body1" color="text.secondary" sx={{ mt: 1, maxWidth: 820 }}>
            Click through the exercises, let the controller remember the session, and get validation plus hints after each attempt.
          </Typography>
        </Box>
        <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
          {exercises.map(exercise => (
            <Button
              key={exercise.id}
              variant={activeExerciseId === exercise.id ? 'contained' : 'outlined'}
              onClick={() => {
                setActiveExerciseId(exercise.id);
                setValidation(null);
              }}
              sx={{ fontWeight: 'bold' }}
            >
              {exercise.title}
            </Button>
          ))}
        </Stack>
      </Stack>

      <Stack direction={{ xs: 'column', lg: 'row' }} spacing={3} sx={{ mt: 3 }}>
        <Box sx={{ flex: 1.1, minWidth: 0 }}>
          <Card elevation={0} sx={{ borderRadius: 3, border: '1px solid', borderColor: 'divider', mb: 2 }}>
            <CardContent>
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} justifyContent="space-between" alignItems={{ xs: 'flex-start', sm: 'center' }}>
                <Box>
                  <Chip label={activeExercise.concept} size="small" sx={{ mb: 1 }} />
                  <Typography variant="h5" sx={{ fontWeight: 'bold' }}>{activeExercise.title}</Typography>
                  <Typography variant="body2" color="text.secondary">{activeExercise.description}</Typography>
                </Box>
                <FormControlLabel
                  control={<Switch checked={showTimelines} onChange={(_, checked) => setShowTimelines(checked)} />}
                  label="Show timeline"
                />
              </Stack>
            </CardContent>
          </Card>

          {activeExerciseId === 'dfa-architect' && (
            <Paper sx={{ p: 2, borderRadius: 3, border: '1px solid', borderColor: 'divider', mb: 2 }}>
              <Stack spacing={2}>
                <Box>
                  <Typography variant="subtitle1" sx={{ fontWeight: 'bold' }}>Automatic door example</Typography>
                  <Typography variant="body2" color="text.secondary">
                    Answer the three door questions, and the DFA will reflect the policy you choose.
                  </Typography>
                </Box>
                <Stack spacing={1.25}>
                  {doorQuestions.map(question => {
                    const selectedValue = doorPolicy[question.field];
                    return (
                      <Paper key={question.id} sx={{ p: 1.5, borderRadius: 2, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
                        <Stack spacing={1}>
                          <Box>
                            <Typography variant="subtitle2" sx={{ fontWeight: 'bold' }}>{question.question}</Typography>
                            <Typography variant="body2" color="text.secondary">{question.helper}</Typography>
                          </Box>
                          <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                            {(['open', 'shut'] as const).map(choice => (
                              <Button
                                key={choice}
                                variant={selectedValue === choice ? 'contained' : 'outlined'}
                                onClick={() => void updateDoorPolicy(question.field, choice)}
                                disabled={isSubmitting}
                              >
                                {choice === 'open' ? 'Open' : 'Shut'}
                              </Button>
                            ))}
                          </Stack>
                        </Stack>
                      </Paper>
                    );
                  })}
                </Stack>
                <Paper sx={{ p: 1.5, borderRadius: 2, border: '1px solid', borderColor: 'divider', bgcolor: 'background.default' }}>
                  <Typography variant="body2" sx={{ fontWeight: 'bold', mb: 0.5 }}>Door DFA</Typography>
                  <Typography variant="body2" color="text.secondary">
                    States: Closed, Open. Accepting state: Open. Symbols: none, left, right, both.
                  </Typography>
                  <pre style={{ margin: '10px 0 0', whiteSpace: 'pre-wrap', fontFamily: 'inherit', fontSize: 13 }}>
                    {buildDoorTransitionText(doorPolicy)}
                  </pre>
                </Paper>
              </Stack>
            </Paper>
          )}

          <Paper sx={{ p: 2, borderRadius: 3, border: '1px solid', borderColor: 'divider', mb: 2 }}>
            <Suspense fallback={<Box sx={{ minHeight: 360, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'text.secondary' }}>Loading exercise canvas...</Box>}>
              <CanvasComponent stepFrame={renderExerciseCanvas} problemId={activeExercise.id} animationsEnabled={false} />
            </Suspense>
          </Paper>

          {activeExerciseId === 'dfa-architect' && (
            <Paper sx={{ p: 2, borderRadius: 3, border: '1px solid', borderColor: 'divider', mb: 2 }}>
              <Stack spacing={2}>
                <Paper sx={{ p: 1.5, borderRadius: 2, border: '1px solid', borderColor: 'divider', bgcolor: 'background.default' }}>
                  <Typography variant="body2" sx={{ fontWeight: 'bold', mb: 0.75 }}>Trace inputs</Typography>
                  <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                    {doorTraceInputs.map(input => (
                      <Button key={input.key} variant={selectedDoorTrace === input.key ? 'contained' : 'outlined'} onClick={() => void handleDoorTrace(input.key)} disabled={isSubmitting}>
                        {input.label}
                      </Button>
                    ))}
                  </Stack>
                </Paper>
                <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                  <Button variant="outlined" onClick={traceStepBack} disabled={traceCount <= 1 || traceStepIndex === 0}>Previous step</Button>
                  <Button variant="outlined" onClick={traceStepForward} disabled={traceCount <= 1 || traceStepIndex >= Math.max(0, traceCount - 1)}>Next step</Button>
                  <Button variant="contained" onClick={handleDfaValidate} disabled={isSubmitting}>
                    Re-run current question
                  </Button>
                </Stack>
                {traceCount > 0 ? (
                  <Typography variant="caption" color="text.secondary">
                    Trace step {traceStepIndex + 1} of {traceCount}
                  </Typography>
                ) : null}
                <Typography variant="caption" color="text.secondary">
                  Current policy: one person = {doorPolicy.singleSide}, both sides = {doorPolicy.bothSides}, no people = {doorPolicy.noPeople}.
                </Typography>
              </Stack>
            </Paper>
          )}

          {activeExerciseId === 'logic-painter' && (
            <Paper sx={{ p: 2, borderRadius: 3, border: '1px solid', borderColor: 'divider' }}>
              <Stack spacing={2}>
                <Typography variant="subtitle1" sx={{ fontWeight: 'bold' }}>Pick a color, then color a node.</Typography>
                <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                  {logicPalette.map((color, index) => (
                    <Button
                      key={color}
                      variant={activeColor === index ? 'contained' : 'outlined'}
                      onClick={() => setActiveColor(index)}
                      sx={{ minWidth: 100, fontWeight: 'bold' }}
                    >
                      Color {index + 1}
                    </Button>
                  ))}
                </Stack>
                <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                  {logicNodes.map(node => (
                    <Button key={node} onClick={() => handleLogicNodeClick(node)} variant="outlined">
                      Paint {node}
                    </Button>
                  ))}
                </Stack>
              </Stack>
            </Paper>
          )}

          {activeExerciseId === 'greedy-thief' && (
            <Paper sx={{ p: 2, borderRadius: 3, border: '1px solid', borderColor: 'divider' }}>
              <Stack spacing={2}>
                <Typography variant="subtitle1" sx={{ fontWeight: 'bold' }}>Choose items for the bag.</Typography>
                <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                  {knapsackItems.map(item => {
                    const selected = knapsackSelected.includes(item.name);
                    return (
                      <Button key={item.name} variant={selected ? 'contained' : 'outlined'} onClick={() => toggleKnapsackItem(item.name)}>
                        {item.name} ({item.weight} / {item.value})
                      </Button>
                    );
                  })}
                </Stack>
              </Stack>
            </Paper>
          )}
        </Box>

        <Box sx={{ flex: 0.9, minWidth: 320 }}>
          <Paper sx={{ p: 2.5, borderRadius: 3, border: '1px solid', borderColor: 'divider', position: 'sticky', top: 16 }}>
            <Typography variant="subtitle1" sx={{ fontWeight: 'bold' }}>Validation Result</Typography>
            <Divider sx={{ my: 1.5 }} />

            {validation ? (
              <Stack spacing={1.5}>
                <Alert severity={validation.success ? 'success' : 'warning'}>{validation.message}</Alert>
                {validation.hint && <Alert severity="info">{validation.hint}</Alert>}
                <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                  <Chip label={`Session ${validation.session_id.slice(0, 8)}`} />
                  <Chip label={`Attempts ${validation.attempts}`} />
                  <Chip label={validation.success ? 'Success' : 'Needs work'} color={validation.success ? 'success' : 'default'} />
                </Stack>
                <Box>
                  <Typography variant="body2" color="text.secondary">Comparison</Typography>
                  <pre style={{ margin: 0, whiteSpace: 'pre-wrap', fontFamily: 'inherit' }}>
                    {JSON.stringify(validation.comparison, null, 2)}
                  </pre>
                </Box>
                {validation.locked_elements.length > 0 && (
                  <Alert severity="info">Locked elements: {validation.locked_elements.join(', ')}</Alert>
                )}
              </Stack>
            ) : (
              <Typography variant="body2" color="text.secondary">
                Start interacting with an exercise to create a session and receive feedback.
              </Typography>
            )}

            {showTimelines && validation?.timeline?.length ? (
              <Box sx={{ mt: 2 }}>
                <Typography variant="body2" sx={{ fontWeight: 'bold', mb: 1 }}>Timeline</Typography>
                <Stack spacing={1} sx={{ maxHeight: 300, overflow: 'auto' }}>
                  {validation.timeline.slice(0, 8).map((frame, index) => (
                    <Paper key={`${frame.action}-${index}`} sx={{ p: 1.2, bgcolor: 'background.default', border: '1px solid', borderColor: 'divider' }}>
                      <Typography variant="caption" color="primary.main" sx={{ display: 'block', fontWeight: 'bold' }}>
                        {frame.action}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        {JSON.stringify(frame.state ?? {}, null, 0).slice(0, 160)}
                      </Typography>
                    </Paper>
                  ))}
                </Stack>
              </Box>
            ) : null}
          </Paper>
        </Box>
      </Stack>
    </Paper>
  );
};

export default K12ExerciseHub;

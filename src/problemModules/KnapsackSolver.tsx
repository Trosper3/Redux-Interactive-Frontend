import React, { useEffect, useMemo, useState } from 'react';
import { Box, Button, Checkbox, CircularProgress, FormControlLabel, Paper, Typography, Modal } from '@mui/material';
import { ProblemMetadataHeader } from '../components/ProblemMetadataHeader';
import { ProblemInputCard } from '../components/ProblemInputCard';
import { ProblemWorkspaceLayout } from '../components/ProblemWorkspaceLayout';
import { DPGridCanvas } from '../components/canvas/DPGridCanvas';
import { getProblemSpec } from '../problemData/problemSpecs';
import { Grid, clamp } from './problemShared';

type Item = {
  name: string;
  weight: number;
  value: number;
};

type SubsetSumEncoding = {
  canReduce: boolean;
  message: string;
  numbers: number[];
  target: number;
  encodedItems: Array<{ name: string; encoded: number }>;
};

type KnapsackStepFrame = {
  action: string;
  metrics: Record<string, unknown>;
  state: Record<string, unknown>;
};

const parseItems = (value: string) => value.split('\n').map(line => line.trim()).filter(Boolean).map((line, index) => {
  const [name, weight, valuePart] = line.split(',').map(part => part.trim());
  return {
    name: name || `Item ${index + 1}`,
    weight: Number(weight),
    value: Number(valuePart),
  };
}).filter(item => Number.isFinite(item.weight) && Number.isFinite(item.value) && item.weight > 0);

const buildRandomKnapsackExample = () => {
  const itemCount = 5 + Math.floor(Math.random() * 3);
  const names = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
  const items = names.slice(0, itemCount).map((name, index) => ({
    name,
    weight: 2 + Math.floor(Math.random() * 9),
    value: 4 + Math.floor(Math.random() * 16) + index,
  }));
  const capacity = Math.max(10, Math.floor(items.reduce((sum, item) => sum + item.weight, 0) * 0.55));

  return {
    itemsText: items.map(item => `${item.name}, ${item.weight}, ${item.value}`).join('\n'),
    capacity: String(capacity),
  };
};

const KnapsackSolver = () => {
  const knapsackSpec = getProblemSpec('knapsack');
  const itemsInputSpec = knapsackSpec?.inputs.find(input => input.key === 'items');
  const capacityInputSpec = knapsackSpec?.inputs.find(input => input.key === 'capacity');
  const initialReduction = (() => {
    try {
      const raw = sessionStorage.getItem('pump_knapsack_reduction') || localStorage.getItem('pump_knapsack_reduction');
      if (!raw) return null;
      return JSON.parse(raw);
    } catch {
      return null;
    }
  })();

  const [itemsText, setItemsText] = useState(initialReduction?.itemsText ?? 'Laptop, 3, 9\nBook, 2, 5\nCamera, 4, 12\nJacket, 5, 10\nSnack, 1, 2');
  const [capacityText, setCapacityText] = useState(initialReduction?.capacity ?? '7');
  const [showSubsetSumReduction, setShowSubsetSumReduction] = useState(Boolean(initialReduction));
  const [showTransitionLoading, setShowTransitionLoading] = useState(() => sessionStorage.getItem('pump_knapsack_reduction_loading') === '1');

  useEffect(() => {
    if (!showTransitionLoading) return;

    const timer = window.setTimeout(() => {
      setShowTransitionLoading(false);
      sessionStorage.removeItem('pump_knapsack_reduction_loading');
    }, 900);

    return () => window.clearTimeout(timer);
  }, [showTransitionLoading]);

  useEffect(() => {
    // If computation completes, hide the transition modal immediately.
    if (!showTransitionLoading) return;
  }, [showTransitionLoading]);

  const handleRandomExample = () => {
    const example = buildRandomKnapsackExample();
    setItemsText(example.itemsText);
    setCapacityText(example.capacity);
  };

  const result = useMemo(() => {
    const items = parseItems(itemsText);
    const capacity = Math.max(0, Number(capacityText));

    if (items.length === 0) {
      return {
        error: 'Provide at least one item using the format: name, weight, value.',
        items,
        capacity,
        bestValue: 0,
        bestWeight: 0,
        chosenItems: [] as Item[],
        dpRows: [] as Array<{ label: string; values: number[] }>,
        dpTable: [] as number[][],
        decisionMatrix: [] as boolean[][],
      };
    }

    const dpTable = Array.from({ length: items.length + 1 }, () => Array(capacity + 1).fill(0));
    const decisionMatrix = Array.from({ length: items.length + 1 }, () => Array(capacity + 1).fill(false));

    for (let i = 1; i <= items.length; i += 1) {
      const item = items[i - 1];
      for (let w = 0; w <= capacity; w += 1) {
        const withoutItem = dpTable[i - 1][w];
        const withItem = w >= item.weight ? dpTable[i - 1][w - item.weight] + item.value : Number.NEGATIVE_INFINITY;
        if (withItem > withoutItem) {
          dpTable[i][w] = withItem;
          decisionMatrix[i][w] = true;
        } else {
          dpTable[i][w] = withoutItem;
        }
      }
    }

    let bestWeight = 0;
    for (let w = 0; w <= capacity; w += 1) {
      if (dpTable[items.length][w] >= dpTable[items.length][bestWeight]) bestWeight = w;
    }

    const chosenItems: Item[] = [];
    let remainingWeight = bestWeight;
    for (let i = items.length; i >= 1; i -= 1) {
      if (remainingWeight >= 0 && decisionMatrix[i][remainingWeight]) {
        chosenItems.push(items[i - 1]);
        remainingWeight -= items[i - 1].weight;
      }
    }

    chosenItems.reverse();
    const bestValue = dpTable[items.length][capacity];

    const subsetSumReduction = (() => {
      if (items.length === 0) {
        return {
          canReduce: false,
          message: 'Reduction cannot be made given this instance because there are no items.',
          numbers: [],
          target: 0,
          encodedItems: [],
        } satisfies SubsetSumEncoding;
      }

      if (!items.every(item => Number.isInteger(item.weight) && Number.isInteger(item.value)) || !Number.isInteger(capacity)) {
        return {
          canReduce: false,
          message: 'Reduction cannot be made given this instance because the classic encoding needs integer weights, values, and capacity.',
          numbers: [],
          target: 0,
          encodedItems: [],
        } satisfies SubsetSumEncoding;
      }

      const base = items.reduce((sum, item) => sum + item.weight, 0) + 1;
      const numbers = items.map(item => item.weight + base * item.value);
      const target = bestWeight + base * bestValue;

      return {
        canReduce: true,
        message: 'Encode each item as weight + B·value. The optimal knapsack witness maps to an exact subset sum target.',
        numbers,
        target,
        encodedItems: items.map((item, index) => ({ name: item.name, encoded: numbers[index] })),
      } satisfies SubsetSumEncoding;
    })();

    const dpRows = dpTable.map((row, index) => ({
      label: index === 0 ? 'Base' : items[index - 1]?.name ?? `Item ${index}`,
      values: row,
    }));

    const frame: KnapsackStepFrame = {
      action: 'Knapsack dynamic programming table',
      metrics: {
        items: items.length,
        capacity,
        bestValue,
        bestWeight,
        chosenItems: chosenItems.map(item => item.name),
      },
      state: {
        dp_table: dpTable,
        decision_matrix: decisionMatrix,
        current_item: 'Final table',
        current_weight: capacity,
        current_value: bestValue,
        packed_weight: bestWeight,
        best_value: bestValue,
        active_pointer: [items.length, bestWeight],
      },
    };

    return {
      error: null as string | null,
      items,
      capacity,
      bestValue,
      bestWeight,
      chosenItems,
      dpRows,
      dpTable,
      decisionMatrix,
      frame,
      ratio: capacity > 0 ? bestValue / capacity : 0,
      subsetSumReduction,
    };
  }, [itemsText, capacityText]);

  useEffect(() => {
    if (!showTransitionLoading) return;
    try {
      if (result && (result.dpTable?.length ?? 0) > 0) {
        setShowTransitionLoading(false);
        sessionStorage.removeItem('pump_knapsack_reduction_loading');
      }
    } catch {
      // ignore
    }
  }, [showTransitionLoading, result]);

  return (
    <ProblemWorkspaceLayout
      leftPanel={
        <>
          <ProblemInputCard
            inputSpec={itemsInputSpec}
            fallbackLabel="Items (name, weight, value)"
            value={itemsText}
            onChange={setItemsText}
            multiline
            rows={10}
          />
          <ProblemInputCard
            inputSpec={capacityInputSpec}
            fallbackLabel="Capacity"
            value={capacityText}
            onChange={setCapacityText}
            type="number"
          />
          <Button variant="contained" onClick={handleRandomExample} sx={{ alignSelf: 'flex-start', fontWeight: 'bold' }}>
            Random Example
          </Button>
        </>
      }
      rightPanel={
        <>
          <Modal open={showTransitionLoading} onClose={() => {}}>
            <Box sx={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)', outline: 'none' }}>
              <Paper sx={{ p: 4, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2, borderRadius: 3 }}>
                <CircularProgress size={56} />
                <Typography variant="h6" sx={{ fontWeight: 'bold' }}>Loading</Typography>
                <Typography variant="body2" color="text.secondary">Preparing knapsack visualization...</Typography>
              </Paper>
            </Box>
          </Modal>
          {result.error ? (
            <Paper elevation={0} sx={{ p: 3, borderRadius: 3, border: '1px solid', borderColor: 'error.main', bgcolor: 'rgba(211, 47, 47, 0.1)' }}>
              <Typography variant="h5" color="error" sx={{ fontWeight: 'bold' }}>Configuration Error</Typography>
              <Typography variant="body1" color="text.primary" sx={{ mt: 1 }}>{result.error}</Typography>
            </Paper>
          ) : (
            <Paper elevation={0} sx={{ p: 3, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
              <ProblemMetadataHeader
                spec={knapsackSpec}
                fallbackTitle="0/1 Knapsack Summary"
                fallbackDescription="The page optimizes value with a classic dynamic-programming recurrence and reconstructs the chosen items."
                showLearningGoals
                showExamples
                showNotes
                showComplexity
              />
              <Grid container spacing={2}>
                <Grid xs={6} sm={3}><Paper sx={{ p: 2, bgcolor: 'grey.900' }}><Typography variant="caption" color="text.secondary">Items</Typography><Typography variant="h6" color="primary.main">{result.items.length}</Typography></Paper></Grid>
                <Grid xs={6} sm={3}><Paper sx={{ p: 2, bgcolor: 'grey.900' }}><Typography variant="caption" color="text.secondary">Capacity</Typography><Typography variant="h6" color="#42a5f5">{result.capacity}</Typography></Paper></Grid>
                <Grid xs={6} sm={3}><Paper sx={{ p: 2, bgcolor: 'grey.900' }}><Typography variant="caption" color="text.secondary">Best Value</Typography><Typography variant="h6" color="#4caf50">{result.bestValue}</Typography></Paper></Grid>
                <Grid xs={6} sm={3}><Paper sx={{ p: 2, bgcolor: 'grey.900' }}><Typography variant="caption" color="text.secondary">Packed Weight</Typography><Typography variant="h6" color="#ff9800">{result.bestWeight}</Typography></Paper></Grid>
              </Grid>
            </Paper>
          )}

          {!result.error && (
            <>
            <Paper elevation={0} sx={{ flexGrow: 1, p: 3, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper', display: 'flex', flexDirection: 'column', minHeight: 0 }}>
              <Typography variant="h5" color="primary.main" gutterBottom sx={{ fontWeight: 'bold' }}>Selection View</Typography>
              <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.5, mb: 2 }}>
                {result.items.map(item => {
                  const selected = result.chosenItems.some(chosen => chosen.name === item.name);
                  return (
                    <Paper key={item.name} sx={{ p: 1.5, minWidth: 140, bgcolor: selected ? 'rgba(76,175,80,0.12)' : 'rgba(255,255,255,0.03)', border: '1px solid', borderColor: selected ? '#4caf50' : 'divider' }}>
                      <Typography variant="body2" sx={{ fontWeight: 'bold', color: selected ? '#4caf50' : 'text.primary' }}>{item.name}</Typography>
                      <Typography variant="caption" color="text.secondary">w={item.weight}, v={item.value}</Typography>
                    </Paper>
                  );
                })}
              </Box>

              <Box sx={{ display: 'grid', gap: 1.25 }}>
                <Paper sx={{ p: 1.5, bgcolor: 'action.hover', border: '1px solid', borderColor: 'divider' }}>
                  <Typography variant="subtitle2" color="text.secondary">Chosen items</Typography>
                  <Typography variant="body2" color="text.primary">{result.chosenItems.length > 0 ? result.chosenItems.map(item => item.name).join(' → ') : 'None'}</Typography>
                </Paper>
                <Paper sx={{ p: 1.5, bgcolor: 'action.hover', border: '1px solid', borderColor: 'divider' }}>
                  <Typography variant="subtitle2" color="text.secondary">Efficiency</Typography>
                  <Typography variant="body2" color="text.primary">{clamp(result.ratio, 0, 999).toFixed(2)} value per capacity unit</Typography>
                </Paper>
              </Box>
            </Paper>

            <Paper sx={{ p: 2, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'action.hover' }}>
              <Box sx={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 2, flexWrap: 'wrap' }}>
                <Box>
                  <Typography variant="subtitle1" sx={{ fontWeight: 'bold' }}>Knapsack to Subset Sum Encoding</Typography>
                  <Typography variant="body2" color="text.secondary">
                    {result.subsetSumReduction.message}
                  </Typography>
                </Box>
                <FormControlLabel
                  control={<Checkbox checked={showSubsetSumReduction} onChange={(e) => setShowSubsetSumReduction(e.target.checked)} />}
                  label="Show Subset Sum reduction"
                />
              </Box>

              {showSubsetSumReduction && (
                <Box sx={{ mt: 2 }}>
                  {!result.subsetSumReduction.canReduce ? (
                    <Paper sx={{ p: 2, bgcolor: 'rgba(244,67,54,0.1)', border: '1px solid', borderColor: 'error.main' }}>
                      <Typography variant="body2" color="error" sx={{ fontWeight: 'bold' }}>{result.subsetSumReduction.message}</Typography>
                    </Paper>
                  ) : (
                    <>
                        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                        This uses the solved knapsack witness to build a subset-sum instance. It is a visual encoding of the optimum, not a separate proof of the optimum itself.
                      </Typography>
                      <Box sx={{ display: 'grid', gap: 1.25 }}>
                        <Paper sx={{ p: 1.5, bgcolor: 'background.paper', border: '1px solid', borderColor: 'divider' }}>
                          <Typography variant="subtitle2" color="text.secondary">Subset Sum target</Typography>
                          <Typography variant="body2" color="text.primary">{result.subsetSumReduction.target}</Typography>
                        </Paper>
                        <Paper sx={{ p: 1.5, bgcolor: 'background.paper', border: '1px solid', borderColor: 'divider' }}>
                          <Typography variant="subtitle2" color="text.secondary">Encoded items</Typography>
                          <Typography variant="body2" color="text.primary">
                            {result.subsetSumReduction.encodedItems.map(item => `${item.name}=${item.encoded}`).join(' | ')}
                          </Typography>
                        </Paper>
                      </Box>
                    </>
                  )}
                </Box>
              )}
            </Paper>

            <Paper sx={{ p: 2, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper', display: 'flex', flexDirection: 'column', minHeight: 400 }}>
              <Typography variant="h5" color="primary.main" gutterBottom sx={{ fontWeight: 'bold' }}>DP Table Visualization</Typography>
              <Box sx={{ flexGrow: 1, minHeight: 0 }}>
                <DPGridCanvas
                  stepFrame={result.frame as any}
                  problemId="knapsack"
                  width="100%"
                  height="100%"
                  animationsEnabled={false}
                />
              </Box>
            </Paper>
          </>)}
        </>
      }
    />
  );
};

export default KnapsackSolver;
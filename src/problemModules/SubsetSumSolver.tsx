import React, { useMemo, useState } from 'react';
import { Box, Button, Checkbox, FormControlLabel, Paper, Typography } from '@mui/material';
import { Grid } from './problemShared';
import { ProblemInputCard } from '../components/ProblemInputCard';
import { ProblemWorkspaceLayout } from '../components/ProblemWorkspaceLayout';
import { DPGridCanvas } from '../components/canvas/DPGridCanvas';

const buildRandomSubsetSumExample = () => {
  const length = 7 + Math.floor(Math.random() * 3);
  const numbers = Array.from({ length }, () => 1 + Math.floor(Math.random() * 18));
  const target = numbers.slice(0, 4).reduce((sum, number) => sum + number, 0) - Math.floor(Math.random() * 4);
  return { numbersText: numbers.join(', '), targetText: String(Math.max(1, target)) };
};

const SubsetSumSolver = () => {
  const [numbersText, setNumbersText] = useState('3\n34\n4\n12\n5\n2');
  const [targetText, setTargetText] = useState('9');
  const [showKnapsackReduction, setShowKnapsackReduction] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [frames, setFrames] = useState<any[]>([]);

  const parsedNumbers = useMemo(
    () => numbersText.split('\n').map((line) => line.trim()).filter(Boolean).map((value) => Number(value)).filter((value) => Number.isFinite(value) && Number.isInteger(value) && value >= 0),
    [numbersText],
  );
  const parsedTarget = Number(targetText);
  const lastFrame = frames.length > 0 ? frames[frames.length - 1] : null;
  const reachable = lastFrame && lastFrame.state && typeof lastFrame.state.isAccepted !== 'undefined' ? Boolean(lastFrame.state.isAccepted) : null;
  const witnessSubset = lastFrame && lastFrame.state && Array.isArray(lastFrame.state.selected_subset) ? lastFrame.state.selected_subset as number[] : [];

  const handleRandomExample = () => {
    const example = buildRandomSubsetSumExample();
    setNumbersText(example.numbersText.replace(/,\s*/g, '\n'));
    setTargetText(example.targetText);
  };

  const handleSolve = async () => {
    setIsLoading(true);
    setFrames([]);

    try {
      const response = await fetch('http://localhost:8000/api/solve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ problem_id: 'subset-sum', inputs: { items: numbersText, target_sum: Number(targetText) } }),
      });

      if (!response.ok) {
        const err = await response.json().catch(() => ({}));
        throw new Error(err.detail || 'Server error');
      }

      const data = await response.json();
      if (Array.isArray(data)) {
        setFrames(data);
        return;
      }

      if (data && typeof data === 'object') {
        const payload = data.transformation ?? data.selectedTransformation ?? data.conversion ?? data.reduction ?? null;
        if (Array.isArray(payload)) {
          setFrames(payload);
        } else if (Array.isArray(data.steps)) {
          setFrames(data.steps);
        } else if (Array.isArray(data.frames)) {
          setFrames(data.frames);
        } else if (Array.isArray(data.transformation?.steps)) {
          setFrames(data.transformation.steps);
        }
      }
    } finally {
      setIsLoading(false);
    }
  };

  const knapsackReduction = (() => {
    if (parsedNumbers.length === 0 || !Number.isInteger(parsedTarget) || parsedTarget < 0) {
      return { canReduce: false, message: 'Reduction cannot be made given this instance.', items: [], capacity: parsedTarget };
    }

    const items = parsedNumbers.map((number, index) => ({ name: `n${index + 1}`, weight: number, value: number }));
    return { canReduce: true, message: 'Each number becomes an item with equal weight and value.', items, capacity: parsedTarget };
  })();

  const leftPanel = (
    <Box>
      <ProblemInputCard
        inputSpec={undefined}
        fallbackLabel="Numbers (one per line)"
        value={numbersText}
        onChange={setNumbersText}
        multiline
        rows={9}
      />
      <ProblemInputCard
        inputSpec={undefined}
        fallbackLabel="Target Sum"
        value={targetText}
        onChange={setTargetText}
        type="number"
      />
      <Box sx={{ display: 'flex', gap: 1, mt: 1 }}>
        <Button variant="contained" onClick={handleRandomExample} sx={{ fontWeight: 'bold' }}>Random Example</Button>
        <Button variant="contained" onClick={handleSolve} disabled={isLoading} sx={{ fontWeight: 'bold' }}>{isLoading ? 'Solving…' : 'Solve'}</Button>
      </Box>
    </Box>
  );

  const rightPanel = (
    <Box>
      <Paper elevation={0} sx={{ p: 3, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
        <Typography variant="h5" color="primary.main" gutterBottom sx={{ fontWeight: 'bold' }}>Subset Sum Summary</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          The solver runs on the backend and returns DP step frames for visualization.
        </Typography>
        <Paper sx={{ mb: 2, p: 1.5, bgcolor: 'action.hover', border: '1px dashed', borderColor: 'divider' }}>
          <Typography variant="subtitle2" sx={{ fontWeight: 'bold', mb: 0.5 }}>Table legend</Typography>
          <Typography variant="body2" color="text.secondary">
            <strong>Base</strong> means the empty set before choosing any numbers. <strong>n1, n2, ...</strong> are the input numbers in order. <strong>s0, s1, ...</strong> are target sums, so a checked cell means that sum is reachable using the first <strong>i</strong> numbers.
          </Typography>
        </Paper>

        <Grid container spacing={2}>
          <Grid xs={6} sm={3}><Paper sx={{ p: 2, bgcolor: 'grey.900' }}><Typography variant="caption" color="text.secondary">Numbers</Typography><Typography variant="h6" color="primary.main">{parsedNumbers.length}</Typography></Paper></Grid>
          <Grid xs={6} sm={3}><Paper sx={{ p: 2, bgcolor: 'grey.900' }}><Typography variant="caption" color="text.secondary">Target</Typography><Typography variant="h6" color="#42a5f5">{parsedTarget}</Typography></Paper></Grid>
          <Grid xs={6} sm={3}><Paper sx={{ p: 2, bgcolor: 'grey.900' }}><Typography variant="caption" color="text.secondary">Reachable</Typography><Typography variant="h6" color={reachable ? '#4caf50' : '#f44336'}>{reachable === null ? '—' : (reachable ? 'YES' : 'NO')}</Typography></Paper></Grid>
          <Grid xs={6} sm={3}><Paper sx={{ p: 2, bgcolor: 'grey.900' }}><Typography variant="caption" color="text.secondary">Subset Size</Typography><Typography variant="h6" color="#ff9800">{witnessSubset.length}</Typography></Paper></Grid>
        </Grid>
      </Paper>

      <Paper elevation={0} sx={{ p: 3, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper', mt: 2 }}>
        <Typography variant="h5" color="primary.main" gutterBottom sx={{ fontWeight: 'bold' }}>Witness Subset</Typography>
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.5, mb: 2 }}>
          {parsedNumbers.map((number, index) => {
            const selected = witnessSubset.includes(number) && witnessSubset.length > 0;
            return (
              <Paper key={`${number}-${index}`} sx={{ p: 1.5, minWidth: 100, bgcolor: selected ? 'rgba(76,175,80,0.12)' : 'rgba(255,255,255,0.03)', border: '1px solid', borderColor: selected ? '#4caf50' : 'divider' }}>
                <Typography variant="body2" sx={{ fontWeight: 'bold', color: selected ? '#4caf50' : 'text.primary' }}>{number}</Typography>
              </Paper>
            );
          })}
        </Box>

        <Box sx={{ display: 'grid', gap: 1.25 }}>
          <Paper sx={{ p: 1.5, bgcolor: 'action.hover', border: '1px solid', borderColor: 'divider' }}>
            <Typography variant="subtitle2" color="text.secondary">Chosen subset</Typography>
            <Typography variant="body2" color="text.primary">{witnessSubset.length > 0 ? witnessSubset.join(' + ') : 'None'}</Typography>
          </Paper>
          <Paper sx={{ p: 1.5, bgcolor: 'action.hover', border: '1px solid', borderColor: 'divider' }}>
            <Typography variant="subtitle2" color="text.secondary">Total</Typography>
            <Typography variant="body2" color="text.primary">{witnessSubset.reduce((sum, value) => sum + value, 0)}</Typography>
          </Paper>
        </Box>

        <Paper sx={{ mt: 2, p: 2, borderRadius: 2, border: '1px solid', borderColor: 'divider', bgcolor: 'action.hover' }}>
          <Box sx={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 2, flexWrap: 'wrap' }}>
            <Box>
              <Typography variant="subtitle1" sx={{ fontWeight: 'bold' }}>Subset Sum to Knapsack Encoding</Typography>
              <Typography variant="body2" color="text.secondary">Each number becomes an item with weight = value = that number. This is the standard exact-match encoding used for the visual reduction.</Typography>
            </Box>
            <FormControlLabel
              control={<Checkbox checked={showKnapsackReduction} onChange={(event) => setShowKnapsackReduction(event.target.checked)} />}
              label="Show Knapsack reduction"
            />
          </Box>

          {showKnapsackReduction && (
            <Box sx={{ mt: 2 }}>
              {!knapsackReduction.canReduce ? (
                <Paper sx={{ p: 2, bgcolor: 'rgba(244,67,54,0.1)', border: '1px solid', borderColor: 'error.main' }}>
                  <Typography variant="body2" color="error" sx={{ fontWeight: 'bold' }}>{knapsackReduction.message}</Typography>
                </Paper>
              ) : (
                <>
                  <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>Make each item weight and value equal to the number. The knapsack optimum reaches the target if and only if the subset sum is reachable.</Typography>
                  <Paper sx={{ mb: 2, p: 1.5, bgcolor: 'background.paper', border: '1px solid', borderColor: 'divider' }}>
                    <Typography variant="subtitle2" sx={{ fontWeight: 'bold', mb: 1 }}>Reduction grid</Typography>
                    <Grid container spacing={1.5}>
                      <Grid xs={12} sm={4}><Paper sx={{ p: 1.25, bgcolor: 'grey.900' }}><Typography variant="caption" color="text.secondary">Formula</Typography><Typography variant="body2" color="text.primary">w = v = number</Typography></Paper></Grid>
                      <Grid xs={12} sm={4}><Paper sx={{ p: 1.25, bgcolor: 'grey.900' }}><Typography variant="caption" color="text.secondary">Target</Typography><Typography variant="body2" color="text.primary">{knapsackReduction.capacity}</Typography></Paper></Grid>
                      <Grid xs={12} sm={4}><Paper sx={{ p: 1.25, bgcolor: 'grey.900' }}><Typography variant="caption" color="text.secondary">Status</Typography><Typography variant="body2" color={reachable ? '#4caf50' : '#f44336'} sx={{ fontWeight: 'bold' }}>{reachable === null ? 'UNSOLVED' : (reachable ? 'REACHABLE' : 'NOT REACHABLE')}</Typography></Paper></Grid>
                    </Grid>
                  </Paper>
                  <Box sx={{ display: 'grid', gap: 1.25 }}>
                    <Paper sx={{ p: 1.5, bgcolor: 'background.paper', border: '1px solid', borderColor: 'divider' }}><Typography variant="subtitle2" color="text.secondary">Knapsack capacity</Typography><Typography variant="body2" color="text.primary">{knapsackReduction.capacity}</Typography></Paper>
                    <Paper sx={{ p: 1.5, bgcolor: 'background.paper', border: '1px solid', borderColor: 'divider' }}><Typography variant="subtitle2" color="text.secondary">Derived items</Typography><Typography variant="body2" color="text.primary">{knapsackReduction.items.map((item) => `${item.name}=(w=${item.weight}, v=${item.value})`).join(' | ')}</Typography></Paper>
                    <Paper sx={{ p: 1.5, bgcolor: 'background.paper', border: '1px solid', borderColor: 'divider' }}><Typography variant="subtitle2" color="text.secondary">Knapsack optimum reaches target</Typography><Typography variant="body2" color={reachable ? '#4caf50' : '#f44336'} sx={{ fontWeight: 'bold' }}>{reachable ? 'YES' : 'NO'}</Typography></Paper>
                  </Box>
                </>
              )}
            </Box>
          )}
        </Paper>
      </Paper>

      <Paper sx={{ p: 2, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper', display: 'flex', flexDirection: 'column', minHeight: 400, mt: 2 }}>
        <Typography variant="h5" color="primary.main" gutterBottom sx={{ fontWeight: 'bold' }}>DP Table Visualization</Typography>
        <Box sx={{ flexGrow: 1, minHeight: 0 }}>
          <DPGridCanvas stepFrame={lastFrame as any} problemId="subset-sum" width="100%" height="100%" animationsEnabled={false} />
        </Box>
      </Paper>
    </Box>
  );

  return <ProblemWorkspaceLayout leftPanel={leftPanel} rightPanel={rightPanel} />;
};

export default SubsetSumSolver;
export { SubsetSumSolver };

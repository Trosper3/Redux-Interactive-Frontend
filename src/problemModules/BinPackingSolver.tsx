import React, { useEffect, useMemo, useState } from 'react';
import { Box, Button, Chip, Paper, Typography } from '@mui/material';
import { Grid } from './problemShared';
import { ProblemInputCard } from '../components/ProblemInputCard';
import { ProblemWorkspaceLayout } from '../components/ProblemWorkspaceLayout';
import { ProblemMetadataHeader } from '../components/ProblemMetadataHeader';
import { AnimationControlsUI } from '../components/AnimationControlsUI';
import { useAnimationPlayer } from '../hooks/useAnimationPlayer';
import { getProblemSpec } from '../problemData/problemSpecs';

const parseItems = (value: string) => value
  .split('\n')
  .map(line => line.trim())
  .filter(Boolean)
  .map((line, index) => {
    const parts = line.split(',').map(part => part.trim()).filter(Boolean);
    const name = parts.length > 1 ? parts[0] : `Item ${index + 1}`;
    const weightRaw = parts.length > 1 ? parts[1] : parts[0];
    return { name, weight: Number(weightRaw) };
  })
  .filter(item => Number.isFinite(item.weight) && item.weight > 0);

type BinPackingStepFrame = {
  action: string;
  metrics: Record<string, unknown>;
  state: {
    items: Array<{ name: string; weight: number }>;
    bins: Array<{ index: number; items: Array<{ name: string; weight: number }>; usedWeight: number; remaining: number }>;
    capacity: number;
    activeItem?: string | null;
    activeBin?: number | null;
    bestBinCount?: number;
    message?: string;
    isTerminal?: boolean;
    isAccepted?: boolean;
  };
};

const buildRandomExample = () => {
  const itemCount = 6 + Math.floor(Math.random() * 3);
  const items = Array.from({ length: itemCount }, (_, index) => ({
    name: `I${index + 1}`,
    weight: 1 + Math.floor(Math.random() * 9),
  }));
  const capacity = Math.max(8, Math.ceil(items.reduce((sum, item) => sum + item.weight, 0) / 3));
  return {
    itemsText: items.map(item => `${item.name}, ${item.weight}`).join('\n'),
    capacityText: String(capacity),
  };
};

const BinPackingSolver = () => {
  const spec = getProblemSpec('bin-packing');
  const itemsInputSpec = spec?.inputs.find(input => input.key === 'items');
  const capacityInputSpec = spec?.inputs.find(input => input.key === 'capacity');

  const [itemsText, setItemsText] = useState('A, 4\nB, 6\nC, 5\nD, 3\nE, 2');
  const [capacityText, setCapacityText] = useState('10');
  const [frames, setFrames] = useState<BinPackingStepFrame[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const items = useMemo(() => parseItems(itemsText), [itemsText]);
  const animation = useAnimationPlayer(frames.length);

  useEffect(() => {
    animation.reset();
  }, [frames.length]);

  const currentFrame = frames.length > 0 ? frames[animation.currentStep] : null;
  const finalFrame = frames.length > 0 ? frames[frames.length - 1] : null;
  const currentState = (currentFrame?.state ?? {}) as BinPackingStepFrame['state'];
  const finalState = (finalFrame?.state ?? {}) as BinPackingStepFrame['state'];

  const handleRandomExample = () => {
    const example = buildRandomExample();
    setItemsText(example.itemsText);
    setCapacityText(example.capacityText);
  };

  const handleSolve = async () => {
    setIsLoading(true);
    setError(null);
    setFrames([]);
    try {
      const response = await fetch('http://localhost:8000/api/solve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          problem_id: 'bin-packing',
          inputs: {
            items: itemsText,
            capacity: Number(capacityText),
          },
        }),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.detail || 'Solver failed');
      }

      const data = await response.json();
      if (Array.isArray(data)) {
        setFrames(data);
      } else if (data && typeof data === 'object') {
        const payload = data.steps ?? data.transformation?.steps ?? data.frames ?? null;
        setFrames(Array.isArray(payload) ? payload : []);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unknown error');
    } finally {
      setIsLoading(false);
    }
  };

  const bins = currentState.bins ?? [];
  const capacity = currentState.capacity ?? (Number(capacityText) || 0);
  const bestBinCount = finalState.bestBinCount ?? bins.length;
  const isAccepted = finalState.isAccepted ?? false;
  const activeItem = currentState.activeItem ?? null;
  const activeBin = currentState.activeBin ?? null;

  return (
    <ProblemWorkspaceLayout
      leftPanel={
        <>
          <ProblemInputCard
            inputSpec={itemsInputSpec}
            fallbackLabel="Items"
            value={itemsText}
            onChange={setItemsText}
            multiline
            rows={9}
            supportingText="One item per line. Use either 'weight' or 'name, weight'."
          />
          <ProblemInputCard
            inputSpec={capacityInputSpec}
            fallbackLabel="Bin Capacity"
            value={capacityText}
            onChange={setCapacityText}
            type="number"
            supportingText="Maximum total weight allowed in each bin."
          />
          <Button variant="contained" onClick={handleRandomExample} sx={{ alignSelf: 'flex-start', fontWeight: 'bold' }}>
            Random Example
          </Button>
          <Button variant="contained" onClick={handleSolve} disabled={isLoading} sx={{ alignSelf: 'flex-start', fontWeight: 'bold' }}>
            {isLoading ? 'Solving…' : 'Solve'}
          </Button>
        </>
      }
      rightPanel={
        <>
          <Paper elevation={0} sx={{ p: 3, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
            <ProblemMetadataHeader
              spec={spec}
              fallbackTitle="Bin Packing"
              fallbackDescription="Pack weighted items into the fewest bins possible without exceeding capacity."
              showLearningGoals
              showExamples
              showNotes
              showComplexity
            />
            <Grid container spacing={2}>
              <Grid xs={6} sm={3}><Paper sx={{ p: 2, bgcolor: 'grey.900' }}><Typography variant="caption" color="text.secondary">Items</Typography><Typography variant="h6" color="primary.main">{items.length}</Typography></Paper></Grid>
              <Grid xs={6} sm={3}><Paper sx={{ p: 2, bgcolor: 'grey.900' }}><Typography variant="caption" color="text.secondary">Capacity</Typography><Typography variant="h6" color="#42a5f5">{capacityText}</Typography></Paper></Grid>
              <Grid xs={6} sm={3}><Paper sx={{ p: 2, bgcolor: 'grey.900' }}><Typography variant="caption" color="text.secondary">Bins Used</Typography><Typography variant="h6" color="#4caf50">{bestBinCount}</Typography></Paper></Grid>
              <Grid xs={6} sm={3}><Paper sx={{ p: 2, bgcolor: 'grey.900' }}><Typography variant="caption" color="text.secondary">Status</Typography><Typography variant="h6" color={isAccepted ? '#4caf50' : '#f44336'}>{frames.length > 0 ? (isAccepted ? 'PACKED' : 'FAILED') : '—'}</Typography></Paper></Grid>
            </Grid>
          </Paper>

          {error ? (
            <Paper elevation={0} sx={{ p: 3, borderRadius: 3, border: '1px solid', borderColor: 'error.main', bgcolor: 'rgba(244, 67, 54, 0.1)' }}>
              <Typography variant="h6" color="error" sx={{ fontWeight: 'bold' }}>Solver Error</Typography>
              <Typography variant="body2" color="text.primary" sx={{ mt: 1 }}>{error}</Typography>
            </Paper>
          ) : (
            <Paper elevation={0} sx={{ flexGrow: 1, p: 3, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper', display: 'flex', flexDirection: 'column', minHeight: 0 }}>
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2, mb: 2, flexWrap: 'wrap' }}>
                <Typography variant="h5" color="primary.main" sx={{ fontWeight: 'bold' }}>Packing Visualization</Typography>
                {frames.length > 0 && <AnimationControlsUI animation={animation} label="Packing" compact />}
              </Box>

              <Box sx={{ flexGrow: 1, minHeight: 320, border: '2px dashed', borderColor: 'divider', borderRadius: 2, bgcolor: 'grey.900', p: 2, overflow: 'auto' }}>
                {frames.length === 0 ? (
                  <Typography color="text.secondary">Solve a bin packing instance to view the packing search.</Typography>
                ) : (
                  <Grid container spacing={2}>
                    {(bins.length > 0 ? bins : finalState.bins ?? []).map((bin, index) => {
                      const usedWeight = bin.usedWeight ?? 0;
                      const remaining = bin.remaining ?? Math.max(0, capacity - usedWeight);
                      const fillPercent = capacity > 0 ? Math.min(100, (usedWeight / capacity) * 100) : 0;
                      const isActive = activeBin === index;
                      return (
                        <Grid xs={12} sm={6} md={4} key={`bin-${index}`}>
                          <Paper sx={{ p: 2, bgcolor: isActive ? 'rgba(76,175,80,0.08)' : 'rgba(255,255,255,0.03)', border: '1px solid', borderColor: isActive ? '#4caf50' : 'divider', borderRadius: 2 }}>
                            <Typography variant="subtitle1" sx={{ fontWeight: 'bold', mb: 1, color: isActive ? '#4caf50' : 'text.primary' }}>
                              Bin {index + 1}
                            </Typography>
                            <Box sx={{ mb: 1, height: 10, borderRadius: 999, bgcolor: 'rgba(255,255,255,0.08)', overflow: 'hidden' }}>
                              <Box sx={{ width: `${fillPercent}%`, height: '100%', bgcolor: isActive ? '#4caf50' : '#42a5f5' }} />
                            </Box>
                            <Typography variant="caption" color="text.secondary">Used {usedWeight} / {capacity} | Remaining {remaining}</Typography>
                            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75, mt: 1.25 }}>
                              {(bin.items ?? []).map((item: any) => (
                                <Chip key={`${bin.index ?? index}-${item.name}`} label={`${item.name} (${item.weight})`} size="small" sx={{ bgcolor: activeItem === item.name ? '#4caf50' : 'rgba(255,255,255,0.08)', color: '#fff' }} />
                              ))}
                            </Box>
                          </Paper>
                        </Grid>
                      );
                    })}
                  </Grid>
                )}
              </Box>

              <Box sx={{ mt: 2, display: 'grid', gap: 1.25 }}>
                <Paper sx={{ p: 1.5, bgcolor: 'action.hover', border: '1px solid', borderColor: 'divider' }}>
                  <Typography variant="subtitle2" color="text.secondary">Current step</Typography>
                  <Typography variant="body2" color="text.primary">{currentFrame?.action ?? 'No steps yet'}</Typography>
                </Paper>
                <Paper sx={{ p: 1.5, bgcolor: 'action.hover', border: '1px solid', borderColor: 'divider' }}>
                  <Typography variant="subtitle2" color="text.secondary">Item order</Typography>
                  <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mt: 1 }}>
                    {(currentState.items ?? items).map((item: any) => (
                      <Chip key={item.name} label={`${item.name}=${item.weight}`} size="small" />
                    ))}
                  </Box>
                </Paper>
              </Box>
            </Paper>
          )}
        </>
      }
    />
  );
};

export default BinPackingSolver;

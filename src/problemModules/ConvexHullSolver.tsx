import React, { useState, useEffect } from 'react';
import { Box, Button, Paper, TextField, Typography, Alert, FormControlLabel, Checkbox } from '@mui/material';
import { Grid } from './problemShared';
import { useMultiAlgorithm } from '../hooks/useMultiAlgorithm';
import { AlgorithmSelector } from '../components/AlgorithmSelectorUI';
import { AlgorithmExecutionControls } from '../components/AlgorithmExecutionControls';
import { solveConvexHull } from '../algorithms/convexHull';

type Point = {
  id: string;
  x: number;
  y: number;
};

type ShapeMode = 'Grid' | 'Oval' | 'Organic';

const parsePoints = (value: string) => value.split('\n').map(line => line.trim()).filter(Boolean).map((line, index) => {
  const [id, x, y] = line.split(',').map(part => part.trim());
  return {
    id: id || `P${index + 1}`,
    x: Number(x),
    y: Number(y),
  };
}).filter(point => Number.isFinite(point.x) && Number.isFinite(point.y));

const polygonArea = (points: Point[]) => {
  if (points.length < 3) return 0;
  let area = 0;
  for (let i = 0; i < points.length; i += 1) {
    const j = (i + 1) % points.length;
    area += points[i].x * points[j].y - points[j].x * points[i].y;
  }
  return Math.abs(area) / 2;
};

const buildRandomHullExample = (pointCount = 100, density = 1, shape: ShapeMode = 'Grid') => {
  const boundedDensity = Math.min(8, Math.max(0.25, density));
  const shapeKey = shape.toLowerCase();

  if (shapeKey === 'oval') {
    const centerX = 240;
    const centerY = 190;
    const radiusX = 150 / boundedDensity;
    const radiusY = 110 / boundedDensity;

    const points = Array.from({ length: pointCount }, (_, index) => {
      const angle = (index / pointCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
      const radius = 0.28 + Math.sqrt(Math.random()) * 0.72;

      return {
        id: `P${index + 1}`,
        x: Math.round(centerX + Math.cos(angle) * radiusX * radius + (Math.random() - 0.5) * 10),
        y: Math.round(centerY + Math.sin(angle) * radiusY * radius + (Math.random() - 0.5) * 10),
      };
    });

    return {
      pointsText: points.map(point => `${point.id}, ${point.x}, ${point.y}`).join('\n'),
    };
  }

  if (shapeKey === 'organic') {
    const centerX = 240;
    const centerY = 190;
    const baseRadiusX = 150 / boundedDensity;
    const baseRadiusY = 110 / boundedDensity;

    const points = Array.from({ length: pointCount }, (_, index) => {
      const angle = (index / pointCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.45;
      const wave = 0.18 * Math.sin(angle * 3) + 0.12 * Math.cos(angle * 5);
      const radius = 0.55 + Math.sqrt(Math.random()) * 0.5 + wave;
      const wobbleX = Math.sin(angle * 4) * 12;
      const wobbleY = Math.cos(angle * 3) * 10;

      return {
        id: `P${index + 1}`,
        x: Math.round(centerX + Math.cos(angle) * baseRadiusX * radius + wobbleX + (Math.random() - 0.5) * 8),
        y: Math.round(centerY + Math.sin(angle) * baseRadiusY * radius + wobbleY + (Math.random() - 0.5) * 8),
      };
    });

    return {
      pointsText: points.map(point => `${point.id}, ${point.x}, ${point.y}`).join('\n'),
    };
  }

  const columns = Math.ceil(Math.sqrt(pointCount));
  const rows = Math.ceil(pointCount / columns);
  const baseCellWidth = 400 / Math.max(1, columns - 1);
  const baseCellHeight = 300 / Math.max(1, rows - 1);
  const cellWidth = baseCellWidth / boundedDensity;
  const cellHeight = baseCellHeight / boundedDensity;
  const xSpread = Math.max(20, baseCellWidth * 0.45 / boundedDensity);
  const ySpread = Math.max(20, baseCellHeight * 0.45 / boundedDensity);
  const centerOffsetX = 40 + (400 - cellWidth * (columns - 1)) / 2;
  const centerOffsetY = 40 + (300 - cellHeight * (rows - 1)) / 2;

  const points = Array.from({ length: pointCount }, (_, index) => {
    const column = index % columns;
    const row = Math.floor(index / columns);
    const isLastColumn = column === columns - 1;
    const isLastRow = row === rows - 1;
    const xJitter = (Math.random() - 0.5) * xSpread;
    const yJitter = (Math.random() - 0.5) * ySpread;

    return {
      id: `P${index + 1}`,
      x: Math.round(centerOffsetX + column * cellWidth + xJitter + (isLastColumn ? -18 : 0)),
      y: Math.round(centerOffsetY + row * cellHeight + yJitter + (isLastRow ? -18 : 0)),
    };
  });

  return {
    pointsText: points.map(point => `${point.id}, ${point.x}, ${point.y}`).join('\n'),
  };
};

const pickRandomShape = (): ShapeMode => {
  const shapes: ShapeMode[] = ['Grid', 'Oval', 'Organic'];
  return shapes[Math.floor(Math.random() * shapes.length)];
};

const formatExecutionTime = (ms?: number) => {
  if (ms === undefined) {
    return 'N/A';
  }
  if (ms < 1) {
    return `${ms.toFixed(3)} ms`;
  }
  return `${ms.toFixed(2)} ms`;
};

const ConvexHullSolver = () => {
  const [pointsText, setPointsText] = useState(() => buildRandomHullExample(100, 0.25, pickRandomShape()).pointsText);
  const [enableAnimation, setEnableAnimation] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  // NEW: Local speed multiplier configuration
  const [speed, setSpeed] = useState(1);

  const {
    selectedAlgorithm,
    setSelectedAlgorithm,
    currentResult,
    currentStepIndex,
    executeAlgorithm,
    nextStep,
    previousStep,
    skipToStep,
    reset,
    error: executionError,
  } = useMultiAlgorithm({
    problemId: 'convex-hull',
    defaultAlgorithm: 'convex-hull-graham-scan',
  });

  // UPDATED: Multiplier calculation shifts interval step timing dynamically
  useEffect(() => {
    if (!isPlaying || !currentResult) return;

    if (currentStepIndex >= currentResult.steps.length - 1) {
      setIsPlaying(false);
      return;
    }

    const timer = setInterval(() => {
      nextStep();
    }, 1000 / speed); // Converts steps per second based on slider setting

    return () => clearInterval(timer);
  }, [isPlaying, currentStepIndex, currentResult, nextStep, speed]); // Added speed to tracking arrays

  // NEW: Automatically stop playing if animations are un-checked or reset
  useEffect(() => {
    if (!enableAnimation) {
      setIsPlaying(false);
    }
  }, [enableAnimation]);

  const handleRandomExample = () => {
    setIsPlaying(false);
    const example = buildRandomHullExample(100, 0.25, pickRandomShape());
    setPointsText(example.pointsText);
    reset();
  };

  const handleSolve = () => {
    setIsPlaying(false);
    const points = parsePoints(pointsText);
    if (points.length < 3) {
      return;
    }
    executeAlgorithm((algo) => solveConvexHull(points, algo));
  };

  const points = parsePoints(pointsText);
  const parseError = points.length < 3 ? 'Provide at least 3 points in the format: id, x, y.' : null;
  
  const hull = currentResult?.solution || [];
  
  const totalStepsCount = currentResult ? currentResult.steps.length : 0;
  const effectiveStepIndex = enableAnimation 
    ? currentStepIndex 
    : (totalStepsCount > 0 ? totalStepsCount - 1 : -1);

  const currentStep = effectiveStepIndex >= 0 && currentResult ? currentResult.steps[effectiveStepIndex] : null;
  const area = polygonArea(hull);

  const minX = Math.min(...points.map(point => point.x), 0);
  const minY = Math.min(...points.map(point => point.y), 0);
  const maxX = Math.max(...points.map(point => point.x), 400);
  const maxY = Math.max(...points.map(point => point.y), 360);
  const viewBox = `${minX - 40} ${minY - 40} ${Math.max(460, maxX - minX + 80)} ${Math.max(420, maxY - minY + 80)}`;

  const hullEdges = hull.map((point, index) => {
    const next = hull[(index + 1) % hull.length];
    return { a: point, b: next };
  });

  const highlightedNodes = new Set(currentStep?.highlight?.nodes || []);
  const highlightedEdges = new Set((currentStep?.highlight?.edges || []).map(([a, b]) => `${a}-${b}`));

  return (
    <Grid container spacing={3}>
      <Grid xs={12} md={5}>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <Paper elevation={0} sx={{ p: 2, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
            <Typography variant="h6" gutterBottom color="primary.main">Points (id, x, y)</Typography>
            <TextField
              fullWidth
              multiline
              rows={8}
              size="small"
              value={pointsText}
              onChange={(e) => setPointsText(e.target.value)}
            />
          </Paper>

          <Box sx={{ display: 'flex', gap: 1 }}>
            <Button variant="contained" onClick={handleSolve} sx={{ flex: 1, fontWeight: 'bold' }}>
              Solve
            </Button>
            <Button variant="outlined" onClick={handleRandomExample}>
              Random
            </Button>
          </Box>

          <AlgorithmSelector
            problemId="convex-hull"
            selectedAlgorithm={selectedAlgorithm}
            onAlgorithmChange={setSelectedAlgorithm}
            showDetails
          />
        </Box>
      </Grid>

      <Grid xs={12} md={7}>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, height: '100%' }}>
          {(parseError || executionError) && (
            <Alert severity="error">
              {parseError || executionError}
            </Alert>
          )}

          {!executionError && (
            <Paper elevation={0} sx={{ p: 3, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
              <Typography variant="h5" color="primary.main" gutterBottom sx={{ fontWeight: 'bold' }}>
                Convex Hull Summary
              </Typography>
              <Grid container spacing={2}>
                <Grid xs={6} sm={3}>
                  <Paper sx={{ p: 2, bgcolor: 'grey.900' }}>
                    <Typography variant="caption" color="text.secondary">Points</Typography>
                    <Typography variant="h6" color="primary.main">{points.length}</Typography>
                  </Paper>
                </Grid>
                <Grid xs={6} sm={3}>
                  <Paper sx={{ p: 2, bgcolor: 'grey.900' }}>
                    <Typography variant="caption" color="text.secondary">Hull Size</Typography>
                    <Typography variant="h6" color="#4caf50">{hull.length}</Typography>
                  </Paper>
                </Grid>
                <Grid xs={6} sm={3}>
                  <Paper sx={{ p: 2, bgcolor: 'grey.900' }}>
                    <Typography variant="caption" color="text.secondary">Area</Typography>
                    <Typography variant="h6" color="#42a5f5">{area.toFixed(1)}</Typography>
                  </Paper>
                </Grid>
                <Grid xs={6} sm={3}>
                  <Paper sx={{ p: 2, bgcolor: 'grey.900' }}>
                    <Typography variant="caption" color="text.secondary">Steps</Typography>
                    <Typography variant="h6" color="#ff9800">{totalStepsCount}</Typography>
                  </Paper>
                </Grid>
              </Grid>
              {!currentResult && (
                <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                  Press "Solve" to compute the hull for the selected algorithm. The visualization below shows points immediately.
                </Typography>
              )}
            </Paper>
          )}

          {!executionError && currentResult && (
            <Box sx={{ px: 1 }}>
              <FormControlLabel
                control={
                  <Checkbox 
                    checked={enableAnimation} 
                    onChange={(e) => setEnableAnimation(e.target.checked)} 
                  />
                }
                label="Enable animations"
              />
            </Box>
          )}

          {/* UPDATED: Forward the local speed state and setSpeed handler to the execution UI component */}
          {!executionError && enableAnimation && (
            <AlgorithmExecutionControls
              steps={currentResult ? currentResult.steps : []}
              currentStepIndex={currentStepIndex}
              isPlaying={isPlaying}
              speed={speed}
              onPreviousStep={() => { setIsPlaying(false); previousStep(); }}
              onNextStep={() => { setIsPlaying(false); nextStep(); }}
              onSkipToStep={(step) => { setIsPlaying(false); skipToStep(step); }}
              onPlayPause={setIsPlaying}
              onSpeedChange={setSpeed}
            />
          )}

          {!executionError && (
            <Paper elevation={0} sx={{ flexGrow: 1, p: 3, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper', display: 'flex', flexDirection: 'column', minHeight: 0 }}>
              <Typography variant="h5" color="primary.main" gutterBottom sx={{ fontWeight: 'bold' }}>
                Hull Visualization
              </Typography>
              <Box sx={{ flexGrow: 1, minHeight: 0, border: '2px dashed', borderColor: 'divider', borderRadius: 2, bgcolor: 'grey.900', overflow: 'auto', p: 2 }}>
                <svg viewBox={viewBox} width="100%" height="100%" preserveAspectRatio="xMidYMid meet" style={{ minHeight: '500px' }}>
                  <rect x={Number(viewBox.split(' '))} y={Number(viewBox.split(' '))} width={Number(viewBox.split(' '))} height={Number(viewBox.split(' '))} fill="#071018" />
                  
                  {hullEdges.map((edge, index) => {
                    const edgeKey = `${edge.a.id}-${edge.b.id}`;
                    const isHighlighted = highlightedEdges.has(edgeKey) || highlightedEdges.has(`${edge.b.id}-${edge.a.id}`);
                    return (
                      <line
                        key={index}
                        x1={edge.a.x}
                        y1={edge.a.y}
                        x2={edge.b.x}
                        y2={edge.b.y}
                        stroke={isHighlighted ? '#ffeb3b' : '#4caf50'}
                        strokeWidth={isHighlighted ? 7 : 4}
                        opacity={hull.length > 0 ? '0.9' : '0.0'}
                      />
                    );
                  })}

                  {points.map(point => {
                    const isHullPoint = hull.some(hullPoint => hullPoint.id === point.id);
                    const isHighlighted = highlightedNodes.has(point.id);
                    return (
                      <g key={point.id}>
                            <circle
                              cx={point.x}
                              cy={point.y}
                              r={isHighlighted ? 10 : isHullPoint ? 8 : 7}
                              fill={isHullPoint ? '#062B13' : '#0B2940'}
                              stroke={isHighlighted ? '#ffeb3b' : isHullPoint ? '#4caf50' : '#fdd835'}
                              strokeWidth={isHighlighted ? 3 : 2}
                            />
                        <text x={point.x} y={point.y + 5} textAnchor="middle" fontSize="12" fill="#ffffff" fontWeight="bold">
                          {point.id}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </Box>

              <Box sx={{ mt: 2, display: 'grid', gap: 1.25 }}>
                <Paper sx={{ p: 1.5, bgcolor: 'action.hover', border: '1px solid', borderColor: 'divider' }}>
                  <Typography variant="subtitle2" color="text.secondary">Hull vertices</Typography>
                  <Typography variant="body2" color="text.primary">
                    {hull.map(point => point.id).join(' → ')}
                  </Typography>
                </Paper>
                <Paper sx={{ p: 1.5, bgcolor: 'action.hover', border: '1px solid', borderColor: 'divider' }}>
                  <Typography variant="subtitle2" color="text.secondary">
                    Metrics
                  </Typography>
                  <Typography variant="body2" color="text.primary">
                    {currentResult
                      ? `Time: ${formatExecutionTime(currentResult.metrics.executionTimeMs)} | Iterations: ${currentResult.metrics.iterations ?? 0}`
                      : 'Time: N/A | Iterations: 0'}
                  </Typography>
                </Paper>
              </Box>
            </Paper>
          )}
        </Box>
      </Grid>
    </Grid>
  );
};

export default ConvexHullSolver;
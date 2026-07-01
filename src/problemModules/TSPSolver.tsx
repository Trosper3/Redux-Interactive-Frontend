import React, { useState, useEffect } from 'react';
import { Box, Button, Paper, Typography, Alert } from '@mui/material';
import { Grid } from './problemShared';
import { FormControlLabel, Checkbox } from '@mui/material';
import { useMultiAlgorithm } from '../hooks/useMultiAlgorithm';
import { AlgorithmSelector } from '../components/AlgorithmSelectorUI';
import { AlgorithmExecutionControls } from '../components/AlgorithmExecutionControls';
import { ProblemMetadataHeader } from '../components/ProblemMetadataHeader';
import { ProblemInputCard } from '../components/ProblemInputCard';
import { ProblemWorkspaceLayout } from '../components/ProblemWorkspaceLayout';
import { getProblemSpec } from '../problemData/problemSpecs';
import { solveTSP } from '../algorithms/tsp';

type City = {
  name: string;
  x: number;
  y: number;
};

const parseCities = (value: string) => value.split('\n').map(line => line.trim()).filter(Boolean).map((line, index) => {
  const [name, x, y] = line.split(',').map(part => part.trim());
  return {
    name: name || `C${index + 1}`,
    x: Number(x),
    y: Number(y),
  };
}).filter(city => Number.isFinite(city.x) && Number.isFinite(city.y));

const distance = (a: City, b: City) => Math.hypot(a.x - b.x, a.y - b.y);

const buildRandomTspExample = () => {
  const names = ['A', 'B', 'C', 'D', 'E', 'F', 'G'];
  const cityCount = 5 + Math.floor(Math.random() * 3);
  const cities = names.slice(0, cityCount).map((name, index) => ({
    name,
    x: 80 + Math.floor(Math.random() * 320) + (index % 2) * 20,
    y: 70 + Math.floor(Math.random() * 280),
  }));
  return {
    citiesText: cities.map(city => `${city.name}, ${city.x}, ${city.y}`).join('\n'),
    startCity: cities[0]?.name ?? 'A',
  };
};

const TSPSolver = () => {
  const tspSpec = getProblemSpec('tsp');
  const citiesInputSpec = tspSpec?.inputs.find(input => input.key === 'cities');
  const startCityInputSpec = tspSpec?.inputs.find(input => input.key === 'startCity');
  const [citiesText, setCitiesText] = useState('A, 80, 80\nB, 210, 60\nC, 360, 120\nD, 320, 290\nE, 140, 300');
  const [startCity, setStartCity] = useState('A');
  const [enableAnimation, setEnableAnimation] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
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
    problemId: 'tsp',
    defaultAlgorithm: 'tsp-nearest-neighbor',
  });

  useEffect(() => {
    if (!isPlaying || !currentResult) return;
    if (currentStepIndex >= (currentResult.steps.length - 1)) {
      setIsPlaying(false);
      return;
    }
    const timer = setInterval(() => {
      nextStep();
    }, 1000 / speed);
    return () => clearInterval(timer);
  }, [isPlaying, currentStepIndex, currentResult, nextStep, speed]);

  const handleRandomExample = () => {
    const example = buildRandomTspExample();
    setCitiesText(example.citiesText);
    setStartCity(example.startCity);
    reset();
  };

  const handleSolve = () => {
    const cities = parseCities(citiesText);
    const startIndex = Math.max(0, cities.findIndex(city => city.name === startCity));
    if (cities.length < 3) {
      return;
    }
    executeAlgorithm((algo) => solveTSP(cities, startIndex, algo));
  };

  const cities = parseCities(citiesText);
  const parseError = cities.length < 3 ? 'Provide at least 3 cities in the format: name, x, y.' : null;

  const route = currentResult?.solution || [];
  const currentStep = currentStepIndex >= 0 && currentResult ? currentResult.steps[currentStepIndex] : null;

  const minX = Math.min(...cities.map(city => city.x), 0);
  const minY = Math.min(...cities.map(city => city.y), 0);
  const maxX = Math.max(...cities.map(city => city.x), 400);
  const maxY = Math.max(...cities.map(city => city.y), 360);
  const viewBox = `${minX - 40} ${minY - 40} ${Math.max(460, maxX - minX + 80)} ${Math.max(400, maxY - minY + 80)}`;
  const canvasWidth = Math.max(1000, (cities.length * 140) + 180);
  const canvasHeight = Math.max(860, (cities.length * 100) + 220);

  const highlightedNodes = new Set(currentStep?.highlight?.nodes || []);
  const highlightedEdges = new Set((currentStep?.highlight?.edges || []).map(([a, b]) => `${a}-${b}`));

  return (
    <ProblemWorkspaceLayout
      rightGap={2}
      leftPanel={
        <>
          <ProblemInputCard
            inputSpec={citiesInputSpec}
            fallbackLabel="Cities (name, x, y)"
            value={citiesText}
            onChange={setCitiesText}
            multiline
            rows={8}
          />

          <ProblemInputCard
            inputSpec={startCityInputSpec}
            fallbackLabel="Start City"
            value={startCity}
            onChange={setStartCity}
          />

          <Box sx={{ display: 'flex', gap: 1 }}>
            <Button variant="contained" onClick={handleSolve} sx={{ flex: 1, fontWeight: 'bold' }}>
              Solve
            </Button>
            <Button variant="outlined" onClick={handleRandomExample}>
              Random
            </Button>
          </Box>

          <AlgorithmSelector
            problemId="tsp"
            selectedAlgorithm={selectedAlgorithm}
            onAlgorithmChange={setSelectedAlgorithm}
            showDetails
          />
        </>
      }
      rightPanel={
        <>
          {(parseError || executionError) && (
            <Alert severity="error">
              {parseError || executionError}
            </Alert>
          )}

          {!executionError && (
            <Paper elevation={0} sx={{ p: 3, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
              <ProblemMetadataHeader
                spec={tspSpec}
                fallbackTitle="TSP Summary"
                fallbackDescription="Find a short tour through all cities."
                showLearningGoals
                showExamples
                showNotes
                showComplexity
              />
              <Grid container spacing={2}>
                <Grid xs={6} sm={3}>
                  <Paper sx={{ p: 2, bgcolor: 'grey.900' }}>
                    <Typography variant="caption" color="text.secondary">Cities</Typography>
                    <Typography variant="h6" color="primary.main">{cities.length}</Typography>
                  </Paper>
                </Grid>
                <Grid xs={6} sm={3}>
                  <Paper sx={{ p: 2, bgcolor: 'grey.900' }}>
                    <Typography variant="caption" color="text.secondary">Quality</Typography>
                    <Typography variant="h6" color="#42a5f5">
                      {currentResult
                        ? `${(currentResult.metrics.quality ? (currentResult.metrics.quality * 100).toFixed(0) : '—')}%`
                        : '—'}
                    </Typography>
                  </Paper>
                </Grid>
                <Grid xs={6} sm={3}>
                  <Paper sx={{ p: 2, bgcolor: 'grey.900' }}>
                    <Typography variant="caption" color="text.secondary">Iterations</Typography>
                    <Typography variant="h6" color="#ff9800">{currentResult?.metrics.iterations ?? 0}</Typography>
                  </Paper>
                </Grid>
                <Grid xs={6} sm={3}>
                  <Paper sx={{ p: 2, bgcolor: 'grey.900' }}>
                    <Typography variant="caption" color="text.secondary">Steps</Typography>
                    <Typography variant="h6" color="#ff9800">{currentResult?.steps.length ?? 0}</Typography>
                  </Paper>
                </Grid>
              </Grid>
              {!currentResult && (
                <Box sx={{ mt: 1.5, p: 1.5, borderRadius: 2, border: '1px solid', borderColor: 'divider', bgcolor: 'grey.900' }}>
                  <svg viewBox={viewBox} width="100%" height="140" preserveAspectRatio="xMidYMid meet">
                    <rect x={minX - 40} y={minY - 40} width={Math.max(460, maxX - minX + 80)} height={Math.max(400, maxY - minY + 80)} fill="#0b1220" />
                    {cities.map((city) => (
                      <g key={`preview-${city.name}`}>
                        <circle cx={city.x} cy={city.y} r="26" fill="#111827" stroke="#fdd835" strokeWidth="3.5" />
                        <text x={city.x} y={city.y} textAnchor="middle" fontSize="14" fill="#ffffff" fontWeight="bold" dominantBaseline="middle">
                          {city.name}
                        </text>
                      </g>
                    ))}
                  </svg>
                </Box>
              )}
            </Paper>
          )}

          {!executionError && enableAnimation && (
            <AlgorithmExecutionControls
              steps={currentResult ? currentResult.steps : []}
              currentStepIndex={currentStepIndex}
              isPlaying={isPlaying}
              speed={speed}
              onPreviousStep={() => { setIsPlaying(false); previousStep(); }}
              onNextStep={() => { setIsPlaying(false); nextStep(); }}
              onSkipToStep={(s) => { setIsPlaying(false); skipToStep(s); }}
              onPlayPause={setIsPlaying}
              onSpeedChange={setSpeed}
            />
          )}

          {!executionError && currentResult && (
            <Box sx={{ px: 1 }}>
              <FormControlLabel control={<Checkbox checked={enableAnimation} onChange={(e) => setEnableAnimation(e.target.checked)} />} label="Enable animations" />
            </Box>
          )}

          {!executionError && (
            <Paper elevation={0} sx={{ flexGrow: 1, p: 3, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper', display: 'flex', flexDirection: 'column', minHeight: 0 }}>
              <Typography variant="h5" color="primary.main" gutterBottom sx={{ fontWeight: 'bold' }}>
                Tour Visualization
              </Typography>
              <Box sx={{ flexGrow: 1, minHeight: 0, border: '2px dashed', borderColor: 'divider', borderRadius: 2, bgcolor: 'grey.900', overflow: 'auto', p: 2 }}>
                <Box sx={{ width: canvasWidth, height: canvasHeight, minWidth: canvasWidth, minHeight: canvasHeight }}>
                <svg viewBox={viewBox} width="100%" height="100%" preserveAspectRatio="xMidYMid meet">
                  {/* dark background */}
                  <rect x={minX - 40} y={minY - 40} width={Math.max(460, maxX - minX + 80)} height={Math.max(400, maxY - minY + 80)} fill="#0b1220" />
                  {route.map((cityIdx, i) => {
                    const next = route[i + 1];
                    if (next === undefined) return null;
                    const a = cities[cityIdx];
                    const b = cities[next];
                    if (!a || !b) return null;
                    const projectedA = a;
                    const projectedB = b;
                    const edgeDistance = distance(a, b);
                    const midX = (projectedA.x + projectedB.x) / 2;
                    const midY = (projectedA.y + projectedB.y) / 2;
                    const dx = projectedB.x - projectedA.x;
                    const dy = projectedB.y - projectedA.y;
                    const length = Math.hypot(dx, dy) || 1;
                    const labelX = midX + (-dy / length) * 18;
                    const labelY = midY + (dx / length) * 18;
                    const edgeKey = `${a.name}-${b.name}`;
                    const isHighlighted = highlightedEdges.has(edgeKey) || highlightedEdges.has(`${b.name}-${a.name}`);
                    return (
                      <g key={`${cityIdx}-${next}`}>
                        <line
                          x1={projectedA.x}
                          y1={projectedA.y}
                          x2={projectedB.x}
                          y2={projectedB.y}
                          stroke={isHighlighted ? '#4caf50' : '#2a3648'}
                          strokeWidth={isHighlighted ? 3 : 2}
                          opacity="0.95"
                          style={{ transition: 'all 0.3s ease' }}
                        />
                        <rect
                          x={labelX - 18}
                          y={labelY - 11}
                          width={36}
                          height={18}
                          rx={4}
                          fill="#0b1220"
                          stroke={isHighlighted ? '#4caf50' : '#2a3648'}
                          strokeWidth={1}
                          opacity={0.92}
                        />
                        <text
                          x={labelX}
                          y={labelY + 3}
                          textAnchor="middle"
                          fontSize="11"
                          fill="#e2e8f0"
                          fontWeight="bold"
                        >
                          {edgeDistance.toFixed(1)}
                        </text>
                      </g>
                    );
                  })}

                  {cities.map((city) => {
                    const isHighlighted = highlightedNodes.has(city.name);
                    const isInRoute = route.some(i => cities[i].name === city.name);
                    if (enableAnimation) {
                      const fill = isHighlighted ? '#1e1e1e' : '#ffeb3b';
                      const stroke = isHighlighted ? '#4caf50' : '#ffeb3b';
                      return (
                        <g key={city.name}>
                          <circle cx={city.x} cy={city.y} r={isHighlighted ? 24 : 20} fill={fill} stroke={stroke} strokeWidth={3} style={{ transition: 'all 0.3s ease' }} />
                          <text x={city.x} y={city.y} textAnchor="middle" fontSize="11" fill="#ffffff" fontWeight="bold" dominantBaseline="middle">{city.name}</text>
                        </g>
                      );
                    }

                    return (
                      <g key={city.name}>
                        <circle
                          cx={city.x}
                          cy={city.y}
                          r={isHighlighted ? 24 : 20}
                          fill={isInRoute ? '#1e1e1e' : '#111827'}
                          stroke={isInRoute ? '#4caf50' : '#fdd835'}
                          strokeWidth={3}
                          style={{ transition: 'all 0.3s ease' }}
                        />
                        <text
                          x={city.x}
                          y={city.y}
                          textAnchor="middle"
                          fontSize="11"
                          fill="#ffffff"
                          fontWeight="bold"
                          dominantBaseline="middle"
                        >
                          {city.name}
                        </text>
                      </g>
                    );
                  })}
                </svg>
                </Box>
              </Box>

              <Box sx={{ mt: 2, display: 'grid', gap: 1.25 }}>
                <Paper sx={{ p: 1.5, bgcolor: 'action.hover', border: '1px solid', borderColor: 'divider' }}>
                  <Typography variant="subtitle2" color="text.secondary">Tour</Typography>
                  <Typography variant="body2" color="text.primary">
                    {route.map(i => cities[i]?.name).filter(Boolean).join(' → ')}
                  </Typography>
                </Paper>
                <Paper sx={{ p: 1.5, bgcolor: 'action.hover', border: '1px solid', borderColor: 'divider' }}>
                  <Typography variant="subtitle2" color="text.secondary">Metrics</Typography>
                  <Typography variant="body2" color="text.primary">
                    {currentResult
                      ? `Time: ${currentResult.metrics.timeComplexity || 'O(n²)'} | Iterations: ${currentResult.metrics.iterations ?? 0}`
                      : 'Time: N/A | Iterations: 0'}
                  </Typography>
                </Paper>
              </Box>
            </Paper>
          )}
        </>
      }
    />
  );
};

export default TSPSolver;

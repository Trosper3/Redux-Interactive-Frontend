import React, { useEffect, useMemo, useState } from 'react';
import { Box, Button, Paper, Typography, Chip, Select, MenuItem, FormControlLabel, Checkbox } from '@mui/material';
import { Grid } from './problemShared';
import { ProblemInputCard } from '../components/ProblemInputCard';
import { ProblemWorkspaceLayout } from '../components/ProblemWorkspaceLayout';
import { ProblemMetadataHeader } from '../components/ProblemMetadataHeader';
import { AnimationControlsUI } from '../components/AnimationControlsUI';
import { useAnimationPlayer } from '../hooks/useAnimationPlayer';
import { getProblemSpec } from '../problemData/problemSpecs';

const colorPalette = ['#e53935', '#8e24aa', '#1e88e5', '#43a047', '#fb8c00', '#00acc1', '#fdd835', '#6d4c41'];

type GraphColoringStepFrame = {
  action: string;
  metrics: Record<string, unknown>;
  state: {
    vertices: string[];
    edges: Array<{ source: string; target: string }>;
    adjacency?: Record<string, string[]>;
    coloring?: Record<string, number>;
    order?: string[];
    colorCount?: number;
    colorPalette?: string[];
    activeVertex?: string | null;
    activeColor?: number | null;
    conflictNeighbor?: string | null;
    message?: string;
    isTerminal?: boolean;
    isAccepted?: boolean;
  };
};

const edgeKey = (a: string, b: string) => [a, b].sort().join('|');

const parseVertices = (value: string) => value
  .split(/[\n,]+/)
  .map(part => part.trim())
  .filter(Boolean);

const parseEdges = (value: string) => value
  .split('\n')
  .map(line => line.trim())
  .filter(Boolean)
  .map(line => {
    const normalized = line.replace(/\s+/g, '');
    const separator = normalized.includes('->') ? '->' : (normalized.includes('-') ? '-' : normalized.includes(',') ? ',' : null);
    if (!separator) return null;
    const [left, right] = normalized.split(separator, 2);
    return left && right ? { source: left, target: right } : null;
  })
  .filter((edge): edge is { source: string; target: string } => Boolean(edge));

const buildRandomGraphExample = () => {
  const vertices = ['A', 'B', 'C', 'D', 'E', 'F'].slice(0, 4 + Math.floor(Math.random() * 3));
  const edges: string[] = [];
  for (let i = 0; i < vertices.length; i += 1) {
    for (let j = i + 1; j < vertices.length; j += 1) {
      if (Math.random() > 0.45) {
        edges.push(`${vertices[i]}-${vertices[j]}`);
      }
    }
  }
  return {
    verticesText: vertices.join(', '),
    edgesText: edges.join('\n'),
    colorsText: String(3 + Math.floor(Math.random() * 2)),
  };
};

const GraphColoringSolver = () => {
  const spec = getProblemSpec('graph-coloring');
  const verticesInputSpec = spec?.inputs.find(input => input.key === 'vertices');
  const edgesInputSpec = spec?.inputs.find(input => input.key === 'edges');
  const colorsInputSpec = spec?.inputs.find(input => input.key === 'colors');

  const [verticesText, setVerticesText] = useState('A, B, C, D, E');
  const [edgesText, setEdgesText] = useState('A-B\nA-C\nB-C\nC-D\nD-E');
  const [colorsText, setColorsText] = useState('3');
  const [frames, setFrames] = useState<GraphColoringStepFrame[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<'k_feasibility' | 'minimize_colors'>('k_feasibility');
  const [useSatReduction, setUseSatReduction] = useState(false);

  const vertices = useMemo(() => parseVertices(verticesText), [verticesText]);
  const edges = useMemo(() => parseEdges(edgesText), [edgesText]);
  const animation = useAnimationPlayer(frames.length);

  useEffect(() => {
    animation.reset();
  }, [frames.length]);

  const currentFrame = frames.length > 0 ? frames[animation.currentStep] : null;
  const finalFrame = frames.length > 0 ? frames[frames.length - 1] : null;
  const currentState = (currentFrame?.state ?? {}) as GraphColoringStepFrame['state'];
  const finalState = (finalFrame?.state ?? {}) as GraphColoringStepFrame['state'];

  const layout = useMemo(() => {
    const sourceVertices = currentState.vertices?.length ? currentState.vertices : vertices;
    const count = Math.max(1, sourceVertices.length);
    return sourceVertices.map((vertex, index) => {
      const angle = (index / count) * Math.PI * 2 - Math.PI / 2;
      return { vertex, x: 220 + 150 * Math.cos(angle), y: 220 + 150 * Math.sin(angle) };
    });
  }, [currentState.vertices, vertices]);

  const handleRandomExample = () => {
    const example = buildRandomGraphExample();
    setVerticesText(example.verticesText);
    setEdgesText(example.edgesText);
    setColorsText(example.colorsText);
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
          problem_id: 'graph-coloring',
          inputs: {
            vertices: verticesText,
            edges: edgesText,
            colors: Number(colorsText),
          },
          mode: mode,
          transformation: useSatReduction ? { id: 'graph-coloring-to-sat' } : undefined,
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

  const coloring = currentState.coloring ?? {};
  const palette = currentState.colorPalette ?? colorPalette;
  const isAccepted = finalState.isAccepted ?? false;
  const activeVertex = currentState.activeVertex ?? null;
  const conflictNeighbor = currentState.conflictNeighbor ?? null;
  const colorCount = currentState.colorCount ?? (Number(colorsText) || 0);

  return (
    <ProblemWorkspaceLayout
      leftPanel={
        <>
          <ProblemInputCard
            inputSpec={verticesInputSpec}
            fallbackLabel="Vertices"
            value={verticesText}
            onChange={setVerticesText}
            multiline
            rows={4}
            supportingText="Comma-separated vertex names."
          />
          <ProblemInputCard
            inputSpec={edgesInputSpec}
            fallbackLabel="Edges"
            value={edgesText}
            onChange={setEdgesText}
            multiline
            rows={8}
            supportingText="One edge per line, e.g. A-B."
          />
          <ProblemInputCard
            inputSpec={colorsInputSpec}
            fallbackLabel="Number of Colors"
            value={colorsText}
            onChange={setColorsText}
            type="number"
            supportingText="Maximum number of colors allowed."
          />
          <Paper elevation={0} sx={{ p: 2, borderRadius: 2, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
            <Typography variant="subtitle2" sx={{ mb: 1, color: 'text.secondary' }}>Mode</Typography>
            <Select fullWidth size="small" value={mode} onChange={(e) => setMode(e.target.value as any)}>
              <MenuItem value="k_feasibility">k - Feasibility</MenuItem>
              <MenuItem value="minimize_colors">Minimize Colors (Chromatic Search)</MenuItem>
            </Select>
            <Box sx={{ mt: 1 }}>
              <FormControlLabel control={<Checkbox checked={useSatReduction} onChange={(e) => setUseSatReduction(e.target.checked)} />} label="Encode to SAT (teaching mode)" />
            </Box>
          </Paper>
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
              fallbackTitle="Graph Coloring"
              fallbackDescription="Assign one of k colors to each vertex so adjacent vertices differ."
              showLearningGoals
              showExamples
              showNotes
              showComplexity
            />
            <Grid container spacing={2}>
              <Grid xs={6} sm={3}><Paper sx={{ p: 2, bgcolor: 'grey.900' }}><Typography variant="caption" color="text.secondary">Vertices</Typography><Typography variant="h6" color="primary.main">{vertices.length}</Typography></Paper></Grid>
              <Grid xs={6} sm={3}><Paper sx={{ p: 2, bgcolor: 'grey.900' }}><Typography variant="caption" color="text.secondary">Edges</Typography><Typography variant="h6" color="#42a5f5">{edges.length}</Typography></Paper></Grid>
              <Grid xs={6} sm={3}><Paper sx={{ p: 2, bgcolor: 'grey.900' }}><Typography variant="caption" color="text.secondary">Colors</Typography><Typography variant="h6" color="#4caf50">{colorsText}</Typography></Paper></Grid>
              <Grid xs={6} sm={3}><Paper sx={{ p: 2, bgcolor: 'grey.900' }}><Typography variant="caption" color="text.secondary">Status</Typography><Typography variant="h6" color={isAccepted ? '#4caf50' : '#f44336'}>{frames.length > 0 ? (isAccepted ? 'COLORABLE' : 'NO COLORING') : '—'}</Typography></Paper></Grid>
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
                <Typography variant="h5" color="primary.main" sx={{ fontWeight: 'bold' }}>Graph Visualization</Typography>
                {frames.length > 0 && <AnimationControlsUI animation={animation} label="Coloring" compact />}
              </Box>

              <Box sx={{ flexGrow: 1, minHeight: 340, border: '2px dashed', borderColor: 'divider', borderRadius: 2, bgcolor: 'grey.900', p: 2, overflow: 'auto' }}>
                {frames.length === 0 ? (
                  <Typography color="text.secondary">Solve a graph coloring instance to view the color assignment search.</Typography>
                ) : (
                  <svg viewBox="0 0 440 440" width="100%" height="360" preserveAspectRatio="xMidYMid meet">
                    {layout.flatMap((source, sourceIndex) => layout.slice(sourceIndex + 1).map(target => {
                      const key = edgeKey(source.vertex, target.vertex);
                      if (!edges.some(edge => edgeKey(edge.source, edge.target) === key)) return null;
                      const isConflictEdge = Boolean(activeVertex && conflictNeighbor && ((source.vertex === activeVertex && target.vertex === conflictNeighbor) || (source.vertex === conflictNeighbor && target.vertex === activeVertex)));
                      return (
                        <line
                          key={key}
                          x1={source.x}
                          y1={source.y}
                          x2={target.x}
                          y2={target.y}
                          stroke={isConflictEdge ? '#f44336' : '#64748b'}
                          strokeWidth={isConflictEdge ? 4 : 2}
                          opacity={isConflictEdge ? 0.95 : 0.45}
                        />
                      );
                    }))}

                    {layout.map(point => {
                      const assignedColor = coloring[point.vertex];
                      const fill = assignedColor !== undefined ? (palette[assignedColor] ?? '#1e1e1e') : '#111827';
                      const isActive = activeVertex === point.vertex;
                      const isConflict = conflictNeighbor === point.vertex;
                      return (
                        <g key={point.vertex}>
                          <circle
                            cx={point.x}
                            cy={point.y}
                            r={isActive ? 22 : 18}
                            fill={fill}
                            stroke={isConflict ? '#f44336' : (isActive ? '#ffffff' : '#fdd835')}
                            strokeWidth={isActive || isConflict ? 4 : 3}
                          />
                          <text x={point.x} y={point.y - 1} textAnchor="middle" fontSize="12" fill="#ffffff" fontWeight="bold" dominantBaseline="middle">{point.vertex}</text>
                          {assignedColor !== undefined && (
                            <text x={point.x} y={point.y + 15} textAnchor="middle" fontSize="10" fill="#ffffff" fontWeight="bold" dominantBaseline="middle">C{assignedColor + 1}</text>
                          )}
                        </g>
                      );
                    })}
                  </svg>
                )}
              </Box>

              <Box sx={{ mt: 2, display: 'grid', gap: 1.25 }}>
                <Paper sx={{ p: 1.5, bgcolor: 'action.hover', border: '1px solid', borderColor: 'divider' }}>
                  <Typography variant="subtitle2" color="text.secondary">Current step</Typography>
                  <Typography variant="body2" color="text.primary">{currentFrame?.action ?? 'No steps yet'}</Typography>
                </Paper>
                <Paper sx={{ p: 1.5, bgcolor: 'action.hover', border: '1px solid', borderColor: 'divider' }}>
                  <Typography variant="subtitle2" color="text.secondary">Color assignment</Typography>
                  <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mt: 1 }}>
                    {Object.keys(coloring).length > 0 ? Object.entries(coloring).map(([vertex, colorIndex]) => (
                      <Chip key={vertex} label={`${vertex} = C${colorIndex + 1}`} size="small" sx={{ bgcolor: palette[colorIndex] ?? 'grey.700', color: '#fff' }} />
                    )) : <Typography variant="body2" color="text.secondary">No assigned colors yet.</Typography>}
                  </Box>
                </Paper>
                <Paper sx={{ p: 1.5, bgcolor: 'action.hover', border: '1px solid', borderColor: 'divider' }}>
                  <Typography variant="subtitle2" color="text.secondary">Color palette</Typography>
                  <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mt: 1 }}>
                    {palette.slice(0, colorCount || palette.length).map((color, index) => (
                      <Chip key={color} label={`C${index + 1}`} size="small" sx={{ bgcolor: color, color: '#fff' }} />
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

export default GraphColoringSolver;

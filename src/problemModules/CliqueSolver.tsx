import React, { useMemo, useState, useEffect } from 'react';
import { Box, Button, Paper, TextField, Typography, FormControlLabel, Checkbox, Select, MenuItem } from '@mui/material';
import { useAnimationPlayer } from '../hooks/useAnimationPlayer';
import { AnimationControlsUI } from '../components/AnimationControlsUI';
import { Grid } from './problemShared';

type Graph = {
  vertices: string[];
  edges: Set<string>;
};

const edgeKey = (a: string, b: string) => [a, b].sort().join('|');

const parseVertices = (value: string) => value.split(',').map(part => part.trim()).filter(Boolean);

const parseEdges = (value: string) => value.split('\n').map(line => line.trim()).filter(Boolean).map(line => {
  const [a, b] = line.split(/[-,]/).map(part => part.trim());
  return a && b ? edgeKey(a, b) : null;
}).filter((edge): edge is string => Boolean(edge));

const buildRandomCliqueExample = () => {
  const vertices = ['A', 'B', 'C', 'D', 'E', 'F'].slice(0, 5 + Math.floor(Math.random() * 2));
  const edges: string[] = [];
  for (let i = 0; i < vertices.length; i += 1) {
    for (let j = i + 1; j < vertices.length; j += 1) {
      if (Math.random() > 0.35) {
        edges.push(edgeKey(vertices[i], vertices[j]));
      }
    }
  }
  return {
    verticesText: vertices.join(', '),
    edgesText: edges.map(edge => edge.replace('|', '-')).join('\n'),
  };
};

const isClique = (subset: string[], edges: Set<string>) => subset.every((a, index) => subset.slice(index + 1).every(b => edges.has(edgeKey(a, b))));

const CliqueSolver = () => {
  const [verticesText, setVerticesText] = useState('A, B, C, D, E');
  const [edgesText, setEdgesText] = useState('A-B\nA-C\nB-C\nC-D\nD-E\nC-E');
  const [selectedAlgorithm, setSelectedAlgorithm] = useState<'brute' | 'greedy'>('brute');
  const [enableAnimation, setEnableAnimation] = useState(false);

  const handleRandomExample = () => {
    const example = buildRandomCliqueExample();
    setVerticesText(example.verticesText);
    setEdgesText(example.edgesText);
  };

  const result = useMemo(() => {
    const vertices = parseVertices(verticesText);
    const edges = new Set(parseEdges(edgesText));

    if (vertices.length < 2) {
      return {
        error: 'Provide at least two vertices.',
        graph: { vertices, edges },
        maxClique: [] as string[],
        allCliques: [] as string[][],
      };
    }

    const allCliques: string[][] = [];
    let maxClique: string[] = [];
    const totalMasks = 1 << vertices.length;

    for (let mask = 1; mask < totalMasks; mask += 1) {
      const subset = vertices.filter((_, index) => Boolean(mask & (1 << index)));
      if (isClique(subset, edges)) {
        allCliques.push(subset);
        if (subset.length > maxClique.length) {
          maxClique = subset;
        }
      }
    }

    return { error: null as string | null, graph: { vertices, edges }, maxClique, allCliques };
  }, [verticesText, edgesText]);

  const layout = result.graph.vertices.map((vertex, index) => {
    const angle = (index / Math.max(1, result.graph.vertices.length)) * Math.PI * 2 - Math.PI / 2;
    return { vertex, x: 220 + 140 * Math.cos(angle), y: 220 + 140 * Math.sin(angle) };
  });

  // Build lightweight animation steps depending on algorithm
  const animationSteps = useMemo(() => {
    const steps: { highlightNodes?: string[]; highlightEdges?: string[][]; label?: string }[] = [];
    const vertices = result.graph.vertices;
    const edges = result.graph.edges;

    if (selectedAlgorithm === 'greedy') {
      // Greedy heuristic: pick highest-degree vertex, add to clique, restrict to its neighbors
      let remaining = new Set(vertices);
      let currentClique: string[] = [];
      steps.push({ label: 'Start greedy selection' });
      while (remaining.size > 0) {
        // compute degrees within remaining
        const degs = Array.from(remaining).map(v => ({ v, deg: Array.from(remaining).filter(u => u !== v && edges.has(edgeKey(u, v))).length }));
        degs.sort((a, b) => b.deg - a.deg);
        const pick = degs[0]?.v;
        if (!pick) break;
        currentClique.push(pick);
        // highlight added node and edges
        const cliqueSet = new Set(currentClique);
        const cliqueEdges: string[][] = [];
        currentClique.forEach((a, i) => currentClique.slice(i + 1).forEach(b => cliqueEdges.push([a, b])));
        steps.push({ highlightNodes: [...cliqueSet], highlightEdges: cliqueEdges, label: `Added ${pick}` });
        // restrict remaining to nodes connected to all in current clique
        remaining = new Set(Array.from(remaining).filter(u => currentClique.every(v => u === v || edges.has(edgeKey(u, v)))));
        // remove the picked node from remaining so it isn't repeatedly picked
        remaining.delete(pick);
      }
      steps.push({ label: `Greedy complete: ${currentClique.length} vertices` });
    } else {
      // Brute: record cliques found but only for small graphs
      if (result.graph.vertices.length <= 12) {
        steps.push({ label: 'Start brute-force enumeration' });
        const verts = result.graph.vertices;
        const totalMasks = 1 << verts.length;
        for (let mask = 1; mask < totalMasks; mask++) {
          const subset = verts.filter((_, idx) => Boolean(mask & (1 << idx)));
          if (isClique(subset, result.graph.edges)) {
            steps.push({ highlightNodes: subset, highlightEdges: subset.flatMap((a, i) => subset.slice(i + 1).map(b => [a, b])), label: `Found clique: ${subset.join(',')}` });
          }
        }
        steps.push({ label: `Brute-force complete: ${steps.length} steps` });
      } else {
        steps.push({ label: 'Brute-force available for small graphs only (<=12 vertices).' });
      }
    }

    return steps;
  }, [result.graph, selectedAlgorithm]);

  // Greedy-only result for UI when greedy algorithm selected
  const greedyClique = useMemo(() => {
    const vertices = result.graph.vertices;
    const edges = result.graph.edges;
    let remaining = new Set(vertices);
    const currentClique: string[] = [];
    while (remaining.size > 0) {
      const degs = Array.from(remaining).map(v => ({ v, deg: Array.from(remaining).filter(u => u !== v && edges.has(edgeKey(u, v))).length }));
      degs.sort((a, b) => b.deg - a.deg || a.v.localeCompare(b.v));
      const pick = degs[0]?.v;
      if (!pick) break;
      currentClique.push(pick);
      remaining.delete(pick);
      remaining = new Set(Array.from(remaining).filter(u => currentClique.every(v => u === v || edges.has(edgeKey(u, v)))));
    }
    return currentClique;
  }, [result.graph]);

  const displayedMaxClique = selectedAlgorithm === 'greedy' ? greedyClique : result.maxClique;

  const animation = useAnimationPlayer(animationSteps.length);
  useEffect(() => { animation.reset(); }, [animationSteps.length]);

  return (
    <Grid container spacing={3}>
      <Grid xs={12} md={5}>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <Paper elevation={0} sx={{ p: 2, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
            <Typography variant="h6" gutterBottom color="primary.main">Vertices</Typography>
            <TextField fullWidth size="small" value={verticesText} onChange={(e) => setVerticesText(e.target.value)} helperText="Comma-separated vertex names." />
          </Paper>
          <Paper elevation={0} sx={{ p: 2, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
            <Typography variant="h6" gutterBottom color="primary.main">Edges</Typography>
            <TextField fullWidth multiline rows={9} size="small" value={edgesText} onChange={(e) => setEdgesText(e.target.value)} helperText="One edge per line, e.g. A-B." />
          </Paper>
          <Button variant="contained" onClick={handleRandomExample} sx={{ alignSelf: 'flex-start', fontWeight: 'bold' }}>
            Random Example
          </Button>
        </Box>
      </Grid>
      <Grid xs={12} md={7}>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3, height: '100%' }}>
          {result.error ? (
            <Paper elevation={0} sx={{ p: 3, borderRadius: 3, border: '1px solid', borderColor: 'error.main', bgcolor: 'rgba(211, 47, 47, 0.1)' }}>
              <Typography variant="h5" color="error" sx={{ fontWeight: 'bold' }}>Configuration Error</Typography>
              <Typography variant="body1" color="text.primary" sx={{ mt: 1 }}>{result.error}</Typography>
            </Paper>
          ) : (
            <Paper elevation={0} sx={{ p: 3, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
              <Typography variant="h5" color="primary.main" gutterBottom sx={{ fontWeight: 'bold' }}>Clique Summary</Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                This page brute-forces the maximum clique for small graphs and highlights the largest fully connected subset.
              </Typography>
              <Grid container spacing={2}>
                <Grid xs={6} sm={3}><Paper sx={{ p: 2, bgcolor: 'grey.900' }}><Typography variant="caption" color="text.secondary">Vertices</Typography><Typography variant="h6" color="primary.main">{result.graph.vertices.length}</Typography></Paper></Grid>
                <Grid xs={6} sm={3}><Paper sx={{ p: 2, bgcolor: 'grey.900' }}><Typography variant="caption" color="text.secondary">Edges</Typography><Typography variant="h6" color="#42a5f5">{result.graph.edges.size}</Typography></Paper></Grid>
                <Grid xs={6} sm={3}><Paper sx={{ p: 2, bgcolor: 'grey.900' }}><Typography variant="caption" color="text.secondary">Max Clique</Typography><Typography variant="h6" color="#4caf50">{displayedMaxClique.length}</Typography></Paper></Grid>
                <Grid xs={6} sm={3}><Paper sx={{ p: 2, bgcolor: 'grey.900' }}><Typography variant="caption" color="text.secondary">Status</Typography><Typography variant="h6" color="#ff9800">Computed</Typography></Paper></Grid>
              </Grid>
            </Paper>
          )}

          {!result.error && (
            <Paper elevation={0} sx={{ flexGrow: 1, p: 3, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper', display: 'flex', flexDirection: 'column', minHeight: 0 }}>
              <Typography variant="h5" color="primary.main" gutterBottom sx={{ fontWeight: 'bold' }}>Graph Visualization</Typography>
              <Box sx={{ display: 'flex', gap: 2, alignItems: 'center', mb: 2 }}>
                <Select value={selectedAlgorithm} onChange={(e) => setSelectedAlgorithm(e.target.value as any)} size="small">
                  <MenuItem value="brute">Brute Force</MenuItem>
                  <MenuItem value="greedy">Greedy Heuristic</MenuItem>
                </Select>
                <FormControlLabel control={<Checkbox checked={enableAnimation} onChange={(e) => setEnableAnimation(e.target.checked)} />} label="Enable animations" />
                {enableAnimation && <Box sx={{ ml: 'auto' }}><AnimationControlsUI animation={animation} label="Clique Animation" /></Box>}
              </Box>
              <Box sx={{ flexGrow: 1, minHeight: 0, border: '2px dashed', borderColor: 'divider', borderRadius: 2, bgcolor: 'grey.900', overflow: 'auto', p: 2 }}>
                <svg viewBox="0 0 440 440" width="100%" height="360" preserveAspectRatio="xMidYMid meet">
                  {(() => {
                    const step = enableAnimation ? (animationSteps[animation.currentStep] ?? {}) : undefined;
                    const highlightNodes = enableAnimation ? (step.highlightNodes ?? []) : result.maxClique;
                    const highlightEdges = enableAnimation ? (step.highlightEdges ?? []) : result.maxClique.flatMap((a, i) => result.maxClique.slice(i + 1).map(b => [a, b]));

                    const edgeElements = layout.flatMap((source, sourceIndex) => layout.slice(sourceIndex + 1).map(target => {
                      const key = edgeKey(source.vertex, target.vertex);
                      if (!result.graph.edges.has(key)) return null;
                      const highlight = highlightEdges.some(([a, b]) => (a === source.vertex && b === target.vertex) || (a === target.vertex && b === source.vertex));
                      return <line key={key} x1={source.x} y1={source.y} x2={target.x} y2={target.y} stroke={highlight ? '#4caf50' : '#64748b'} strokeWidth={highlight ? 5 : 2} opacity={highlight ? 0.95 : 0.5} />;
                    }));

                    const nodeElements = layout.map(point => {
                      const inClique = highlightNodes.includes(point.vertex);
                      return (
                        <g key={point.vertex}>
                          <circle cx={point.x} cy={point.y} r={inClique ? 20 : 16} fill={inClique ? '#1e1e1e' : '#111827'} stroke={inClique ? '#4caf50' : '#fdd835'} strokeWidth="3" />
                          <text x={point.x} y={point.y} textAnchor="middle" fontSize="12" fill="#ffffff" fontWeight="bold" dominantBaseline="middle">{point.vertex}</text>
                        </g>
                      );
                    });

                    return [...edgeElements, ...nodeElements];
                  })()}
                </svg>
              </Box>

              <Box sx={{ mt: 2, display: 'grid', gap: 1.25 }}>
                <Paper sx={{ p: 1.5, bgcolor: 'action.hover', border: '1px solid', borderColor: 'divider' }}>
                  <Typography variant="subtitle2" color="text.secondary">Maximum clique</Typography>
                  <Typography variant="body2" color="text.primary">{displayedMaxClique.length > 0 ? displayedMaxClique.join(' → ') : 'None'}</Typography>
                </Paper>
                <Paper sx={{ p: 1.5, bgcolor: 'action.hover', border: '1px solid', borderColor: 'divider', maxHeight: 180, overflowY: 'auto' }}>
                  <Typography variant="subtitle2" color="text.secondary">Clique count</Typography>
                  <Typography variant="body2" color="text.primary">{selectedAlgorithm === 'brute' ? `${result.allCliques.length} cliques found by brute force` : 'Greedy heuristic result'}</Typography>
                </Paper>
              </Box>
            </Paper>
          )}
        </Box>
      </Grid>
    </Grid>
  );
};

export default CliqueSolver;
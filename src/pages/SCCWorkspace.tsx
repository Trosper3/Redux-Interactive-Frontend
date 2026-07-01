import React, { useState } from 'react';
import { Box, Paper, Button, TextField, Typography, CircularProgress, Alert, Chip, Divider } from '@mui/material';
import TopBanner from '../components/TopBanner';

const EXAMPLES = [
  {
    label: 'Example A',
    nodes: '1,2,3,4,5',
    edges: '1,2\n2,3\n3,1\n3,4\n4,5\n5,4',
  },
  {
    label: 'Example B',
    nodes: 'a,b,c,d',
    edges: 'a,b\nb,c\nc,a\nb,d',
  },
  {
    label: 'Example C',
    nodes: '0,1,2,3,4,5',
    edges: '0,1\n1,2\n2,0\n1,3\n3,4\n4,5\n5,3',
  },
];

function buildInstance(nodes: string, edges: string): string {
  const nodeStr = `{${nodes.split(',').map(s => s.trim()).filter(Boolean).join(',')}}`;
  const edgeList = edges.split('\n')
    .map(l => l.trim()).filter(Boolean)
    .map(l => {
      const parts = l.split(',').map(s => s.trim());
      if (parts.length >= 2) return `(${parts[0]},${parts[1]})`;
      return null;
    }).filter(Boolean);
  return `(${nodeStr},{${edgeList.join(',')}})`;
}

function parseSCCs(raw: string): string[][] {
  const results: string[][] = [];
  const inner = raw.trim().replace(/^\{/, '').replace(/\}$/, '');
  if (!inner) return results;
  let depth = 0, current = '';
  for (const ch of inner + ',') {
    if (ch === ',' && depth === 0) {
      if (current.trim()) {
        const members = current.trim().replace(/^\{/, '').replace(/\}$/, '')
          .split(',').map(s => s.trim()).filter(Boolean);
        results.push(members);
      }
      current = '';
    } else {
      if (ch === '{') depth++; else if (ch === '}') depth--;
      current += ch;
    }
  }
  return results;
}

const SCC_COLORS = ['#1976d2', '#388e3c', '#f57c00', '#7b1fa2', '#c62828', '#00796b'];

const SCCWorkspace: React.FC = () => {
  const [nodes, setNodes] = useState(EXAMPLES[0].nodes);
  const [edges, setEdges] = useState(EXAMPLES[0].edges);
  const [rawResult, setRawResult] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasSolved, setHasSolved] = useState(false);

  const loadExample = (ex: typeof EXAMPLES[number]) => {
    setNodes(ex.nodes); setEdges(ex.edges);
    setRawResult(null); setHasSolved(false); setError(null);
  };

  const handleSolve = async () => {
    if (!nodes.trim()) { setError('Nodes are required.'); return; }
    setIsLoading(true); setError(null); setRawResult(null); setHasSolved(true);
    try {
      const instance = buildInstance(nodes, edges);
      const res = await fetch('/csharp-api/ProblemProvider/solve?solver=KosarajuSolver', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(instance),
      });
      if (!res.ok) throw new Error(`C# backend (${res.status}): ${await res.text().catch(() => '')}`);
      const data: string = await res.json();
      setRawResult(data);
    } catch (e: any) {
      setError(e.message ?? 'Solver failed');
    } finally {
      setIsLoading(false);
    }
  };

  const sccs = rawResult ? parseSCCs(rawResult) : [];

  return (
    <Box sx={{ bgcolor: 'background.default', minHeight: '100vh', pb: 4 }}>
      <TopBanner title="Strongly Connected Components (Kosaraju)" />
      <Box sx={{ maxWidth: 940, mx: 'auto', px: 2, pt: 2 }}>

        <Paper elevation={0} sx={{ p: 2, mb: 2, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
          <Typography variant="subtitle2" color="primary" sx={{ mb: 1, fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.5 }}>
            Directed Graph Input
          </Typography>
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1.5 }}>
            Find all maximal subsets of vertices where every vertex can reach every other vertex via directed edges.
          </Typography>
          <Box sx={{ display: 'flex', gap: 1, mb: 1.5, flexWrap: 'wrap' }}>
            {EXAMPLES.map((ex, i) => (
              <Chip key={i} label={ex.label} size="small" onClick={() => loadExample(ex)} sx={{ cursor: 'pointer' }} />
            ))}
          </Box>
          <Box sx={{ mb: 1.5 }}>
            <Typography variant="caption" color="text.secondary">Nodes (comma-separated)</Typography>
            <TextField size="small" value={nodes} onChange={e => setNodes(e.target.value)}
              fullWidth sx={{ mt: 0.5 }} inputProps={{ style: { fontFamily: 'monospace' } }} />
          </Box>
          <Box>
            <Typography variant="caption" color="text.secondary">Edges (one per line: u,v — directed u→v)</Typography>
            <TextField multiline minRows={4} maxRows={10} value={edges}
              onChange={e => setEdges(e.target.value)} fullWidth size="small" sx={{ mt: 0.5 }}
              inputProps={{ style: { fontFamily: 'monospace', fontSize: '0.85rem' } }}
              placeholder="1,2&#10;2,3&#10;3,1&#10;3,4" />
          </Box>
        </Paper>

        <Paper elevation={0} sx={{ p: 2, mb: 2, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
          <Typography variant="subtitle2" color="primary" sx={{ mb: 1.5, fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.5 }}>
            Controls
          </Typography>
          <Button variant="contained" onClick={handleSolve} disabled={isLoading} sx={{ fontWeight: 'bold', minWidth: 100 }}>
            {isLoading ? <CircularProgress size={20} color="inherit" /> : 'Solve'}
          </Button>
        </Paper>

        {error && <Alert severity="error" sx={{ mb: 2, borderRadius: 2 }}>{error}</Alert>}

        {hasSolved && rawResult && (
          <Paper elevation={0} sx={{ p: 2, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
            <Typography variant="subtitle2" color="primary" sx={{ mb: 1.5, fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.5 }}>
              Result
            </Typography>
            <Typography variant="h5" sx={{ fontWeight: 'bold', color: 'success.main', mb: 1.5 }}>
              {sccs.length} strongly connected component{sccs.length !== 1 ? 's' : ''}
            </Typography>
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
              {sccs.map((scc, i) => (
                <Box key={i} sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                  <Typography variant="caption" color="text.secondary" sx={{ minWidth: 60, fontWeight: 600 }}>
                    SCC {i + 1}:
                  </Typography>
                  {scc.map((v, j) => (
                    <Chip key={j} label={v} size="small"
                      sx={{ fontFamily: 'monospace', fontWeight: 'bold', bgcolor: SCC_COLORS[i % SCC_COLORS.length], color: '#fff' }} />
                  ))}
                  {scc.length === 1 && (
                    <Typography variant="caption" color="text.secondary">(trivial — no self-loop)</Typography>
                  )}
                </Box>
              ))}
            </Box>
            <Divider sx={{ my: 1.5 }} />
            <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.5, display: 'block', mb: 0.5 }}>
              Raw Output
            </Typography>
            <Typography variant="body2" sx={{ fontFamily: 'monospace', color: 'text.secondary' }}>
              {rawResult}
            </Typography>
          </Paper>
        )}
      </Box>
    </Box>
  );
};

export default SCCWorkspace;

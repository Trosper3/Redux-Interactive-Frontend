import React, { useState } from 'react';
import { Box, Paper, Button, TextField, Typography, CircularProgress, Alert, Chip, Divider } from '@mui/material';
import TopBanner from '../components/TopBanner';

const EXAMPLES = [
  {
    label: 'Example A',
    nodes: '1,2,3,4',
    edges: '1,2,1\n2,3,2\n3,4,1\n1,4,2\n1,3,3',
  },
  {
    label: 'Example B',
    nodes: 'a,b,c,d,e',
    edges: 'a,b,4\na,c,2\nb,c,1\nb,d,5\nc,d,8\nc,e,10\nd,e,2',
  },
  {
    label: 'Example C',
    nodes: '1,2,3,4,5,6',
    edges: '1,2,7\n1,4,5\n2,3,8\n2,4,9\n2,5,7\n3,5,5\n4,5,15\n4,6,6\n5,6,8',
  },
];

function buildInstance(nodes: string, edges: string): string {
  const nodeStr = `{${nodes.split(',').map(s => s.trim()).filter(Boolean).join(',')}}`;
  const edgeList = edges.split('\n')
    .map(l => l.trim()).filter(Boolean)
    .map(l => {
      const parts = l.split(',').map(s => s.trim());
      if (parts.length >= 3) return `({${parts[0]},${parts[1]}},${parts[2]})`;
      return null;
    }).filter(Boolean);
  return `(${nodeStr},{${edgeList.join(',')}})`;
}

function parseEdges(raw: string): Array<[string, string]> {
  const inner = raw.trim().replace(/^\{/, '').replace(/\}$/, '');
  if (!inner) return [];
  const results: Array<[string, string]> = [];
  let depth = 0, current = '';
  for (const ch of inner + ',') {
    if (ch === ',' && depth === 0) {
      const token = current.trim().replace(/^\{/, '').replace(/\}$/, '');
      const parts = token.split(',').map(s => s.trim());
      if (parts.length === 2) results.push([parts[0], parts[1]]);
      current = '';
    } else {
      if (ch === '{') depth++; else if (ch === '}') depth--;
      current += ch;
    }
  }
  return results;
}

const MSTWorkspace: React.FC = () => {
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
      const res = await fetch('/csharp-api/ProblemProvider/solve?solver=KruskalSolver', {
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

  const mstEdges = rawResult && rawResult !== '{}' ? parseEdges(rawResult) : [];
  const found = mstEdges.length > 0;

  return (
    <Box sx={{ bgcolor: 'background.default', minHeight: '100vh', pb: 4 }}>
      <TopBanner title="Minimum Spanning Tree (Kruskal)" />
      <Box sx={{ maxWidth: 940, mx: 'auto', px: 2, pt: 2 }}>

        <Paper elevation={0} sx={{ p: 2, mb: 2, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
          <Typography variant="subtitle2" color="primary" sx={{ mb: 1.5, fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.5 }}>
            Graph Input
          </Typography>
          <Box sx={{ display: 'flex', gap: 1, mb: 1.5, flexWrap: 'wrap' }}>
            {EXAMPLES.map((ex, i) => (
              <Chip key={i} label={ex.label} size="small" onClick={() => loadExample(ex)} sx={{ cursor: 'pointer' }} />
            ))}
          </Box>
          <Box>
            <Typography variant="caption" color="text.secondary">Nodes (comma-separated)</Typography>
            <TextField size="small" value={nodes} onChange={e => setNodes(e.target.value)}
              fullWidth sx={{ mt: 0.5, mb: 1.5 }} inputProps={{ style: { fontFamily: 'monospace' } }} />
          </Box>
          <Box>
            <Typography variant="caption" color="text.secondary">Edges (one per line: u,v,weight — undirected)</Typography>
            <TextField multiline minRows={4} maxRows={10} value={edges}
              onChange={e => setEdges(e.target.value)} fullWidth size="small" sx={{ mt: 0.5 }}
              inputProps={{ style: { fontFamily: 'monospace', fontSize: '0.85rem' } }}
              placeholder="1,2,4&#10;2,3,2&#10;1,3,7" />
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
            {found ? (
              <>
                <Typography variant="h5" sx={{ fontWeight: 'bold', color: 'success.main', mb: 1.5 }}>
                  ✓ MST found ({mstEdges.length} edge{mstEdges.length !== 1 ? 's' : ''})
                </Typography>
                <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', mb: 1 }}>
                  {mstEdges.map(([u, v], i) => (
                    <Chip key={i} label={`{${u}, ${v}}`} size="small" color="primary"
                      sx={{ fontFamily: 'monospace', fontWeight: 'bold' }} />
                  ))}
                </Box>
              </>
            ) : (
              <Typography variant="h5" sx={{ fontWeight: 'bold', color: 'error.main' }}>
                ✗ No spanning tree found
              </Typography>
            )}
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

export default MSTWorkspace;

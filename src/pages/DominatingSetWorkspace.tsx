import React, { useState } from 'react';
import { Box, Paper, Button, TextField, Typography, CircularProgress, Alert, Chip, Divider } from '@mui/material';
import TopBanner from '../components/TopBanner';

const EXAMPLES = [
  {
    label: 'Example A',
    nodes: '0,1,2,3,4',
    edges: '1,0\n0,3\n1,2\n2,4\n1,3\n3,4\n4,1',
    k: '2',
  },
  {
    label: 'Example B',
    nodes: '1,2,3,4,5',
    edges: '1,2\n2,3\n3,4\n4,5\n1,5',
    k: '2',
  },
  {
    label: 'Example C',
    nodes: 'a,b,c,d,e,f',
    edges: 'a,b\nb,c\nc,d\nd,e\ne,f\nf,a\na,d',
    k: '2',
  },
];

function buildInstance(nodes: string, edges: string, k: string): string {
  const nodeStr = `{${nodes.split(',').map(s => s.trim()).filter(Boolean).join(',')}}`;
  const edgeList = edges.split('\n')
    .map(l => l.trim()).filter(Boolean)
    .map(l => {
      const parts = l.split(',').map(s => s.trim());
      if (parts.length >= 2) return `{${parts[0]},${parts[1]}}`;
      return null;
    }).filter(Boolean);
  const edgeStr = `{${edgeList.join(',')}}`;
  return `((${nodeStr},${edgeStr}),${k.trim()})`;
}

function parseNodes(raw: string): string[] {
  const inner = raw.trim().replace(/^\{/, '').replace(/\}$/, '');
  if (!inner) return [];
  return inner.split(',').map(s => s.trim()).filter(Boolean);
}

const DominatingSetWorkspace: React.FC = () => {
  const [nodes, setNodes] = useState(EXAMPLES[0].nodes);
  const [edges, setEdges] = useState(EXAMPLES[0].edges);
  const [k, setK] = useState(EXAMPLES[0].k);
  const [rawResult, setRawResult] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasSolved, setHasSolved] = useState(false);

  const loadExample = (ex: typeof EXAMPLES[number]) => {
    setNodes(ex.nodes); setEdges(ex.edges); setK(ex.k);
    setRawResult(null); setHasSolved(false); setError(null);
  };

  const handleSolve = async () => {
    if (!nodes.trim() || !k.trim()) { setError('Nodes and k are required.'); return; }
    setIsLoading(true); setError(null); setRawResult(null); setHasSolved(true);
    try {
      const instance = buildInstance(nodes, edges, k);
      const res = await fetch('/csharp-api/ProblemProvider/solve?solver=DominatingSetSolver', {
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

  const domSet = rawResult ? parseNodes(rawResult) : [];
  const found = domSet.length > 0;

  return (
    <Box sx={{ bgcolor: 'background.default', minHeight: '100vh', pb: 4 }}>
      <TopBanner title="Dominating Set" />
      <Box sx={{ maxWidth: 940, mx: 'auto', px: 2, pt: 2 }}>

        <Paper elevation={0} sx={{ p: 2, mb: 2, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
          <Typography variant="subtitle2" color="primary" sx={{ mb: 1, fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.5 }}>
            Graph Input
          </Typography>
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1.5 }}>
            Find a subset <em>D</em> of at most <em>k</em> vertices such that every vertex is either in <em>D</em> or has a neighbor in <em>D</em>.
          </Typography>
          <Box sx={{ display: 'flex', gap: 1, mb: 1.5, flexWrap: 'wrap' }}>
            {EXAMPLES.map((ex, i) => (
              <Chip key={i} label={ex.label} size="small" onClick={() => loadExample(ex)} sx={{ cursor: 'pointer' }} />
            ))}
          </Box>
          <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
            <Box sx={{ flex: 1, minWidth: 200 }}>
              <Typography variant="caption" color="text.secondary">Nodes (comma-separated)</Typography>
              <TextField size="small" value={nodes} onChange={e => setNodes(e.target.value)}
                fullWidth sx={{ mt: 0.5 }} inputProps={{ style: { fontFamily: 'monospace' } }} />
            </Box>
            <Box>
              <Typography variant="caption" color="text.secondary">k (set size)</Typography>
              <TextField size="small" type="number" value={k} onChange={e => setK(e.target.value)}
                sx={{ mt: 0.5, width: 100 }} />
            </Box>
          </Box>
          <Box sx={{ mt: 1.5 }}>
            <Typography variant="caption" color="text.secondary">Edges (one per line: u,v — undirected)</Typography>
            <TextField multiline minRows={4} maxRows={10} value={edges}
              onChange={e => setEdges(e.target.value)} fullWidth size="small" sx={{ mt: 0.5 }}
              inputProps={{ style: { fontFamily: 'monospace', fontSize: '0.85rem' } }}
              placeholder="0,1&#10;1,2&#10;2,3" />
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
                  ✓ Dominating set of size {domSet.length} found
                </Typography>
                <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                  {domSet.map((v, i) => (
                    <Chip key={i} label={v} size="small" color="primary"
                      sx={{ fontFamily: 'monospace', fontWeight: 'bold' }} />
                  ))}
                </Box>
              </>
            ) : (
              <Typography variant="h5" sx={{ fontWeight: 'bold', color: 'error.main' }}>
                ✗ No dominating set of size ≤ {k} exists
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

export default DominatingSetWorkspace;

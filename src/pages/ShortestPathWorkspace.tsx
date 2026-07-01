import React, { useState } from 'react';
import { Box, Paper, Button, TextField, Typography, CircularProgress, Alert, Chip, Divider } from '@mui/material';
import TopBanner from '../components/TopBanner';

const EXAMPLES = [
  {
    label: 'Example A',
    nodes: '1,2,3,4,5',
    edges: '1,2,4\n1,3,2\n2,3,1\n3,5,7\n2,4,3\n4,5,9',
    source: '1',
    target: '5',
  },
  {
    label: 'Example B',
    nodes: 'a,b,c,d',
    edges: 'a,b,1\na,c,4\nb,c,2\nb,d,5\nc,d,1',
    source: 'a',
    target: 'd',
  },
  {
    label: 'Example C',
    nodes: 's,t,u,v,w',
    edges: 's,t,10\ns,u,3\nu,t,4\nu,v,8\nt,v,2\nv,w,5\nt,w,2',
    source: 's',
    target: 'w',
  },
];

function buildInstance(nodes: string, edges: string, source: string, target: string): string {
  const nodeStr = `{${nodes.split(',').map(s => s.trim()).filter(Boolean).join(',')}}`;
  const edgeList = edges.split('\n')
    .map(l => l.trim()).filter(Boolean)
    .map(l => {
      const parts = l.split(',').map(s => s.trim());
      if (parts.length === 3) return `({${parts[0]},${parts[1]}},${parts[2]})`;
      if (parts.length === 2) return `({${parts[0]},${parts[1]}},1)`;
      return null;
    }).filter(Boolean);
  const edgeStr = `{${edgeList.join(',')}}`;
  const graphStr = `(${nodeStr},${edgeStr})`;
  return `(${graphStr},${source.trim()},${target.trim()})`;
}

function parsePath(raw: string): string[] {
  const inner = raw.trim().replace(/^\{/, '').replace(/\}$/, '');
  if (!inner) return [];
  return inner.split(',').map(s => s.trim()).filter(Boolean);
}

const ShortestPathWorkspace: React.FC = () => {
  const [nodes, setNodes] = useState(EXAMPLES[0].nodes);
  const [edges, setEdges] = useState(EXAMPLES[0].edges);
  const [source, setSource] = useState(EXAMPLES[0].source);
  const [target, setTarget] = useState(EXAMPLES[0].target);
  const [rawResult, setRawResult] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasSolved, setHasSolved] = useState(false);

  const loadExample = (ex: typeof EXAMPLES[number]) => {
    setNodes(ex.nodes); setEdges(ex.edges); setSource(ex.source); setTarget(ex.target);
    setRawResult(null); setHasSolved(false); setError(null);
  };

  const handleSolve = async () => {
    if (!nodes.trim() || !source.trim() || !target.trim()) {
      setError('Nodes, source, and target are required.'); return;
    }
    setIsLoading(true); setError(null); setRawResult(null); setHasSolved(true);
    try {
      const instance = buildInstance(nodes, edges, source, target);
      const res = await fetch('/csharp-api/ProblemProvider/solve?solver=DijkstraSolver', {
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

  const path = rawResult ? parsePath(rawResult) : [];
  const found = path.length > 0;

  return (
    <Box sx={{ bgcolor: 'background.default', minHeight: '100vh', pb: 4 }}>
      <TopBanner title="Shortest Path (Dijkstra)" />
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
          <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
            <Box sx={{ flex: 1, minWidth: 200 }}>
              <Typography variant="caption" color="text.secondary">Nodes (comma-separated)</Typography>
              <TextField size="small" value={nodes} onChange={e => setNodes(e.target.value)}
                fullWidth sx={{ mt: 0.5 }} inputProps={{ style: { fontFamily: 'monospace' } }} />
            </Box>
            <Box>
              <Typography variant="caption" color="text.secondary">Source node</Typography>
              <TextField size="small" value={source} onChange={e => setSource(e.target.value)}
                sx={{ mt: 0.5, width: 120 }} inputProps={{ style: { fontFamily: 'monospace' } }} />
            </Box>
            <Box>
              <Typography variant="caption" color="text.secondary">Target node</Typography>
              <TextField size="small" value={target} onChange={e => setTarget(e.target.value)}
                sx={{ mt: 0.5, width: 120 }} inputProps={{ style: { fontFamily: 'monospace' } }} />
            </Box>
          </Box>
          <Box sx={{ mt: 1.5 }}>
            <Typography variant="caption" color="text.secondary">Edges (one per line: u,v,weight)</Typography>
            <TextField multiline minRows={4} maxRows={10} value={edges}
              onChange={e => setEdges(e.target.value)} fullWidth size="small" sx={{ mt: 0.5 }}
              inputProps={{ style: { fontFamily: 'monospace', fontSize: '0.85rem' } }}
              placeholder="1,2,4&#10;1,3,2&#10;2,3,1" />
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
                  ✓ Path found
                </Typography>
                <Box sx={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 0.5, mb: 1.5 }}>
                  {path.map((node, i) => (
                    <React.Fragment key={i}>
                      <Chip label={node} size="small" color={i === 0 || i === path.length - 1 ? 'primary' : 'default'}
                        sx={{ fontFamily: 'monospace', fontWeight: 'bold' }} />
                      {i < path.length - 1 && (
                        <Typography variant="body2" sx={{ color: 'text.secondary', mx: 0.25 }}>→</Typography>
                      )}
                    </React.Fragment>
                  ))}
                </Box>
                <Typography variant="body2" color="text.secondary">
                  {path.length - 1} hop{path.length !== 2 ? 's' : ''} from <strong>{source}</strong> to <strong>{target}</strong>
                </Typography>
              </>
            ) : (
              <Typography variant="h5" sx={{ fontWeight: 'bold', color: 'error.main' }}>
                ✗ No path found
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

export default ShortestPathWorkspace;

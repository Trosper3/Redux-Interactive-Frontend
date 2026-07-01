import React, { useState, useMemo } from 'react';
import { Box, Paper, Button, TextField, Typography, CircularProgress, Alert, Chip, Table, TableBody, TableCell, TableHead, TableRow, TableContainer } from '@mui/material';
import TopBanner from '../components/TopBanner';

const EXAMPLES = [
  { a: 'horse', b: 'ros' },
  { a: 'intention', b: 'execution' },
  { a: 'kitten', b: 'sitting' },
  { a: 'saturday', b: 'sunday' },
];

function buildDPTable(a: string, b: string): number[][] {
  const m = a.length, n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, (_, i) =>
    Array.from({ length: n + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0))
  );
  for (let i = 1; i <= m; i++)
    for (let j = 1; j <= n; j++)
      dp[i][j] = a[i - 1] === b[j - 1] ? dp[i - 1][j - 1] : 1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]);
  return dp;
}

const EditDistanceWorkspace: React.FC = () => {
  const [strA, setStrA] = useState('horse');
  const [strB, setStrB] = useState('ros');
  const [rawResult, setRawResult] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasSolved, setHasSolved] = useState(false);

  const dpTable = useMemo(() => (hasSolved && rawResult ? buildDPTable(strA, strB) : null), [hasSolved, rawResult, strA, strB]);
  const distance = rawResult ? parseInt(rawResult.trim(), 10) : null;

  const handleSolve = async () => {
    if (!strA.trim() || !strB.trim()) { setError('Both strings are required.'); return; }
    setIsLoading(true); setError(null); setRawResult(null); setHasSolved(true);
    try {
      const instance = `(${strA.trim()}, ${strB.trim()})`;
      const res = await fetch('/csharp-api/ProblemProvider/solve?solver=EditDistanceDPSolver', {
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

  const colHeaders = ['', ...(strB ? Array.from(strB) : [])];
  const rowHeaders = ['', ...(strA ? Array.from(strA) : [])];

  return (
    <Box sx={{ bgcolor: 'background.default', minHeight: '100vh', pb: 4 }}>
      <TopBanner title="Edit Distance" />
      <Box sx={{ maxWidth: 940, mx: 'auto', px: 2, pt: 2 }}>

        <Paper elevation={0} sx={{ p: 2, mb: 2, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
          <Typography variant="subtitle2" color="primary" sx={{ mb: 1.5, fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.5 }}>
            Input
          </Typography>
          <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
            <Box>
              <Typography variant="caption" color="text.secondary">Source string</Typography>
              <TextField size="small" value={strA} onChange={e => setStrA(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && handleSolve()}
                sx={{ display: 'block', mt: 0.5, width: 220 }} />
            </Box>
            <Box>
              <Typography variant="caption" color="text.secondary">Target string</Typography>
              <TextField size="small" value={strB} onChange={e => setStrB(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && handleSolve()}
                sx={{ display: 'block', mt: 0.5, width: 220 }} />
            </Box>
          </Box>
          <Box sx={{ display: 'flex', gap: 1, mt: 1.5, flexWrap: 'wrap' }}>
            {EXAMPLES.map((ex, i) => (
              <Chip key={i} label={`"${ex.a}" → "${ex.b}"`} size="small" onClick={() => { setStrA(ex.a); setStrB(ex.b); }}
                sx={{ cursor: 'pointer', fontSize: '0.72rem' }} />
            ))}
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

        {hasSolved && distance !== null && dpTable && (
          <Paper elevation={0} sx={{ p: 2, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
            <Typography variant="subtitle2" color="primary" sx={{ mb: 1.5, fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.5 }}>
              Result
            </Typography>
            <Typography variant="h4" sx={{ fontWeight: 'bold', color: 'success.main', fontFamily: 'monospace', mb: 0.5 }}>
              Distance: {distance}
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
              "{strA}" → "{strB}" requires {distance} edit operation{distance !== 1 ? 's' : ''}.
            </Typography>

            <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.5, display: 'block', mb: 0.5 }}>
              DP Table
            </Typography>
            <TableContainer sx={{ maxWidth: '100%', overflowX: 'auto' }}>
              <Table size="small" sx={{ fontFamily: 'monospace' }}>
                <TableHead>
                  <TableRow>
                    {['', '', ...Array.from(strB)].map((ch, j) => (
                      <TableCell key={j} align="center" sx={{ fontWeight: 'bold', color: 'primary.main', p: 0.5, minWidth: 32, fontFamily: 'monospace' }}>
                        {ch}
                      </TableCell>
                    ))}
                  </TableRow>
                </TableHead>
                <TableBody>
                  {dpTable.map((row, i) => (
                    <TableRow key={i}>
                      <TableCell sx={{ fontWeight: 'bold', color: 'primary.main', p: 0.5, fontFamily: 'monospace' }}>
                        {i === 0 ? '' : strA[i - 1]}
                      </TableCell>
                      {row.map((cell, j) => {
                        const isOptimal = i === dpTable.length - 1 && j === row.length - 1;
                        return (
                          <TableCell key={j} align="center" sx={{
                            p: 0.5, fontFamily: 'monospace', fontSize: '0.85rem',
                            bgcolor: isOptimal ? 'success.main' : cell === 0 ? 'action.hover' : undefined,
                            color: isOptimal ? 'success.contrastText' : undefined,
                            fontWeight: isOptimal ? 'bold' : undefined,
                          }}>
                            {cell}
                          </TableCell>
                        );
                      })}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </Paper>
        )}
      </Box>
    </Box>
  );
};

export default EditDistanceWorkspace;

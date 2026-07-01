import React, { useState } from 'react';
import { Box, Paper, Button, TextField, Typography, CircularProgress, Alert, Chip } from '@mui/material';
import TopBanner from '../components/TopBanner';

const EXAMPLES = [
  { label: '100', value: '100' },
  { label: '360', value: '360' },
  { label: '7919', value: '7919' },
  { label: '87625999', value: '87625999' },
];

function parseFactors(raw: string): number[] {
  const inner = raw.trim().replace(/^\(/, '').replace(/\)$/, '');
  return inner.split(',').map(s => parseInt(s.trim(), 10)).filter(n => !isNaN(n));
}

const PrimeFactorWorkspace: React.FC = () => {
  const [value, setValue] = useState('360');
  const [rawResult, setRawResult] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasSolved, setHasSolved] = useState(false);

  const handleSolve = async () => {
    const n = parseInt(value.trim(), 10);
    if (isNaN(n) || n < 2) { setError('Enter an integer ≥ 2.'); return; }
    setIsLoading(true); setError(null); setRawResult(null); setHasSolved(true);
    try {
      const res = await fetch('/csharp-api/ProblemProvider/solve?solver=PrimeFactorSolver', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(String(n)),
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

  const factors = rawResult ? parseFactors(rawResult) : [];
  const uniqueFactors = [...new Set(factors)];
  const factorization = uniqueFactors.map(p => {
    const exp = factors.filter(f => f === p).length;
    return exp > 1 ? `${p}^${exp}` : `${p}`;
  }).join(' × ');

  return (
    <Box sx={{ bgcolor: 'background.default', minHeight: '100vh', pb: 4 }}>
      <TopBanner title="Prime Factorization" />
      <Box sx={{ maxWidth: 940, mx: 'auto', px: 2, pt: 2 }}>

        <Paper elevation={0} sx={{ p: 2, mb: 2, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
          <Typography variant="subtitle2" color="primary" sx={{ mb: 1.5, fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.5 }}>
            Input
          </Typography>
          <Box sx={{ display: 'flex', gap: 2, alignItems: 'flex-end', flexWrap: 'wrap' }}>
            <Box>
              <Typography variant="caption" color="text.secondary">Integer to factorize</Typography>
              <TextField size="small" type="number" value={value} onChange={e => setValue(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && handleSolve()}
                sx={{ display: 'block', mt: 0.5, width: 200 }} />
            </Box>
          </Box>
          <Box sx={{ display: 'flex', gap: 1, mt: 1.5, flexWrap: 'wrap' }}>
            {EXAMPLES.map(ex => (
              <Chip key={ex.label} label={ex.label} size="small" onClick={() => setValue(ex.value)}
                sx={{ cursor: 'pointer', fontSize: '0.75rem' }} />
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

        {hasSolved && rawResult && (
          <Paper elevation={0} sx={{ p: 2, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
            <Typography variant="subtitle2" color="primary" sx={{ mb: 1.5, fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.5 }}>
              Result
            </Typography>
            <Typography variant="h4" sx={{ fontWeight: 'bold', color: 'success.main', fontFamily: 'monospace', mb: 1 }}>
              {value} = {factorization || rawResult}
            </Typography>
            <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', mt: 1.5 }}>
              {factors.map((f, i) => (
                <Chip key={i} label={f} size="small" color="primary" sx={{ fontFamily: 'monospace', fontWeight: 'bold' }} />
              ))}
            </Box>
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1.5 }}>
              {factors.length} prime factor{factors.length !== 1 ? 's' : ''} (with repetition)
            </Typography>
          </Paper>
        )}
      </Box>
    </Box>
  );
};

export default PrimeFactorWorkspace;

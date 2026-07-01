import React, { useState, useMemo } from 'react';
import { Box, Paper, Button, TextField, Typography, CircularProgress, Alert, Chip, Divider } from '@mui/material';
import TopBanner from '../components/TopBanner';

const EXAMPLES = [
  {
    label: 'Satisfiable',
    formula: '(x1 | !x2 | x3) & (!x1 | x3 | x1) & (x2 | !x3 | !x1)',
  },
  {
    label: '3 clauses',
    formula: '(x1 | x2 | x3) & (!x1 | !x2 | x3) & (x1 | !x2 | !x3)',
  },
  {
    label: 'Pigeonhole (unsat)',
    formula: '(x1 | x2) & (x3 | x4) & (!x1 | !x3) & (!x1 | !x4) & (!x2 | !x3) & (!x2 | !x4)',
  },
];

function extractVariables(formula: string): string[] {
  const matches = formula.match(/\b(x\d+|[a-zA-Z][a-zA-Z0-9]*)\b/g) ?? [];
  const vars = [...new Set(matches.filter(m => !['and', 'or', 'not', 'true', 'false'].includes(m.toLowerCase())))];
  return vars.sort((a, b) => {
    const na = parseInt(a.replace(/\D/g, ''), 10);
    const nb = parseInt(b.replace(/\D/g, ''), 10);
    return isNaN(na) || isNaN(nb) ? a.localeCompare(b) : na - nb;
  });
}

function parseAssignment(raw: string): Record<string, boolean> | null {
  try {
    const inner = raw.trim().replace(/^\(/, '').replace(/\)$/, '');
    const result: Record<string, boolean> = {};
    inner.split(',').forEach(part => {
      const m = part.trim().match(/^(\w+)[=:](\w+)$/);
      if (m) result[m[1]] = m[2].toLowerCase() === 'true' || m[2] === '1' || m[2].toLowerCase() === 't';
    });
    return Object.keys(result).length > 0 ? result : null;
  } catch { return null; }
}

const SatThreeWorkspace: React.FC = () => {
  const [formula, setFormula] = useState(EXAMPLES[0].formula);
  const [rawResult, setRawResult] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasSolved, setHasSolved] = useState(false);

  const variables = useMemo(() => extractVariables(formula), [formula]);
  const assignment = rawResult ? parseAssignment(rawResult) : null;
  const isSat = rawResult && !rawResult.trim().toLowerCase().startsWith('no solution');

  const handleSolve = async () => {
    if (!formula.trim()) { setError('Enter a 3-CNF formula.'); return; }
    setIsLoading(true); setError(null); setRawResult(null); setHasSolved(true);
    try {
      const res = await fetch('/csharp-api/ProblemProvider/solve?solver=Sat3BacktrackingSolver', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formula.trim()),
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

  return (
    <Box sx={{ bgcolor: 'background.default', minHeight: '100vh', pb: 4 }}>
      <TopBanner title="3-SAT" />
      <Box sx={{ maxWidth: 940, mx: 'auto', px: 2, pt: 2 }}>

        <Paper elevation={0} sx={{ p: 2, mb: 2, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
          <Typography variant="subtitle2" color="primary" sx={{ mb: 1, fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.5 }}>
            Formula (3-CNF)
          </Typography>
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>
            Clauses joined by <code style={{ color: '#ff9800' }}>&amp;</code>, literals within clause by <code style={{ color: '#ff9800' }}>|</code>, negation by <code style={{ color: '#ff9800' }}>!</code>. Each clause should have at most 3 literals.
          </Typography>
          <TextField
            multiline minRows={3} maxRows={8}
            value={formula}
            onChange={e => { setFormula(e.target.value); setRawResult(null); }}
            fullWidth variant="outlined" size="small"
            inputProps={{ style: { fontFamily: 'monospace', fontSize: '0.9rem' } }}
            placeholder="(x1 | !x2 | x3) & (!x1 | x2 | !x3)"
          />
          <Box sx={{ display: 'flex', gap: 1, mt: 1.5, flexWrap: 'wrap' }}>
            {EXAMPLES.map((ex, i) => (
              <Chip key={i} label={ex.label} size="small" onClick={() => { setFormula(ex.formula); setRawResult(null); }}
                sx={{ cursor: 'pointer' }} />
            ))}
          </Box>
          {variables.length > 0 && (
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
              Detected variables: {variables.join(', ')}
            </Typography>
          )}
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
            <Typography variant="h5" sx={{ fontWeight: 'bold', color: isSat ? 'success.main' : 'error.main', mb: 1 }}>
              {isSat ? '✓ SATISFIABLE' : '✗ UNSATISFIABLE'}
            </Typography>

            {isSat && assignment && (
              <>
                <Divider sx={{ my: 1.5 }} />
                <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.5, display: 'block', mb: 1 }}>
                  Satisfying Assignment
                </Typography>
                <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                  {Object.entries(assignment).map(([v, val]) => (
                    <Chip
                      key={v}
                      label={`${v} = ${val ? 'True' : 'False'}`}
                      size="small"
                      color={val ? 'success' : 'default'}
                      sx={{ fontFamily: 'monospace', fontWeight: 'bold' }}
                    />
                  ))}
                </Box>
              </>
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

export default SatThreeWorkspace;

import React, { useState } from 'react';
import { Box, Paper, Button, Typography, CircularProgress, Alert, Chip } from '@mui/material';
import TopBanner from '../components/TopBanner';

const EASY_PUZZLE = [
  [5,3,0,0,7,0,0,0,0],
  [6,0,0,1,9,5,0,0,0],
  [0,9,8,0,0,0,0,6,0],
  [8,0,0,0,6,0,0,0,3],
  [4,0,0,8,0,3,0,0,1],
  [7,0,0,0,2,0,0,0,6],
  [0,6,0,0,0,0,2,8,0],
  [0,0,0,4,1,9,0,0,5],
  [0,0,0,0,8,0,0,7,9],
];

const HARD_PUZZLE = [
  [8,0,0,0,0,0,0,0,0],
  [0,0,3,6,0,0,0,0,0],
  [0,7,0,0,9,0,2,0,0],
  [0,5,0,0,0,7,0,0,0],
  [0,0,0,0,4,5,7,0,0],
  [0,0,0,1,0,0,0,3,0],
  [0,0,1,0,0,0,0,6,8],
  [0,0,8,5,0,0,0,1,0],
  [0,9,0,0,0,0,4,0,0],
];

function gridToInstance(grid: number[][]): string {
  return grid.map(row => row.join(',')).join(';');
}

function parseGrid(raw: string): number[][] | null {
  try {
    return raw.trim().split(';').map(row => row.split(',').map(n => parseInt(n.trim(), 10)));
  } catch { return null; }
}

const SudokuWorkspace: React.FC = () => {
  const [grid, setGrid] = useState<number[][]>(EASY_PUZZLE.map(r => [...r]));
  const [solution, setSolution] = useState<number[][] | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasSolved, setHasSolved] = useState(false);

  const givenMask = EASY_PUZZLE.map(r => r.map(v => v !== 0));

  const setCell = (r: number, c: number, val: string) => {
    const n = parseInt(val, 10);
    setGrid(prev => {
      const next = prev.map(row => [...row]);
      next[r][c] = isNaN(n) || n < 1 || n > 9 ? 0 : n;
      return next;
    });
    setSolution(null);
  };

  const loadPreset = (preset: number[][]) => {
    setGrid(preset.map(r => [...r]));
    setSolution(null);
    setHasSolved(false);
    setError(null);
  };

  const handleSolve = async () => {
    setIsLoading(true); setError(null); setSolution(null); setHasSolved(true);
    try {
      const instance = gridToInstance(grid);
      const res = await fetch('/csharp-api/ProblemProvider/solve?solver=SudokuSolver', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(instance),
      });
      if (!res.ok) throw new Error(`C# backend (${res.status}): ${await res.text().catch(() => '')}`);
      const data: string = await res.json();
      if (!data || data.trim() === '') { setError('No solution exists for this puzzle.'); return; }
      const parsed = parseGrid(data);
      if (!parsed || parsed.length !== 9 || parsed.some(r => r.length !== 9)) {
        setError(`Unexpected response format: ${data}`); return;
      }
      setSolution(parsed);
    } catch (e: any) {
      setError(e.message ?? 'Solver failed');
    } finally {
      setIsLoading(false);
    }
  };

  const display = solution ?? grid;

  const cellBg = (r: number, c: number): string => {
    const box = Math.floor(r / 3) * 3 + Math.floor(c / 3);
    if (solution && grid[r][c] === 0) return '#1a3a1a';
    return box % 2 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(255,255,255,0.06)';
  };

  return (
    <Box sx={{ bgcolor: 'background.default', minHeight: '100vh', pb: 4 }}>
      <TopBanner title="Sudoku" />
      <Box sx={{ maxWidth: 940, mx: 'auto', px: 2, pt: 2 }}>

        <Paper elevation={0} sx={{ p: 2, mb: 2, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
          <Typography variant="subtitle2" color="primary" sx={{ mb: 1.5, fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.5 }}>
            Puzzle
          </Typography>
          <Box sx={{ display: 'flex', gap: 1, mb: 1.5 }}>
            <Chip label="Easy preset" size="small" onClick={() => loadPreset(EASY_PUZZLE)} sx={{ cursor: 'pointer' }} />
            <Chip label="Hard preset" size="small" onClick={() => loadPreset(HARD_PUZZLE)} sx={{ cursor: 'pointer' }} />
          </Box>
          <Box sx={{ display: 'inline-block', border: '2px solid', borderColor: 'primary.main', borderRadius: 1 }}>
            {display.map((row, r) => (
              <Box key={r} sx={{ display: 'flex', borderBottom: r === 8 ? 'none' : r % 3 === 2 ? '2px solid' : '1px solid', borderColor: r % 3 === 2 ? 'primary.main' : 'divider' }}>
                {row.map((val, c) => {
                  const isGiven = grid[r][c] !== 0;
                  const isSolved = solution && grid[r][c] === 0 && solution[r][c] !== 0;
                  return (
                    <Box key={c} sx={{
                      width: 44, height: 44, display: 'flex', alignItems: 'center', justifyContent: 'center',
                      borderRight: c === 8 ? 'none' : c % 3 === 2 ? '2px solid' : '1px solid',
                      borderColor: c % 3 === 2 ? 'primary.main' : 'divider',
                      bgcolor: cellBg(r, c),
                    }}>
                      <input
                        type="text"
                        value={val === 0 ? '' : String(val)}
                        readOnly={isGiven || !!solution}
                        onChange={e => setCell(r, c, e.target.value)}
                        style={{
                          width: '100%', height: '100%', textAlign: 'center', border: 'none',
                          background: 'transparent', outline: 'none',
                          fontSize: '1.1rem',
                          fontWeight: isGiven ? 'bold' : 'normal',
                          color: isSolved ? '#4caf50' : isGiven ? '#ffffff' : '#cbd5e1',
                          cursor: isGiven || solution ? 'default' : 'text',
                          fontFamily: 'monospace',
                        }}
                        maxLength={1}
                      />
                    </Box>
                  );
                })}
              </Box>
            ))}
          </Box>
          {solution && (
            <Typography variant="caption" color="success.main" sx={{ display: 'block', mt: 1 }}>
              Green cells = solver-filled values
            </Typography>
          )}
        </Paper>

        <Paper elevation={0} sx={{ p: 2, mb: 2, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
          <Typography variant="subtitle2" color="primary" sx={{ mb: 1.5, fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.5 }}>
            Controls
          </Typography>
          <Box sx={{ display: 'flex', gap: 2, alignItems: 'center', flexWrap: 'wrap' }}>
            <Button variant="contained" onClick={handleSolve} disabled={isLoading} sx={{ fontWeight: 'bold', minWidth: 100 }}>
              {isLoading ? <CircularProgress size={20} color="inherit" /> : 'Solve'}
            </Button>
            {solution && (
              <Button variant="outlined" onClick={() => { setSolution(null); setHasSolved(false); }}>
                Clear Solution
              </Button>
            )}
          </Box>
        </Paper>

        {error && <Alert severity="error" sx={{ mb: 2, borderRadius: 2 }}>{error}</Alert>}

        {hasSolved && solution && (
          <Paper elevation={0} sx={{ p: 2, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
            <Typography variant="subtitle2" color="primary" sx={{ mb: 1, fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.5 }}>
              Result
            </Typography>
            <Typography variant="h6" sx={{ fontWeight: 'bold', color: 'success.main' }}>
              ✓ Solved
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
              Solution filled in above (green cells). The puzzle satisfies all row, column, and 3×3 box constraints.
            </Typography>
          </Paper>
        )}
      </Box>
    </Box>
  );
};

export default SudokuWorkspace;

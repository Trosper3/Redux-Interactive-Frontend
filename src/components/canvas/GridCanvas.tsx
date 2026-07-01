import React, { useMemo } from 'react';
import { Box, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Paper, Typography } from '@mui/material';
import type { CanvasProps } from './canvasRegistry';

/**
 * GridCanvas - Renders tabular/grid data (Knapsack DP table, matrices, etc.).
 * Supports highlighting cells based on the step frame.
 */
export const GridCanvas: React.FC<CanvasProps> = ({
  stepFrame,
  problemId,
  width = '100%',
  height = '100%',
}) => {
  const { rows, highlights } = useMemo(() => {
    if (!stepFrame?.state) {
      return { rows: [], highlights: new Set<string>() };
    }

    const state = stepFrame.state as any;
    const gridRows = state.rows || [];
    const highlightedCells = new Set(stepFrame.highlights?.elements || []);

    return { rows: gridRows, highlights: highlightedCells };
  }, [stepFrame?.state, stepFrame?.highlights]);

  const packingView = useMemo(() => {
    if (problemId !== 'bin-packing' || !stepFrame?.state) return null;

    const state = stepFrame.state as any;
    const bins = Array.isArray(state.bins) ? state.bins : [];
    if (bins.length === 0 && !Array.isArray(state.items)) return null;

    return {
      bins,
      capacity: typeof state.capacity === 'number' ? state.capacity : 0,
      activeItem: typeof state.activeItem === 'string' ? state.activeItem : null,
      activeBin: typeof state.activeBin === 'number' ? state.activeBin : null,
      bestBinCount: typeof state.bestBinCount === 'number' ? state.bestBinCount : bins.length,
      message: typeof state.message === 'string' ? state.message : '',
      isAccepted: Boolean(state.isAccepted),
      isTerminal: Boolean(state.isTerminal),
      items: Array.isArray(state.items) ? state.items : [],
    };
  }, [problemId, stepFrame?.state]);

  const reductionPreview = useMemo(() => {
    if (rows.length > 0 || !stepFrame?.state) return null;

    const state = stepFrame.state as any;
    if (!Array.isArray(state.numbers) || typeof state.target !== 'number') return null;

    return {
      formula: state.formula || 'a_i = w_i + B·v_i',
      base: state.base,
      target: state.target,
      summary: state.summary,
      encodedItems: Array.isArray(state.encodedItems) ? state.encodedItems : [],
      canReduce: state.canReduce !== false,
    };
  }, [rows.length, stepFrame?.state]);

  if (packingView) {
    const capacity = packingView.capacity;
    return (
      <Box sx={{ width, height, overflow: 'auto', borderRadius: '8px', bgcolor: '#1a1a1a', p: 2, color: '#e0e0e0' }}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 2, flexWrap: 'wrap', mb: 2 }}>
          <Box>
            <Box sx={{ fontSize: 12, fontWeight: 'bold', letterSpacing: 1, textTransform: 'uppercase', color: '#90caf9' }}>Bin Packing</Box>
            <Box sx={{ fontSize: 16, fontWeight: 'bold' }}>{packingView.message || 'Packing items into bins'}</Box>
          </Box>
          <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
            <Box sx={{ px: 1.25, py: 0.5, borderRadius: 999, bgcolor: 'rgba(255,255,255,0.08)', fontSize: 12 }}>Bins used: {packingView.bestBinCount}</Box>
            <Box sx={{ px: 1.25, py: 0.5, borderRadius: 999, bgcolor: 'rgba(255,255,255,0.08)', fontSize: 12 }}>Capacity: {capacity}</Box>
            <Box sx={{ px: 1.25, py: 0.5, borderRadius: 999, bgcolor: packingView.isAccepted ? 'rgba(76,175,80,0.15)' : 'rgba(255,193,7,0.15)', color: packingView.isAccepted ? '#4caf50' : '#ffd54f', fontSize: 12, fontWeight: 'bold' }}>
              {packingView.isTerminal ? 'COMPLETE' : 'SEARCHING'}
            </Box>
          </Box>
        </Box>

        <Box sx={{ display: 'grid', gap: 1.5 }}>
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
            {packingView.items.map((item: any) => (
              <Box key={item.name} sx={{ px: 1, py: 0.5, borderRadius: 999, bgcolor: 'rgba(255,255,255,0.06)', border: '1px solid', borderColor: 'divider', fontSize: 12 }}>
                {item.name} ({item.weight})
              </Box>
            ))}
          </Box>

          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))', md: 'repeat(3, minmax(0, 1fr))' }, gap: 1.5 }}>
            {packingView.bins.map((bin: any, index: number) => {
              const usedWeight = typeof bin.usedWeight === 'number' ? bin.usedWeight : 0;
              const remaining = typeof bin.remaining === 'number' ? bin.remaining : Math.max(0, capacity - usedWeight);
              const fillPercent = capacity > 0 ? Math.min(100, (usedWeight / capacity) * 100) : 0;
              const isActive = packingView.activeBin === index;
              return (
                <Paper key={`bin-${index}`} sx={{ p: 2, bgcolor: isActive ? 'rgba(76,175,80,0.08)' : '#232323', border: '1px solid', borderColor: isActive ? '#4caf50' : 'divider', borderRadius: 2 }}>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 1, mb: 1 }}>
                    <Typography variant="subtitle1" sx={{ fontWeight: 'bold', color: isActive ? '#4caf50' : '#fff' }}>Bin {(bin.index ?? index) + 1}</Typography>
                    <Typography variant="caption" color="text.secondary">{usedWeight} / {capacity}</Typography>
                  </Box>
                  <Box sx={{ mb: 1, height: 10, borderRadius: 999, bgcolor: 'rgba(255,255,255,0.08)', overflow: 'hidden' }}>
                    <Box sx={{ width: `${fillPercent}%`, height: '100%', bgcolor: isActive ? '#4caf50' : '#42a5f5' }} />
                  </Box>
                  <Typography variant="caption" color="text.secondary">Remaining {remaining}</Typography>
                  <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75, mt: 1.25 }}>
                    {(bin.items ?? []).map((item: any) => (
                      <Box
                        key={`${bin.index ?? index}-${item.name}`}
                        sx={{
                          px: 1,
                          py: 0.5,
                          borderRadius: 999,
                          bgcolor: packingView.activeItem === item.name ? '#4caf50' : 'rgba(255,255,255,0.08)',
                          color: '#fff',
                          fontSize: 12,
                        }}
                      >
                        {item.name} ({item.weight})
                      </Box>
                    ))}
                  </Box>
                </Paper>
              );
            })}
          </Box>
        </Box>
      </Box>
    );
  }

  if (!rows.length) {
    if (reductionPreview) {
      return (
        <Box
          sx={{
            display: 'flex',
            flexDirection: 'column',
            gap: 1.5,
            width,
            height,
            backgroundColor: '#1a1a1a',
            borderRadius: '8px',
            color: '#e0e0e0',
            p: 2,
            overflow: 'auto',
          }}
        >
          <Box sx={{ color: '#90caf9', fontSize: '12px' }}>
            <div><strong>Encoding:</strong> {reductionPreview.formula}</div>
            {typeof reductionPreview.base === 'number' && <div><strong>Base B:</strong> {reductionPreview.base}</div>}
            <div><strong>Target:</strong> {reductionPreview.target}</div>
            {reductionPreview.summary && <div style={{ marginTop: 4 }}>{reductionPreview.summary}</div>}
          </Box>

          <Box sx={{ display: 'grid', gap: 1 }}>
            {reductionPreview.encodedItems.map((item: any) => (
              <Paper key={item.name} sx={{ p: 1.25, bgcolor: '#242424', border: '1px solid', borderColor: 'divider' }}>
                <Box sx={{ fontWeight: 'bold', color: '#fff' }}>{item.name}</Box>
                <Box sx={{ fontSize: '12px', color: '#b0bec5' }}>w={item.weight}, v={item.value}, encoded={item.encoded}</Box>
              </Paper>
            ))}
          </Box>

          {!reductionPreview.canReduce && (
            <Box sx={{ color: '#ef9a9a', fontSize: '12px' }}>Reduction not available for this instance.</Box>
          )}
        </Box>
      );
    }

    return (
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          width,
          height,
          backgroundColor: '#1a1a1a',
          borderRadius: '8px',
          color: '#888',
        }}
      >
        No grid data to display
      </Box>
    );
  }

  // Determine columns from first row
  const columns = rows[0] ? Object.keys(rows[0]) : [];

  // Theme variables to match Knapsack DPGridCanvas
  const headerBg = '#333333';
  const tableBg = '#1a1a1a';
  const rowEven = '#1e1e1e';
  const rowOdd = '#262626';
  const includedBg = '#2d5016';
  const activeBg = '#558b2f';
  const textDefault = '#e0e0e0';
  const textHighlight = '#fff9c4';

  return (
    <Box sx={{ width, height, overflow: 'auto', borderRadius: '8px' }}>
      <TableContainer component={Paper} sx={{ backgroundColor: tableBg, maxHeight: height }}>
        <Table stickyHeader>
          <TableHead>
            <TableRow sx={{ backgroundColor: headerBg }}>
              {columns.map(col => (
                <TableCell
                  key={col}
                  sx={{
                    color: textDefault,
                    fontWeight: 'bold',
                    backgroundColor: headerBg,
                    borderColor: '#424242',
                  }}
                >
                  {col}
                </TableCell>
              ))}
            </TableRow>
          </TableHead>
          <TableBody>
            {rows.map((row: any, rowIdx: number) => (
              <TableRow key={`row-${rowIdx}`} sx={{ backgroundColor: rowIdx % 2 === 0 ? rowEven : rowOdd }}>
                {columns.map(col => {
                  const cellId = `${rowIdx}-${col}`;
                  const isHighlighted = highlights.has(cellId);
                  const raw = row[col];
                  const isBool = typeof raw === 'boolean';
                  const display = isBool ? (raw ? '✓' : '') : (raw ?? '-');

                  // If the cell is boolean true, show includedBg; highlighted takes precedence
                  const bg = isHighlighted ? activeBg : (isBool && raw ? includedBg : 'transparent');
                  const color = isHighlighted || (isBool && raw) ? textHighlight : textDefault;

                  return (
                    <TableCell
                      key={`cell-${rowIdx}-${col}`}
                      sx={{
                        color,
                        borderColor: '#424242',
                        backgroundColor: bg,
                        transition: 'background-color 0.3s',
                        fontWeight: isHighlighted ? 'bold' : (isBool && raw ? 600 : 'normal'),
                        fontSize: isBool ? '16px' : 'inherit',
                        textAlign: 'center',
                      }}
                    >
                      {display}
                    </TableCell>
                  );
                })}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
    </Box>
  );
};

import React from 'react';
import { Box, FormControl, InputLabel, MenuItem, Select, Typography, Paper } from '@mui/material';
import { ProblemAlgorithms } from '../registry/algorithmRegistry';

interface AlgorithmSelectorProps {
  algorithms: ProblemAlgorithms;
  selectedAlgorithm: string;
  onChange: (algorithmId: string) => void;
  label?: string;
}

export const AlgorithmSelector: React.FC<AlgorithmSelectorProps> = ({
  algorithms,
  selectedAlgorithm,
  onChange,
  label = 'Algorithm',
}) => {
  if (algorithms.algorithms.length <= 1) {
    return null; // Don't show selector if only one algorithm
  }

  const selected = algorithms.algorithms.find(a => a.id === selectedAlgorithm);

  return (
    <Paper sx={{ p: 2, bgcolor: 'action.hover', border: '1px solid', borderColor: 'divider', borderRadius: 2 }}>
      <FormControl fullWidth size="small">
        <InputLabel>{label}</InputLabel>
        <Select
          value={selectedAlgorithm}
          label={label}
          onChange={(e) => onChange(e.target.value)}
        >
          {algorithms.algorithms.map(algo => (
            <MenuItem key={algo.id} value={algo.id}>
              {algo.name}
            </MenuItem>
          ))}
        </Select>
      </FormControl>
      {selected && (
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
          {selected.description}
        </Typography>
      )}
    </Paper>
  );
};

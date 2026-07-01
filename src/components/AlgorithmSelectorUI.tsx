/**
 * Algorithm Selector Component
 * Allows users to choose between different algorithmic approaches for a problem
 */

import React from 'react';
import {
  Box,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Card,
  CardContent,
  Typography,
  Chip,
  Stack,
} from '@mui/material';
import { AlgorithmType, getAlgorithmsForProblem, getAlgorithmMetadata } from '../types/Algorithm';

interface AlgorithmSelectorProps {
  problemId: string;
  selectedAlgorithm: AlgorithmType;
  onAlgorithmChange: (algorithm: AlgorithmType) => void;
  showDetails?: boolean;
}

export const AlgorithmSelector: React.FC<AlgorithmSelectorProps> = ({
  problemId,
  selectedAlgorithm,
  onAlgorithmChange,
  showDetails = true,
}) => {
  const algorithms = getAlgorithmsForProblem(problemId);
  const currentMetadata = getAlgorithmMetadata(selectedAlgorithm);

  if (algorithms.length === 0) {
    return null;
  }

  return (
    <Box sx={{ width: '100%', mb: 2 }}>
      <FormControl fullWidth sx={{ mb: 2 }}>
        <InputLabel>Algorithm</InputLabel>
        <Select
          value={selectedAlgorithm}
          onChange={(e) => onAlgorithmChange(e.target.value as AlgorithmType)}
          label="Algorithm"
        >
          {algorithms.map((algo) => (
            <MenuItem key={algo.id} value={algo.id}>
              {algo.name}
            </MenuItem>
          ))}
        </Select>
      </FormControl>

      {showDetails && currentMetadata && (
        <Card elevation={0} sx={{ borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
          <CardContent>
            <Typography variant="subtitle2" sx={{ mb: 1, fontWeight: 600, color: 'primary.main' }}>
              {currentMetadata.name}
            </Typography>

            <Typography variant="body2" sx={{ mb: 2, color: 'text.secondary' }}>
              {currentMetadata.description}
            </Typography>

            <Stack direction="row" spacing={1} sx={{ mb: 2, alignItems: 'center', flexWrap: 'wrap' }}>
              <Chip
                label={`Time: ${currentMetadata.complexity.time}`}
                size="small"
                variant="outlined"
              />
              <Chip
                label={`Space: ${currentMetadata.complexity.space}`}
                size="small"
                variant="outlined"
              />
              <Chip
                label={currentMetadata.isExact ? 'Exact' : 'Heuristic'}
                size="small"
                color={currentMetadata.isExact ? 'success' : 'warning'}
              />
            </Stack>

            <Typography variant="caption" sx={{ display: 'block', color: 'text.secondary' }}>
              <strong>Best for:</strong> {currentMetadata.bestFor}
            </Typography>
          </CardContent>
        </Card>
      )}
    </Box>
  );
};

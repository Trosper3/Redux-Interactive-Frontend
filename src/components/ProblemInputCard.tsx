import React from 'react';
import { Paper, TextField, Typography } from '@mui/material';
import type { ProblemInputSpec } from '../problemData/problemSpec';

type ProblemInputCardProps = {
  inputSpec?: ProblemInputSpec;
  fallbackLabel: string;
  value: string | number;
  onChange: (nextValue: string) => void;
  helperText?: string;
  supportingText?: string;
  multiline?: boolean;
  rows?: number;
  type?: string;
};

export const ProblemInputCard: React.FC<ProblemInputCardProps> = ({
  inputSpec,
  fallbackLabel,
  value,
  onChange,
  helperText,
  supportingText,
  multiline = false,
  rows,
  type,
}) => {
  return (
    <Paper elevation={0} sx={{ p: 2, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
      <Typography variant="h6" gutterBottom color="primary.main">
        {inputSpec?.label ?? fallbackLabel}
      </Typography>

      {supportingText && (
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
          {supportingText}
        </Typography>
      )}

      <TextField
        fullWidth
        size="small"
        multiline={multiline}
        rows={rows}
        type={type}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        helperText={inputSpec?.description ?? helperText}
        placeholder={inputSpec?.placeholder}
      />
    </Paper>
  );
};

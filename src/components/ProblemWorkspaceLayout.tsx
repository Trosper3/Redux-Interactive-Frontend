import React from 'react';
import { Box } from '@mui/material';

type ProblemWorkspaceLayoutProps = {
  children?: React.ReactNode;
  leftPanel: React.ReactNode;
  rightPanel: React.ReactNode;
  spacing?: number;
  leftMd?: number;
  rightMd?: number;
  leftGap?: number;
  rightGap?: number;
};

export const ProblemWorkspaceLayout: React.FC<ProblemWorkspaceLayoutProps> = ({
  children,
  leftPanel,
  rightPanel,
  spacing = 3,
  leftMd = 5,
  rightMd = 7,
  leftGap = 2,
  rightGap = 3,
}) => {
  if (children) {
    return (
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: spacing }}>
        {children}
      </Box>
    );
  }

  return (
    <Box
      sx={{
        display: 'grid',
        gap: spacing,
        gridTemplateColumns: {
          xs: '1fr',
          md: 'repeat(12, minmax(0, 1fr))',
        },
      }}
    >
      <Box
        sx={{
          gridColumn: {
            xs: '1 / -1',
            md: `span ${Math.min(12, leftMd)}`,
          },
          display: 'flex',
          flexDirection: 'column',
          gap: leftGap,
        }}
      >
        {leftPanel}
      </Box>

      <Box
        sx={{
          gridColumn: {
            xs: '1 / -1',
            md: `span ${Math.min(12, rightMd)}`,
          },
          display: 'flex',
          flexDirection: 'column',
          gap: rightGap,
          height: '100%',
        }}
      >
        {rightPanel}
      </Box>
    </Box>
  );
};

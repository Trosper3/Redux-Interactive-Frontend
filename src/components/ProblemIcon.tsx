import React from 'react';
import { Box, Typography } from '@mui/material';

const AutomatonBadge = ({ kind }: { kind: 'dfa' | 'nfa' }) => {
  const isNfa = kind === 'nfa';
  const edgeLabel = isNfa ? 'ε' : '1';

  return (
    <Box sx={{ width: '100%', height: '100%', display: 'flex', alignItems: 'flex-start', justifyContent: 'center', pt: 0, mt: -0.5 }}>
      <svg viewBox="0 0 120 76" width="100%" height="100%" preserveAspectRatio="xMidYMid meet">
        <defs>
          <marker id={`${kind}-arrow`} markerWidth="8" markerHeight="6" refX="7" refY="3" orient="auto">
            <polygon points="0 0, 8 3, 0 6" fill="#fdd835" />
          </marker>
          <marker id={`${kind}-start-arrow`} markerWidth="8" markerHeight="6" refX="7" refY="3" orient="auto">
            <polygon points="0 0, 8 3, 0 6" fill="#fdd835" />
          </marker>
        </defs>

        <path d="M 10 38 L 34 38" stroke="#fdd835" strokeWidth="3" fill="none" markerEnd={`url(#${kind}-start-arrow)`} />

        <circle cx="42" cy="38" r="14" fill="#1e1e1e" stroke={isNfa ? '#fdd835' : '#42a5f5'} strokeWidth="3" />
        <circle cx="42" cy="38" r="10" fill="none" stroke={isNfa ? '#fdd835' : '#42a5f5'} strokeWidth="2" />
        <text x="42" y="42" textAnchor="middle" fontSize="10" fontWeight="bold" fill="#ffffff">q0</text>

        <path d="M 56 38 L 90 38" stroke="#fdd835" strokeWidth="3" fill="none" markerEnd={`url(#${kind}-arrow)`} />

        <text x="73" y="26" textAnchor="middle" fontSize="12" fontWeight="bold" fill="#fdd835">
          {edgeLabel}
        </text>

        <circle cx="98" cy="38" r="14" fill="#1e1e1e" stroke="#4caf50" strokeWidth="3" />
        <circle cx="98" cy="38" r="10" fill="none" stroke="#4caf50" strokeWidth="2" />
        <text x="98" y="42" textAnchor="middle" fontSize="10" fontWeight="bold" fill="#ffffff">q1</text>
      </svg>
    </Box>
  );
};

const ProblemIcon = ({ icon, emoji }: { icon: 'dfa' | 'nfa' | 'emoji'; emoji?: string }) => {
  if (icon === 'dfa') {
    return <AutomatonBadge kind="dfa" />;
  }

  if (icon === 'nfa') {
    return <AutomatonBadge kind="nfa" />;
  }

  return (
    <Typography variant="h3" component="span">
      {emoji}
    </Typography>
  );
};

export default ProblemIcon;
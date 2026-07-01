import React, { useMemo } from 'react';
import { Box, Typography, Chip, Paper, Grid as MuiGrid, List, ListItem, ListItemText, Divider } from '@mui/material';
import type { CanvasProps } from './canvasRegistry';

const StackColumn: React.FC<{ title: string; stateLabel?: string; stack: string[] }> = ({ title, stateLabel, stack }) => {
  const chips = stack.slice().reverse();
  return (
    <Box sx={{ p: 1, minWidth: 160 }}>
      <Typography variant="subtitle2" sx={{ color: 'text.secondary', mb: 1 }}>{title}</Typography>
      {stateLabel && (
        <Paper sx={{ p: 1, mb: 1, bgcolor: 'background.default' }}>
          <Typography variant="caption" sx={{ fontWeight: 'bold' }}>{stateLabel}</Typography>
        </Paper>
      )}

      <Box sx={{ display: 'flex', flexDirection: 'column-reverse', gap: 1, alignItems: 'center' }}>
        {chips.length > 0 ? chips.map((sym, i) => (
          <Chip key={`${sym}-${i}`} label={sym} sx={{ bgcolor: i === 0 ? '#fdd835' : '#1f2937', color: '#fff', width: '100%' }} />
        )) : (
          <Typography variant="body2" color="text.secondary">∅</Typography>
        )}
      </Box>
    </Box>
  );
};

export const PushdownCanvas: React.FC<CanvasProps> = ({ stepFrame, problemId, width = '100%', height = '100%', steps = [], currentStepIndex = 0 }) => {
  const content = useMemo(() => {
    if (!stepFrame) return { title: 'Waiting', branches: [] as any[] };

    const s = stepFrame.state || {} as any;

    // NPDA branch format
    if (s.branchConfigs && typeof s.branchConfigs === 'object') {
      const branches = Object.entries(s.branchConfigs).map(([id, cfg]) => ({ id, cfg }));
      return { title: stepFrame.action || 'NPDA Step', branches };
    }

    // DPDA single-threaded format
    const stack = s.stackAfter ?? s.stack ?? s.stackBefore ?? [];
    const currentState = s.currentState ?? s.state ?? '';
    const unread = s.unreadBuffer ?? '';

    return { title: stepFrame.action || 'DPDA Step', branches: [{ id: 'b0', cfg: { state: currentState, stack: stack, unread } }] };
  }, [stepFrame]);

  return (
    <Box component={Paper} sx={{ width, height, p: 2, bgcolor: 'background.paper', color: 'text.primary', overflow: 'auto', display: 'flex', gap: 2 }}>
      <Box sx={{ flex: 1 }}>
        <Typography variant="h6" sx={{ color: '#4caf50', mb: 1 }}>{content.title}</Typography>

        <MuiGrid container spacing={2} sx={{ alignItems: 'flex-start' }}>
          {content.branches.map((b: any) => (
            <MuiGrid item key={b.id} xs={12} sm={6} md={4}>
              <Paper sx={{ p: 1, bgcolor: 'rgba(255,255,255,0.02)' }}>
                <Typography variant="subtitle2" sx={{ color: 'text.secondary' }}>{`Branch ${b.id}`}</Typography>
                <Typography variant="body2" sx={{ fontWeight: 'bold', mb: 1 }}>State: {b.cfg.state}</Typography>
                <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block', mb: 1 }}>Unread: {b.cfg.unread ?? (b.cfg.inputIndex !== undefined ? `@${b.cfg.inputIndex}` : 'ε')}</Typography>
                <StackColumn title="Stack (top at top)" stateLabel={undefined} stack={Array.isArray(b.cfg.stack) ? b.cfg.stack : []} />
              </Paper>
            </MuiGrid>
          ))}
        </MuiGrid>
      </Box>

      {/* Step list panel */}
      <Box sx={{ width: 320, maxHeight: '100%', overflow: 'auto' }}>
        <Typography variant="subtitle1" sx={{ mb: 1, color: 'text.secondary' }}>Execution Steps</Typography>
        <Paper sx={{ maxHeight: 'calc(100vh - 220px)', overflow: 'auto', bgcolor: 'rgba(255,255,255,0.02)' }}>
          <List disablePadding>
            {steps.map((f, idx) => {
              const isActive = idx === currentStepIndex;
              const s = f.state || {} as any;
              const unread = s.unreadBuffer ?? (s.inputIndex !== undefined ? `@${s.inputIndex}` : undefined);
              const consumed = s.consumedInput ?? s.consumed ?? (f.metrics && (f.metrics.consumedSymbol || f.metrics.consumed)) ?? s.transition?.input ?? s.transition?.consumed;
              const secondaryParts = [] as string[];
              if (unread) secondaryParts.push(`Unread: ${unread}`);
              if (consumed) secondaryParts.push(`Consumed: ${consumed}`);
              return (
                <React.Fragment key={`step-${idx}`}>
                  <ListItem sx={{ bgcolor: isActive ? 'rgba(76,175,80,0.12)' : 'transparent' }}>
                    <ListItemText
                      primary={`${idx + 1}. ${f.action ?? 'Step'}`}
                      secondary={secondaryParts.length ? secondaryParts.join(' | ') : undefined}
                    />
                  </ListItem>
                  <Divider component="li" />
                </React.Fragment>
              );
            })}
          </List>
        </Paper>
      </Box>
    </Box>
  );
};

export default PushdownCanvas;

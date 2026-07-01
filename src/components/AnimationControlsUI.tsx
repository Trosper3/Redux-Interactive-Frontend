import React from 'react';
import { Box, IconButton, Slider, Typography, Paper } from '@mui/material';
import { PlayArrow, Pause, SkipNext, SkipPrevious, FastRewind, FastForward } from '@mui/icons-material';
import { AnimationControls } from '../hooks/useAnimationPlayer';

interface AnimationControlsUIProps {
  animation: AnimationControls;
  label?: string;
  compact?: boolean;
}

export const AnimationControlsUI: React.FC<AnimationControlsUIProps> = ({ animation, label = 'Animation', compact = false }) => {
  const Container: React.FC<{ children: React.ReactNode }> = ({ children }) => (
    compact
      ? <Box sx={{ p: 1, bgcolor: 'grey.900', border: '1px solid', borderColor: 'divider', borderRadius: 2, color: 'text.primary' }}>{children}</Box>
      : <Paper sx={{ p: 2, bgcolor: 'action.hover', border: '1px solid', borderColor: 'divider', borderRadius: 2 }}>{children}</Paper>
  );

  return (
    <Container>
      <Typography variant="subtitle2" color="text.secondary" sx={{ fontWeight: 'bold', mb: 1.5 }}>
        {label} Controls
      </Typography>

      {/* Playback Controls */}
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
        <IconButton
          size="small"
          onClick={animation.reset}
          disabled={animation.currentStep === 0}
          title="Skip to start"
        >
          <FastRewind fontSize="small" />
        </IconButton>

        <IconButton
          size="small"
          onClick={animation.stepBackward}
          disabled={animation.currentStep === 0}
          title="Step backward"
        >
          <SkipPrevious fontSize="small" />
        </IconButton>

        <IconButton
          size="small"
          onClick={animation.togglePlayPause}
          disabled={animation.totalSteps === 0}
          title={animation.isPlaying ? 'Pause' : 'Play'}
          sx={{ bgcolor: animation.isPlaying ? 'primary.main' : 'action.hover', color: animation.isPlaying ? 'primary.contrastText' : 'inherit' }}
        >
          {animation.isPlaying ? <Pause fontSize="small" /> : <PlayArrow fontSize="small" />}
        </IconButton>

        <IconButton
          size="small"
          onClick={animation.stepForward}
          disabled={animation.currentStep >= animation.totalSteps - 1}
          title="Step forward"
        >
          <SkipNext fontSize="small" />
        </IconButton>

        <IconButton
          size="small"
          onClick={() => animation.jump(animation.totalSteps - 1)}
          disabled={animation.currentStep >= animation.totalSteps - 1}
          title="Skip to end"
        >
          <FastForward fontSize="small" />
        </IconButton>

        <Typography variant="caption" color="text.secondary" sx={{ ml: 1 }}>
          Step {animation.currentStep + 1} / {animation.totalSteps}
        </Typography>
      </Box>

      {/* Timeline Slider */}
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mb: 2 }}>
        <Typography variant="caption" color="text.secondary" sx={{ minWidth: '45px' }}>
          Timeline
        </Typography>
        <Slider
          size="small"
          min={0}
          max={Math.max(0, animation.totalSteps - 1)}
          value={animation.currentStep}
          onChange={(e, value) => {
            if (typeof value === 'number') {
              animation.jump(value);
            }
          }}
          sx={{ flex: 1 }}
          disabled={animation.totalSteps === 0}
        />
      </Box>

      {/* Speed Control Slider (Continuous from 0.5 to 5.0) */}
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
        <Typography variant="caption" color="text.secondary" sx={{ minWidth: '45px' }}>
          Speed: {animation.speed}x
        </Typography>
        <Slider
          size="small"
          min={0.5}
          max={5.0}
          step={0.5}
          value={animation.speed}
          onChange={(e, val) => animation.setSpeed(val as number)}
          sx={{ flex: 1 }}
        />
      </Box>
    </Container>
  );
};
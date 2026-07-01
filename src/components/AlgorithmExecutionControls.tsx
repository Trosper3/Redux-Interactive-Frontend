/**
 * Algorithm Execution Controls
 * Allows users to play through algorithm steps with controls
 */

import React from 'react';
import {
  Box,
  Slider,
  Paper,
  Typography,
  Stack,
  IconButton,
  Tooltip,
} from '@mui/material';
import {
  PlayArrow,
  Pause,
  SkipPrevious,
  SkipNext,
  FastRewind,
  FastForward,
} from '@mui/icons-material';
import { AlgorithmStep } from '../types/Algorithm';

interface AlgorithmExecutionControlsProps {
  steps: AlgorithmStep[];
  currentStepIndex: number;
  isPlaying?: boolean;
  speed?: number;
  onPreviousStep: () => void;
  onNextStep: () => void;
  onSkipToStep: (stepIndex: number) => void;
  onPlayPause?: (isPlaying: boolean) => void;
  onSpeedChange?: (speed: number) => void;
}

export const AlgorithmExecutionControls: React.FC<AlgorithmExecutionControlsProps> = ({
  steps,
  currentStepIndex,
  isPlaying = false,
  speed = 1,
  onPreviousStep,
  onNextStep,
  onSkipToStep,
  onPlayPause,
  onSpeedChange,
}) => {
  if (steps.length === 0) {
    return null;
  }

  const currentStep = currentStepIndex >= 0 && currentStepIndex < steps.length 
    ? steps[currentStepIndex] 
    : null;

  return (
    <Paper elevation={0} sx={{ p: 2, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
      {/* Step Information */}
      {currentStep && (
        <Box sx={{ mb: 2 }}>
          <Typography variant="subtitle2" sx={{ mb: 1, fontWeight: 600, color: 'primary.main' }}>
            Step {currentStepIndex + 1} of {steps.length}
          </Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {currentStep.action}
          </Typography>
        </Box>
      )}

      {/* Playback Controls */}
      <Stack direction="row" spacing={1} sx={{ mb: 2, alignItems: 'center' }}>
        <Tooltip title="First step">
          <span>
            <IconButton
              size="small"
              onClick={() => onSkipToStep(0)}
              disabled={currentStepIndex <= 0}
            >
              <FastRewind />
            </IconButton>
          </span>
        </Tooltip>

        <Tooltip title="Previous step">
          <span>
            <IconButton
              size="small"
              onClick={onPreviousStep}
              disabled={currentStepIndex <= 0}
            >
              <SkipPrevious />
            </IconButton>
          </span>
        </Tooltip>

        {onPlayPause && (
          <Tooltip title={isPlaying ? 'Pause' : 'Play'}>
            <IconButton
              size="small"
              onClick={() => onPlayPause(!isPlaying)}
              color={isPlaying ? 'primary' : 'default'}
            >
              {isPlaying ? <Pause /> : <PlayArrow />}
            </IconButton>
          </Tooltip>
        )}

        <Tooltip title="Next step">
          <span>
            <IconButton
              size="small"
              onClick={onNextStep}
              disabled={currentStepIndex >= steps.length - 1}
            >
              <SkipNext />
            </IconButton>
          </span>
        </Tooltip>

        <Tooltip title="Last step">
          <span>
            <IconButton
              size="small"
              onClick={() => onSkipToStep(steps.length - 1)}
              disabled={currentStepIndex >= steps.length - 1}
            >
              <FastForward />
            </IconButton>
          </span>
        </Tooltip>
      </Stack>

      {/* Step Slider */}
      <Box sx={{ px: 1, mb: onPlayPause ? 2 : 0 }}>
        <Slider
          value={currentStepIndex}
          onChange={(_, value) => onSkipToStep(value as number)}
          min={0}
          max={steps.length - 1}
          marks={[
            { value: 0, label: '0' },
            { value: steps.length - 1, label: String(steps.length - 1) },
          ]}
          valueLabelDisplay="auto"
          valueLabelFormat={(value) => `Step ${value + 1}`}
        />
      </Box>

      {/* Speed Control Slider (Continuous from 0.5 to 5.0) */}
      {onPlayPause && onSpeedChange && (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, px: 1, mt: 1 }}>
          <Typography variant="caption" color="text.secondary" sx={{ minWidth: '45px' }}>
            Speed: {speed}x
          </Typography>
          <Slider
            size="small"
            min={0.5}
            max={5.0}
            step={0.5}
            value={speed}
            onChange={(e, val) => onSpeedChange(val as number)}
            sx={{ flex: 1 }}
          />
        </Box>
      )}
    </Paper>
  );
};
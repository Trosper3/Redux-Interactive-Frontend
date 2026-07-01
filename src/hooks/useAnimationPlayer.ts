import { useState, useCallback, useEffect } from 'react';

export interface AnimationControls {
  isPlaying: boolean;
  currentStep: number;
  totalSteps: number;
  speed: number; // steps per second
  play: () => void;
  pause: () => void;
  togglePlayPause: () => void;
  setSpeed: (speed: number) => void;
  stepForward: () => void;
  stepBackward: () => void;
  reset: () => void;
  jump: (step: number) => void;
}

export const useAnimationPlayer = (totalSteps: number): AnimationControls => {
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentStep, setCurrentStep] = useState(0);
  const [speed, setSpeed] = useState(1); // Default to 1x speed

  useEffect(() => {
    if (!isPlaying || totalSteps === 0) return;

    const interval = setInterval(() => {
      setCurrentStep(prev => {
        const next = prev + 1;
        if (next >= totalSteps) {
          setIsPlaying(false);
          return totalSteps - 1;
        }
        return next;
      });
    }, 1000 / speed); // Converts steps per second to milliseconds dynamically

    return () => clearInterval(interval);
  }, [isPlaying, speed, totalSteps]);

  const play = useCallback(() => {
    if (totalSteps > 0) setIsPlaying(true);
  }, [totalSteps]);

  const pause = useCallback(() => {
    setIsPlaying(false);
  }, []);

  const togglePlayPause = useCallback(() => {
    if (totalSteps === 0) return;
    setIsPlaying(prev => !prev);
  }, [totalSteps]);

  const stepForward = useCallback(() => {
    setIsPlaying(false);
    setCurrentStep(prev => Math.min(prev + 1, totalSteps - 1));
  }, [totalSteps]);

  const stepBackward = useCallback(() => {
    setIsPlaying(false);
    setCurrentStep(prev => Math.max(prev - 1, 0));
  }, []);

  const reset = useCallback(() => {
    setIsPlaying(false);
    setCurrentStep(0);
  }, []);

  const jump = useCallback((step: number) => {
    setIsPlaying(false);
    setCurrentStep(Math.max(0, Math.min(step, totalSteps - 1)));
  }, [totalSteps]);

  return {
    isPlaying,
    currentStep,
    totalSteps,
    speed,
    play,
    pause,
    togglePlayPause,
    setSpeed,
    stepForward,
    stepBackward,
    reset,
    jump,
  };
};
/**
 * Hook for managing multi-algorithm problem solving
 * Handles algorithm selection, execution tracking, and step history
 */

import { useState, useCallback } from 'react';
import { AlgorithmType, AlgorithmResult, AlgorithmStep } from '../types/Algorithm';

interface UseMultiAlgorithmOptions {
  problemId: string;
  defaultAlgorithm: AlgorithmType;
}

interface UseMultiAlgorithmState {
  selectedAlgorithm: AlgorithmType;
  isExecuting: boolean;
  currentResult: AlgorithmResult | null;
  currentStepIndex: number;
  allSteps: AlgorithmStep[];
  error: string | null;
}

interface UseMultiAlgorithmReturn extends UseMultiAlgorithmState {
  setSelectedAlgorithm: (algorithm: AlgorithmType) => void;
  executeAlgorithm: <T>(executor: (algo: AlgorithmType) => AlgorithmResult<T>) => void;
  nextStep: () => void;
  previousStep: () => void;
  skipToStep: (stepNumber: number) => void;
  reset: () => void;
  getCurrentStep: () => AlgorithmStep | null;
  hasMoreSteps: () => boolean;
}

/**
 * Hook for multi-algorithm problem solving with step-by-step execution tracking
 * 
 * @example
 * const {
 *   selectedAlgorithm,
 *   setSelectedAlgorithm,
 *   executeAlgorithm,
 *   currentResult,
 *   currentStepIndex,
 *   nextStep,
 *   previousStep,
 * } = useMultiAlgorithm({
 *   problemId: 'convex-hull',
 *   defaultAlgorithm: 'convex-hull-graham-scan',
 * });
 */
export function useMultiAlgorithm(
  options: UseMultiAlgorithmOptions
): UseMultiAlgorithmReturn {
  const [selectedAlgorithm, setSelectedAlgorithm] = useState<AlgorithmType>(
    options.defaultAlgorithm
  );
  const [isExecuting, setIsExecuting] = useState(false);
  const [currentResult, setCurrentResult] = useState<AlgorithmResult | null>(null);
  const [currentStepIndex, setCurrentStepIndex] = useState(-1);
  const [error, setError] = useState<string | null>(null);

  const executeAlgorithm = useCallback(
    <T,>(executor: (algo: AlgorithmType) => AlgorithmResult<T>) => {
      setIsExecuting(true);
      setError(null);
      try {
        const getNow = () => (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());
        const startTime = getNow();
        const result = executor(selectedAlgorithm);
        const executionTimeMs = getNow() - startTime;
        if (result.error) {
          setError(result.error);
          setCurrentResult(null);
          setCurrentStepIndex(-1);
        } else {
          setCurrentResult({
            ...result,
            metrics: {
              ...result.metrics,
              executionTimeMs,
            },
          });
          setCurrentStepIndex(result.steps.length > 0 ? 0 : -1);
        }
      } catch (err) {
        const errorMessage = err instanceof Error ? err.message : String(err);
        setError(errorMessage);
        setCurrentResult(null);
        setCurrentStepIndex(-1);
      } finally {
        setIsExecuting(false);
      }
    },
    [selectedAlgorithm]
  );

  const nextStep = useCallback(() => {
    if (currentResult && currentStepIndex < currentResult.steps.length - 1) {
      setCurrentStepIndex(prev => prev + 1);
    }
  }, [currentResult, currentStepIndex]);

  const previousStep = useCallback(() => {
    if (currentStepIndex > 0) {
      setCurrentStepIndex(prev => prev - 1);
    }
  }, [currentStepIndex]);

  const skipToStep = useCallback(
    (stepNumber: number) => {
      if (currentResult && stepNumber >= 0 && stepNumber < currentResult.steps.length) {
        setCurrentStepIndex(stepNumber);
      }
    },
    [currentResult]
  );

  const reset = useCallback(() => {
    setSelectedAlgorithm(options.defaultAlgorithm);
    setCurrentResult(null);
    setCurrentStepIndex(-1);
    setError(null);
  }, [options.defaultAlgorithm]);

  const getCurrentStep = useCallback((): AlgorithmStep | null => {
    if (!currentResult || currentStepIndex < 0 || currentStepIndex >= currentResult.steps.length) {
      return null;
    }
    return currentResult.steps[currentStepIndex];
  }, [currentResult, currentStepIndex]);

  const hasMoreSteps = useCallback(
    () => currentResult !== null && currentStepIndex < currentResult.steps.length - 1,
    [currentResult, currentStepIndex]
  );

  return {
    selectedAlgorithm,
    setSelectedAlgorithm,
    isExecuting,
    currentResult,
    currentStepIndex,
    allSteps: currentResult?.steps || [],
    error,
    executeAlgorithm,
    nextStep,
    previousStep,
    skipToStep,
    reset,
    getCurrentStep,
    hasMoreSteps,
  };
}

import React from 'react';
import GraphCanvas from './GraphCanvas';
import DPGridCanvas from './DPGridCanvas';
import type { StandardStepFrame, VisualizationType } from '../../problemData/problemSpec';

/**
 * Canvas Component Props - Standard interface for all visualization components.
 * Every canvas receives the current step frame and can render it.
 */
export interface CanvasProps {
  stepFrame: StandardStepFrame | null;
  problemId: string;
  width?: number | string;
  height?: number | string;
  animationsEnabled?: boolean;
  // Optional playback context to allow canvases to render step lists and highlight
  steps?: StandardStepFrame[];
  currentStepIndex?: number;
}

/**
 * Canvas Registry - Maps visualization types to React components.
 * This allows GenericProblemWorkspace to dynamically select the right renderer.
 */
export const canvasRegistry: Record<VisualizationType, React.ComponentType<CanvasProps>> = {
  graph: React.lazy(() => import('./GraphCanvas').then(m => ({ default: m.GraphCanvas }))),
  automaton: React.lazy(() => import('./GraphCanvas').then(m => ({ default: m.GraphCanvas }))),
  grid: React.lazy(() => import('./GridCanvas').then(m => ({ default: m.GridCanvas }))),
  geometry: React.lazy(() => import('./GeometryCanvas').then(m => ({ default: m.GeometryCanvas }))),
  text: React.lazy(() => import('./TextCanvas').then(m => ({ default: m.TextCanvas }))),
  pushdown: React.lazy(() => import('./PushdownCanvas').then(m => ({ default: m.PushdownCanvas })) ),
  dpgrid: React.lazy(() => import('./DPGridCanvas').then(m => ({ default: m.DPGridCanvas })) ),
  graphBuilder: React.lazy(() => import('./GraphBuilderCanvas').then(m => ({ default: m.GraphBuilderCanvas }))),
};

/**
 * Get a canvas component by visualization type.
 * Falls back to TextCanvas if type is unknown.
 */
export const getCanvasComponent = (
  visualizationType: VisualizationType
): React.ComponentType<CanvasProps> => {
  return canvasRegistry[visualizationType] || canvasRegistry.text;
};

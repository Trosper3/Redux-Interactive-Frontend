export type VisualizationType = 'graph' | 'grid' | 'dpgrid' | 'geometry' | 'text' | 'automaton' | 'graphBuilder';

export type ProblemInputType = 'text' | 'textarea' | 'number' | 'boolean' | 'select' | 'text_list';

export type ProblemModeSpec = {
  label: string;
  inputs: string[];
  outputs: string[];
  description?: string;
};

export type ProblemVariableSpec = ProblemInputSpec & {
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  k12_label?: string;
};

export type ProblemOutputMetricSpec = {
  key: string;
  label: string;
  unit?: string;
};

export type ProblemTransformationKind = 'reduction' | 'conversion';

export type ProblemTransformationSpec = {
  id: string;
  label: string;
  kind?: ProblemTransformationKind;
  targetProblemId: string;
  description?: string;
  recommended?: boolean;
  visualizationType?: VisualizationType;
};

export type ProblemInputSpec = {
  key: string;
  label: string;
  type: ProblemInputType;
  defaultValue?: string | number | boolean;
  description?: string;
  placeholder?: string;
  unit?: string;
  options?: Array<{ label: string; value: string }>;
};

export type ProblemDetails = {
  summary?: string;
  shortDescription?: string;
  difficulty?: 'intro' | 'intermediate' | 'advanced';
  learningGoals?: string[];
  examples?: string[];
  notes?: string[];
  aliases?: string[];
  complexity?: {
    time?: string;
    space?: string;
  };
  [key: string]: unknown;
};

export type StandardStepFrame = {
  action: string;
  metrics?: Record<string, unknown>;
  highlights?: {
    elements?: string[];
    connections?: Array<[string, string]>;
  };
  state?: Record<string, unknown>;
};

export type ProblemSpec = {
  id: string;
  name: string;
  category: string;
  description?: string;
  details?: ProblemDetails;
  visualizationType: VisualizationType;
  inputs: ProblemInputSpec[];
  modes?: Record<string, ProblemModeSpec>;
  all_variables?: ProblemVariableSpec[];
  outputs?: {
    metrics: ProblemOutputMetricSpec[];
  };
  tags?: string[];
  transformations?: ProblemTransformationSpec[];
  api?: {
    solvePath: string;
    discoverPath?: string;
  };
};

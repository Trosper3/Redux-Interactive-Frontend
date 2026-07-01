export interface ANode {
  id: string;
  name: string;
  x: number;
  y: number;
  isAccept: boolean;
}

export interface AEdge {
  id: string;
  source: string; // node id
  target: string; // node id
  label: string;
  curvature: number; // 0 = straight, ±0.x = curved
}

export interface AutomatonData {
  nodes: ANode[];
  edges: AEdge[];
  startId: string | null;
}

export interface StepState {
  activeNodes: string[];
  activeEdges: Array<{ source: string; target: string; label: string }>;
  allActiveEdges: Array<{ source: string; target: string; label: string }>;
  acceptedEndpointStates?: string[];
  rejectedEndpointStates?: string[];
  isTerminal?: boolean;
  isAccepted?: boolean;
  acceptStates?: string[];
}

export interface SolveStep {
  action: string;
  state: StepState;
  metrics?: Record<string, any>;
}

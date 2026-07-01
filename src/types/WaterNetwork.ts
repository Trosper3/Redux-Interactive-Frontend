// Canonical WaterNetwork types shared across all three lab phases.

export interface WaterNetworkNode {
  id: string;
  kind: 'aquifer' | 'junction' | 'farm' | 'source' | 'sink';
  x?: number;
  y?: number;
}

export interface WaterPipe {
  from: string;
  to: string;
  capacity: number;
}

export interface WaterFarm {
  id: string;
  nodeId: string;
  demand: number;
  value: number;
  durationHrs: number;
  neighbors: string[];
}

export interface WaterNetwork {
  nodes: WaterNetworkNode[];
  pipes: WaterPipe[];
  farms: WaterFarm[];
  source: string;
  sink: string; // virtual super-sink id; synthesised by the backend adapter
  sources?: string[]; // multi-source list; if absent, single source via `source`
}

// ── Phase 1 step frame ────────────────────────────────────────────────────────

export interface WaterStepFrame {
  action: string;
  metrics: Record<string, unknown>;
  state: {
    nodes: string[];
    edges: Array<{ source: string; target: string; weight?: number }>;
    activeNodes: string[];
    activeEdges: Array<{ source: string; target: string }>;
    phase: string;
    isTerminal?: boolean;
    isAccepted?: boolean;
    warmStart?: boolean;
    sourceSide?: string[];
    sinkSide?: string[];
    sourceCutEdges?: Array<{ from: string; to: string; weight: number }>;
    sinkCutEdges?: Array<{ from: string; to: string; weight: number }>;
    universalEdges?: Array<{ from: string; to: string; weight: number }>;
    edgeFlows?: Record<string, number>;
    cutCapacity?: number;
    slackUp?: number | null;
    nextBottleneck?: [string, string] | null;
  };
}

// ── Phase 2 (Branch & Bound) types ───────────────────────────────────────────

export interface BBTreeNode {
  id: string;
  parent: string | null;
  depth: number;
  included: string[];      // farm IDs in this node's partial selection
  bound: number;
  value: number;
  demand: number;
  pruned: boolean;
  feasible: boolean | null;
}

export interface BBFrame {
  action: string;
  metrics: Record<string, unknown>;
  state: {
    tree: BBTreeNode[];
    selectedFarms: string[];  // current incumbent farm IDs
    phase: string;
    isTerminal?: boolean;
    isAccepted?: boolean;
    capacity: number;
    boundMode: string;
    optimalValue?: number;
    quality?: string;
  };
}

// ── Phase 3 (Scheduling) types ───────────────────────────────────────────────

export interface ScheduleBin {
  index: number;
  farms: Array<{ id: string; demand: number }>;
  usedCapacity: number;
  remaining: number;
}

export interface ScheduleEntry {
  farmId: string;
  startHr: number;
  endHr: number;
  slot: number;
}

export interface ScheduleFrame {
  action: string;
  metrics: Record<string, unknown>;
  state: {
    phase: string;
    mode: string;
    quality?: string;
    selectedFarms: string[];
    // coloring / mis
    nodeColoring?: Record<string, number>;
    colorPalette?: string[];
    // bin-packing
    bins?: ScheduleBin[];
    dailyQuota?: number;
    activeFarmId?: string | null;
    activeBinIndex?: number | null;
    // job-shop
    schedule?: ScheduleEntry[];
    horizon?: number;
    isTerminal?: boolean;
    isAccepted?: boolean;
  };
}

// ── Pipe-upgrade what-if response ────────────────────────────────────────────

export interface UpgradeDelta {
  maxFlowBefore: number;
  maxFlowAfter: number;
  deltaFlow: number;
  upgradedPipe: [string, string];
  pipeDelta: number;
  bottleneckBefore: string[];
  bottleneckAfter: string[];
  bottleneckMoved: boolean;
  warmStart: boolean;
}

export interface UpgradeResult {
  before: WaterStepFrame[];
  after: WaterStepFrame[];
  delta: UpgradeDelta;
}

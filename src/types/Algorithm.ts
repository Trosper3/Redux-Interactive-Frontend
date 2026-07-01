/**
 * Algorithm type system for supporting multiple approaches to solve problems
 */

export type AlgorithmType = 
  | 'convex-hull-brute-force'
  | 'convex-hull-graham-scan'
  | 'convex-hull-divide-conquer'
  | 'tsp-nearest-neighbor'
  | 'tsp-brute-force'
  
  | 'clique-brute-force'
  | 'clique-branch-bound'
  | 'knapsack-dp'
  | 'knapsack-brute-force'
  | 'knapsack-greedy'
  | 'sat-backtrack'
  | 'sat-dpll';

export interface AlgorithmMetadata {
  id: AlgorithmType;
  name: string;
  description: string;
  complexity: {
    time: string;
    space: string;
  };
  bestFor: string;
  isExact: boolean; // true if algorithm guarantees optimal/correct solution
}

/**
 * Represents a single step in an algorithm's execution for animation purposes
 */
export interface AlgorithmStep {
  stepNumber: number;
  action: string; // Human-readable description of what happened
  data: Record<string, any>; // Algorithm-specific data (e.g., points being compared, edges added)
  highlight?: {
    nodes?: string[]; // IDs of nodes/items to highlight
    edges?: Array<[string, string]>; // Pairs of node IDs for edges to highlight
  };
}

/**
 * Result of running an algorithm
 */
export interface AlgorithmResult<T = any> {
  algorithm: AlgorithmType;
  solution: T;
  steps: AlgorithmStep[];
  metrics: {
    quality?: number; // 0-1 score for solution quality (1 = optimal)
    iterations?: number;
    timeComplexity?: string;
    executionTimeMs?: number;
  };
  error?: string;
}

/**
 * Configuration for which algorithms are available for a problem
 */
export interface ProblemAlgorithmConfig {
  problemId: string;
  availableAlgorithms: AlgorithmMetadata[];
  defaultAlgorithm: AlgorithmType;
}

/**
 * Registry mapping problem IDs to their available algorithms
 */
export const algorithmRegistry: Record<string, AlgorithmMetadata[]> = {
  'convex-hull': [
    {
      id: 'convex-hull-brute-force',
      name: 'Brute Force',
      description: 'Check all pairs of points to find hull edges. Simple but slow.',
      complexity: { time: 'O(n³)', space: 'O(n)' },
      bestFor: 'Educational purposes, small datasets (< 20 points)',
      isExact: true,
    },
    {
      id: 'convex-hull-graham-scan',
      name: 'Graham Scan',
      description: 'Sort points by polar angle and scan counterclockwise.',
      complexity: { time: 'O(n log n)', space: 'O(n)' },
      bestFor: 'General purpose, efficient and easy to understand',
      isExact: true,
    },
    {
      id: 'convex-hull-divide-conquer',
      name: 'Divide and Conquer',
      description: 'Recursively find hulls of subsets and merge.',
      complexity: { time: 'O(n log n)', space: 'O(n)' },
      bestFor: 'Demonstration of divide-and-conquer paradigm',
      isExact: true,
    },
  ],
  'tsp': [
    {
      id: 'tsp-nearest-neighbor',
      name: 'Nearest Neighbor Heuristic',
      description: 'Greedy approach: always visit the nearest unvisited city.',
      complexity: { time: 'O(n²)', space: 'O(n)' },
      bestFor: 'Fast approximation, good for large instances',
      isExact: false,
    },
    {
      id: 'tsp-brute-force',
      name: 'Brute Force (Exact)',
      description: 'Try all permutations to find the optimal tour.',
      complexity: { time: 'O(n!)', space: 'O(n)' },
      bestFor: 'Finding optimal solution for small graphs (≤ 10 cities)',
      isExact: true,
    },
  ],
  'clique': [
    {
      id: 'clique-brute-force',
      name: 'Brute Force',
      description: 'Enumerate all subsets and check if they form a clique.',
      complexity: { time: 'O(2ⁿ × n²)', space: 'O(n)' },
      bestFor: 'Small graphs (≤ 20 vertices), guaranteed optimal',
      isExact: true,
    },
    {
      id: 'clique-branch-bound',
      name: 'Branch and Bound',
      description: 'Prune search tree using upper bounds on clique size.',
      complexity: { time: 'O(2ⁿ)', space: 'O(n)' },
      bestFor: 'Medium graphs, faster than brute force with pruning',
      isExact: true,
    },
  ],
  'knapsack': [
    {
      id: 'knapsack-dp',
      name: 'Dynamic Programming',
      description: 'Build optimal solution bottom-up using 2D table filling.',
      complexity: { time: 'O(n × W)', space: 'O(n × W)' },
      bestFor: 'General purpose, optimal solution, moderate capacity',
      isExact: true,
    },
    {
      id: 'knapsack-brute-force',
      name: 'Brute Force',
      description: 'Try all 2ⁿ combinations of items to find optimal.',
      complexity: { time: 'O(2ⁿ)', space: 'O(n)' },
      bestFor: 'Educational: shows exponential complexity, small item sets (≤ 20)',
      isExact: true,
    },
    {
      id: 'knapsack-greedy',
      name: 'Greedy (Value/Weight Ratio)',
      description: 'Greedily select items with highest value-to-weight ratio.',
      complexity: { time: 'O(n log n)', space: 'O(n)' },
      bestFor: 'Fast approximation, not guaranteed optimal',
      isExact: false,
    },
  ],
};

/**
 * Get algorithms available for a specific problem
 */
export function getAlgorithmsForProblem(problemId: string): AlgorithmMetadata[] {
  return algorithmRegistry[problemId] || [];
}

/**
 * Get metadata for a specific algorithm
 */
export function getAlgorithmMetadata(algorithmId: AlgorithmType): AlgorithmMetadata | null {
  for (const algorithms of Object.values(algorithmRegistry)) {
    const found = algorithms.find(a => a.id === algorithmId);
    if (found) return found;
  }
  return null;
}

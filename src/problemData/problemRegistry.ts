export type ProblemCategory = 'P' | 'Context-Free' | 'NP-Complete' | 'NP-Hard';

// Add Problem ID Here Separated By Pipes //
export type ProblemId =
'dfa' | 'nfa' | 'dpda' | 'npda' | 'knapsack' | 'subset-sum' | 'clique' | 'regex' | 'tsp' | 'sat' | 'convex-hull' | 'graph-coloring' | 'bin-packing' | 'pump-scheduling' |
'prime-factor' | 'edit-distance' | 'sudoku' | 'shortest-path' | 'mst' | 'vertex-cover' | 'dominating-set' | 'sat3' | 'scc' | 'min-st-cut' | 'min-st-cut-dual' | 'water-allocation'

export type ProblemDefinition = {
  id: ProblemId;
  name: string;
  category: ProblemCategory;
  icon: 'dfa' | 'nfa' | 'emoji';
  emoji?: string;
  specId?: string;
  visualizationType?: 'graph' | 'grid' | 'dpgrid' | 'geometry' | 'text' | 'automaton' | 'graphBuilder';
};

// Add Problem Definitions Here //
export const problems: ProblemDefinition[] = [
  { id: 'dfa', name: 'Deterministic Finite Automaton', icon: 'dfa', category: 'P', specId: 'dfa', visualizationType: 'automaton' },
  { id: 'nfa', name: 'Nondeterministic Finite Automaton', icon: 'nfa', category: 'P', specId: 'nfa', visualizationType: 'automaton' },
  { id: 'dpda', name: 'Deterministic Pushdown Automaton', icon: 'emoji', emoji: '📚', category: 'Context-Free', specId: 'dpda', visualizationType: 'text' },
  { id: 'npda', name: 'Nondeterministic Pushdown Automaton', icon: 'emoji', emoji: '🧵', category: 'Context-Free', specId: 'npda', visualizationType: 'text' },
  { id: 'knapsack', name: 'Knapsack Problem', icon: 'emoji', emoji: '🎒', category: 'NP-Complete', specId: 'knapsack', visualizationType: 'dpgrid' },
  { id: 'subset-sum', name: 'Subset Sum', icon: 'emoji', emoji: '➕', category: 'NP-Complete', specId: 'subset-sum', visualizationType: 'grid' },
  { id: 'clique', name: 'Clique', icon: 'emoji', emoji: '🕸️', category: 'NP-Complete', specId: 'clique', visualizationType: 'graph' },
  { id: 'graph-coloring', name: 'Graph Coloring', icon: 'emoji', emoji: '🎨', category: 'NP-Complete', specId: 'graph-coloring', visualizationType: 'text' },
  { id: 'regex', name: 'Regular Expressions', icon: 'emoji', emoji: '🔤', category: 'P', specId: 'regex', visualizationType: 'automaton' },
  { id: 'convex-hull', name: 'Convex Hull', icon: 'emoji', emoji: '📐', category: 'P', specId: 'convex-hull', visualizationType: 'geometry' },
  { id: 'pump-scheduling', name: 'Pump Scheduling', icon: 'emoji', emoji: '⚙️', category: 'NP-Hard', specId: 'pump-scheduling', visualizationType: 'graph' },
  { id: 'bin-packing', name: 'Bin Packing', icon: 'emoji', emoji: '📦', category: 'NP-Hard', specId: 'bin-packing', visualizationType: 'text' },
  { id: 'tsp', name: 'Traveling Salesman Problem', icon: 'emoji', emoji: '🧳', category: 'NP-Hard', specId: 'tsp', visualizationType: 'geometry' },
  { id: 'sat', name: 'Boolean Satisfiability Problem (SAT)', icon: 'emoji', emoji: '🧩', category: 'NP-Complete', specId: 'sat', visualizationType: 'text' },
  { id: 'prime-factor', name: 'Prime Factorization', icon: 'emoji', emoji: '🔢', category: 'P', visualizationType: 'text' },
  { id: 'edit-distance', name: 'Edit Distance', icon: 'emoji', emoji: '✏️', category: 'P', visualizationType: 'dpgrid' },
  { id: 'sudoku', name: 'Sudoku', icon: 'emoji', emoji: '🔲', category: 'NP-Complete', visualizationType: 'grid' },
  { id: 'shortest-path', name: 'Shortest Path (Dijkstra)', icon: 'emoji', emoji: '🗺️', category: 'P', visualizationType: 'graph' },
  { id: 'mst', name: 'Minimum Spanning Tree (Kruskal)', icon: 'emoji', emoji: '🌲', category: 'P', visualizationType: 'graph' },
  { id: 'vertex-cover', name: 'Vertex Cover', icon: 'emoji', emoji: '🛡️', category: 'NP-Complete', visualizationType: 'graph' },
  { id: 'dominating-set', name: 'Dominating Set', icon: 'emoji', emoji: '👑', category: 'NP-Complete', visualizationType: 'graph' },
  { id: 'sat3', name: '3-SAT', icon: 'emoji', emoji: '🔀', category: 'NP-Complete', visualizationType: 'text' },
  { id: 'scc', name: 'Strongly Connected Components', icon: 'emoji', emoji: '🔗', category: 'P', visualizationType: 'graph' },
  { id: 'min-st-cut', name: 'Minimum S-T Cut', icon: 'emoji', emoji: '✂️', category: 'P', visualizationType: 'graph' },
  { id: 'min-st-cut-dual', name: 'Min S-T Cut + 2 BFS (Universal Bottleneck)', icon: 'emoji', emoji: '🔀', category: 'P', visualizationType: 'graph' },
  { id: 'water-allocation', name: 'Water Allocation Lab', icon: 'emoji', emoji: '💧', category: 'NP-Hard', specId: 'water-allocation', visualizationType: 'graph' },
];

export const categories: ProblemCategory[] = ['P', 'Context-Free', 'NP-Complete', 'NP-Hard'];

export const categoryLabels: Record<ProblemCategory, string> = {
  P: 'P (Polynomial)',
  'Context-Free': 'Context-Free',
  'NP-Complete': 'NP-Complete',
  'NP-Hard': 'NP-Hard',
};

// Add Problem Titles Here //
export const problemTitles: Record<ProblemId, string> = {
  dfa: 'Deterministic Finite Automaton',
  nfa: 'Nondeterministic Finite Automaton',
  dpda: 'Deterministic Pushdown Automaton',
  npda: 'Nondeterministic Pushdown Automaton',
  knapsack: 'Knapsack Problem',
  'subset-sum': 'Subset Sum',
  clique: 'Clique',
  'graph-coloring': 'Graph Coloring',
  regex: 'Regular Expressions',
  'convex-hull': 'Convex Hull',
  'pump-scheduling': 'Pump Scheduling',
  'bin-packing': 'Bin Packing',
  tsp: 'Traveling Salesman Problem',
  sat: 'Boolean Satisfiability Problem (SAT)',
  'prime-factor': 'Prime Factorization',
  'edit-distance': 'Edit Distance',
  sudoku: 'Sudoku',
  'shortest-path': 'Shortest Path (Dijkstra)',
  mst: 'Minimum Spanning Tree (Kruskal)',
  'vertex-cover': 'Vertex Cover',
  'dominating-set': 'Dominating Set',
  sat3: '3-SAT',
  scc: 'Strongly Connected Components',
  'min-st-cut': 'Minimum S-T Cut',
  'min-st-cut-dual': 'Min S-T Cut + 2 BFS (Universal Bottleneck)',
  'water-allocation': 'Water Allocation Lab',
};
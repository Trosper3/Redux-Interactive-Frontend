export interface AlgorithmStep {
  stepNumber: number;
  description: string;
  visualization: {
    [key: string]: any; // Algorithm-specific visualization data
  };
}

export interface Algorithm {
  id: string;
  name: string;
  description: string;
  generateSteps: (input: any) => AlgorithmStep[];
}

export interface ProblemAlgorithms {
  algorithms: Algorithm[];
  defaultAlgorithm: string;
}

// Convex Hull Algorithms
export const convexHullAlgorithms: ProblemAlgorithms = {
  algorithms: [
    {
      id: 'bruteforce',
      name: 'Brute Force',
      description: 'Check every pair of points to find hull edges',
      generateSteps: (points: any[]) => {
        // For brute force: generate steps that check each pair
        const steps: AlgorithmStep[] = [
          {
            stepNumber: 0,
            description: 'Start: Check all point pairs for convex hull edges',
            visualization: { highlightedPoints: [], hullPoints: [], message: 'Brute Force: O(n³) - check every pair of points' },
          },
        ];

        // Add steps for checking significant pairs
        for (let i = 0; i < Math.min(points.length, 15); i++) {
          steps.push({
            stepNumber: steps.length,
            description: `Checking point P${i + 1} against all others`,
            visualization: { highlightedPoints: [i], message: `Comparing P${i + 1} with other candidates` },
          });
        }

        steps.push({
          stepNumber: steps.length,
          description: 'Found convex hull',
          visualization: { highlightedPoints: [], hullPoints: [], message: 'Hull computation complete' },
        });

        return steps;
      },
    },
    {
      id: 'divideconquer',
      name: 'Divide & Conquer',
      description: 'Recursively divide points and merge convex hulls',
      generateSteps: (points: any[]) => {
        const steps: AlgorithmStep[] = [
          {
            stepNumber: 0,
            description: 'Start: Sort points by x-coordinate',
            visualization: { message: 'Divide & Conquer: O(n log n) - sort then merge' },
          },
          {
            stepNumber: 1,
            description: 'Divide points into left and right halves',
            visualization: { message: 'Dividing into 2 subproblems' },
          },
          {
            stepNumber: 2,
            description: 'Recursively find left hull',
            visualization: { message: 'Computing left half convex hull' },
          },
          {
            stepNumber: 3,
            description: 'Recursively find right hull',
            visualization: { message: 'Computing right half convex hull' },
          },
          {
            stepNumber: 4,
            description: 'Find upper and lower bridges',
            visualization: { message: 'Finding connecting edges between hulls' },
          },
          {
            stepNumber: 5,
            description: 'Merge hulls into final result',
            visualization: { message: 'Merging into complete convex hull' },
          },
        ];
        return steps;
      },
    },
  ],
  defaultAlgorithm: 'divideconquer',
};

// Sorting Algorithms
export const sortingAlgorithms: ProblemAlgorithms = {
  algorithms: [
    {
      id: 'bubblesort',
      name: 'Bubble Sort',
      description: 'Repeatedly swap adjacent elements if out of order',
      generateSteps: (numbers: number[]) => {
        const steps: AlgorithmStep[] = [];
        const arr = [...numbers];
        let stepNum = 0;

        steps.push({
          stepNumber: stepNum++,
          description: 'Start: Bubble Sort - O(n²)',
          visualization: { comparingIndices: [], swappedIndices: [], sortedIndices: [], message: 'Comparing adjacent elements' },
        });

        for (let i = 0; i < arr.length; i++) {
          for (let j = 0; j < arr.length - i - 1; j++) {
            steps.push({
              stepNumber: stepNum++,
              description: `Compare arr[${j}]=${arr[j]} and arr[${j + 1}]=${arr[j + 1]}`,
              visualization: { comparingIndices: [j, j + 1], swappedIndices: [], sortedIndices: [], message: `Comparing positions ${j} and ${j + 1}` },
            });

            if (arr[j] > arr[j + 1]) {
              [arr[j], arr[j + 1]] = [arr[j + 1], arr[j]];
              steps.push({
                stepNumber: stepNum++,
                description: `Swap arr[${j}] and arr[${j + 1}]`,
                visualization: { comparingIndices: [], swappedIndices: [j, j + 1], sortedIndices: [], message: `Swapped positions ${j} and ${j + 1}` },
              });
            }
          }
          steps.push({
            stepNumber: stepNum++,
            description: `Pass ${i + 1} complete - arr[${arr.length - i - 1}] is in final position`,
            visualization: { comparingIndices: [], swappedIndices: [], sortedIndices: [arr.length - i - 1], message: `Sorted position ${arr.length - i - 1}` },
          });
        }

        return steps;
      },
    },
    {
      id: 'mergesort',
      name: 'Merge Sort',
      description: 'Divide and merge: recursively split and merge sorted subarrays',
      generateSteps: (numbers: number[]) => {
        const steps: AlgorithmStep[] = [];
        let stepNum = 0;

        steps.push({
          stepNumber: stepNum++,
          description: 'Start: Merge Sort - O(n log n)',
          visualization: { message: 'Dividing array into individual elements' },
        });

        steps.push({
          stepNumber: stepNum++,
          description: 'Divide phase: split into single elements',
          visualization: { message: `Split into ${numbers.length} pieces` },
        });

        const levels = Math.ceil(Math.log2(numbers.length));
        for (let level = 0; level < levels; level++) {
          steps.push({
            stepNumber: stepNum++,
            description: `Merge phase level ${level + 1}`,
            visualization: { message: `Merging at level ${level + 1}` },
          });
        }

        steps.push({
          stepNumber: stepNum++,
          description: 'Complete: Array fully sorted',
          visualization: { message: 'Merge sort complete' },
        });

        return steps;
      },
    },
  ],
  defaultAlgorithm: 'mergesort',
};

// DFA/NFA Animation Steps
export const dfaNfaAlgorithms: ProblemAlgorithms = {
  algorithms: [
    {
      id: 'standard',
      name: 'Standard Execution',
      description: 'Trace through each state transition step by step',
      generateSteps: (input: any) => {
        // This will be generated dynamically based on the actual DFA/NFA
        return [];
      },
    },
  ],
  defaultAlgorithm: 'standard',
};

// Algorithm Registry
export const algorithmRegistry: Record<string, ProblemAlgorithms> = {
  convexhull: convexHullAlgorithms,
  sorting: sortingAlgorithms,
  dfa: dfaNfaAlgorithms,
  nfa: dfaNfaAlgorithms,
};

export const getAlgorithmsForProblem = (problemType: string): ProblemAlgorithms | null => {
  return algorithmRegistry[problemType.toLowerCase()] || null;
};

export const getAlgorithmById = (problemType: string, algorithmId: string): Algorithm | null => {
  const algorithms = getAlgorithmsForProblem(problemType);
  if (!algorithms) return null;
  return algorithms.algorithms.find(a => a.id === algorithmId) || null;
};

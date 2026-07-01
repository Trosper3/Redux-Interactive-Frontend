/**
 * Traveling Salesman Problem algorithms with step-by-step execution
 * Supports: Nearest Neighbor, Brute Force (Exact)
 */

import { AlgorithmResult, AlgorithmStep, AlgorithmType } from '../types/Algorithm';

type City = {
  name: string;
  x: number;
  y: number;
};

/**
 * Euclidean distance between two cities
 */
function distance(a: City, b: City): number {
  return Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2);
}

/**
 * Calculate total tour length
 */
function tourLength(cities: City[], tour: number[]): number {
  let total = 0;
  for (let i = 0; i < tour.length - 1; i++) {
    total += distance(cities[tour[i]], cities[tour[i + 1]]);
  }
  return total;
}

/**
 * Nearest Neighbor Heuristic
 * Greedy: always visit the nearest unvisited city
 * Time: O(n²), Space: O(n)
 */
function nearestNeighborTSP(cities: City[], startIndex: number): AlgorithmResult {
  const steps: AlgorithmStep[] = [];
  let stepCount = 0;

  if (cities.length < 2) {
    return {
      algorithm: 'tsp-nearest-neighbor',
      solution: Array.from({ length: cities.length }, (_, i) => i),
      steps: [{
        stepNumber: 0,
        action: 'Not enough cities for TSP',
        data: { cityCount: cities.length },
      }],
      metrics: { quality: 1 },
    };
  }

  steps.push({
    stepNumber: stepCount++,
    action: `Starting Nearest Neighbor from ${cities[startIndex].name}`,
    data: { startCity: startIndex, cityCount: cities.length },
    highlight: { nodes: [startIndex.toString()] },
  });

  const unvisited = new Set(Array.from({ length: cities.length }, (_, i) => i));
  const tour = [startIndex];
  unvisited.delete(startIndex);
  let current = startIndex;
  let totalDistance = 0;

  while (unvisited.size > 0) {
    let nearest = -1;
    let nearestDist = Infinity;

    // Find nearest unvisited city
    unvisited.forEach(candidate => {
      const d = distance(cities[current], cities[candidate]);
      if (d < nearestDist) {
        nearestDist = d;
        nearest = candidate;
      }
    });

    if (nearest === -1) break;

    totalDistance += nearestDist;
    tour.push(nearest);
    unvisited.delete(nearest);

    steps.push({
      stepNumber: stepCount++,
      action: `Visit ${cities[nearest].name} from ${cities[current].name} (distance: ${nearestDist.toFixed(2)})`,
      data: {
        from: current,
        to: nearest,
        distance: nearestDist,
        visitedCount: cities.length - unvisited.size,
        totalDistance,
        tour: [...tour],
      },
      highlight: {
        nodes: tour.map(i => i.toString()),
        edges: tour.slice(0, -1).map((i, idx) => [i.toString(), tour[idx + 1].toString()]),
      },
    });

    current = nearest;
  }

  // Return to start
  const finalDist = distance(cities[current], cities[startIndex]);
  totalDistance += finalDist;
  tour.push(startIndex);

  steps.push({
    stepNumber: stepCount++,
    action: `Return to ${cities[startIndex].name} (distance: ${finalDist.toFixed(2)})`,
    data: { totalDistance, tour, quality: 0.75 },
  });

  return {
    algorithm: 'tsp-nearest-neighbor',
    solution: tour,
    steps,
    metrics: {
      quality: 0.75, // Typically 75% of optimal
      iterations: cities.length,
    },
  };
}

/**
 * Brute Force TSP (Exact Solution)
 * Try all permutations to find optimal tour
 * Time: O(n!), Space: O(n)
 */
function bruteForceTSP(cities: City[], startIndex: number): AlgorithmResult {
  const steps: AlgorithmStep[] = [];
  let stepCount = 0;

  if (cities.length < 2) {
    return {
      algorithm: 'tsp-brute-force',
      solution: Array.from({ length: cities.length }, (_, i) => i),
      steps: [{
        stepNumber: 0,
        action: 'Not enough cities for TSP',
        data: { cityCount: cities.length },
      }],
      metrics: { quality: 1, iterations: 0 },
    };
  }

  steps.push({
    stepNumber: stepCount++,
    action: `Starting Brute Force TSP from ${cities[startIndex].name}`,
    data: { startCity: startIndex, cityCount: cities.length },
  });

  // Generate all permutations of non-start cities
  const otherIndices = Array.from({ length: cities.length }, (_, i) => i).filter(i => i !== startIndex);

  const permute = (items: number[]): number[][] => {
    if (items.length <= 1) return [items];
    const result: number[][] = [];
    for (let i = 0; i < items.length; i++) {
      const [item] = items.splice(i, 1);
      permute(items).forEach(perm => result.push([item, ...perm]));
      items.splice(i, 0, item);
    }
    return result;
  };

  const permutations = permute(otherIndices);

  steps.push({
    stepNumber: stepCount++,
    action: `Generated ${permutations.length} permutations to evaluate`,
    data: { permutationCount: permutations.length },
  });

  let bestTour = [startIndex, ...otherIndices, startIndex];
  let bestLength = tourLength(cities, bestTour);

  // Evaluate each permutation
  permutations.forEach((perm, idx) => {
    const tour = [startIndex, ...perm, startIndex];
    const length = tourLength(cities, tour);

    if (idx % Math.max(1, Math.floor(permutations.length / 10)) === 0) {
      steps.push({
        stepNumber: stepCount++,
        action: `Evaluated ${idx + 1}/${permutations.length} tours (Best so far: ${bestLength.toFixed(2)})`,
        data: { tourCount: idx + 1, bestLength, currentLength: length },
      });
    }

    if (length < bestLength) {
      bestLength = length;
      bestTour = tour;

      steps.push({
        stepNumber: stepCount++,
        action: `Found better tour: ${bestTour.map(i => cities[i].name).join(' → ')} (${bestLength.toFixed(2)})`,
        data: { tour: bestTour, length: bestLength },
        highlight: { nodes: bestTour.map(i => i.toString()) },
      });
    }
  });

  steps.push({
    stepNumber: stepCount++,
    action: `Brute Force complete: Optimal tour found (${bestLength.toFixed(2)})`,
    data: { tour: bestTour, length: bestLength, quality: 1 },
  });

  return {
    algorithm: 'tsp-brute-force',
    solution: bestTour,
    steps,
    metrics: {
      quality: 1,
      iterations: permutations.length,
    },
  };
}

// Note: 2-Opt Local Search removed per UX decision.

/**
 * Main dispatcher for TSP algorithms
 */
export function solveTSP(
  cities: City[],
  startIndex: number,
  algorithm: AlgorithmType
): AlgorithmResult {
  switch (algorithm) {
    case 'tsp-nearest-neighbor':
      return nearestNeighborTSP(cities, startIndex);
    case 'tsp-brute-force':
      return bruteForceTSP(cities, startIndex);
    default:
      return {
        algorithm: 'tsp-nearest-neighbor',
        solution: [],
        steps: [],
        metrics: {},
        error: `Unknown algorithm: ${algorithm}`,
      };
  }
}

/**
 * Convex Hull algorithms with step-by-step execution tracking
 * Supports: Brute Force, Graham Scan, Divide and Conquer
 */

import { AlgorithmResult, AlgorithmStep, AlgorithmType } from '../types/Algorithm';

type Point = {
  id: string;
  x: number;
  y: number;
};

/**
 * Cross product of vectors OA and OB
 * Positive: counterclockwise, Negative: clockwise, Zero: collinear
 */
function cross(o: Point, a: Point, b: Point): number {
  return (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
}

/**
 * Euclidean distance between two points
 */
function distance(a: Point, b: Point): number {
  return Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2);
}

/**
 * Brute Force Convex Hull Algorithm
 * Checks every pair of points to see if they form a hull edge
 * Time: O(n³), Space: O(n)
 */
function bruteForceConvexHull(points: Point[]): AlgorithmResult {
  const steps: AlgorithmStep[] = [];
  let stepCount = 0;

  if (points.length < 3) {
    return {
      algorithm: 'convex-hull-brute-force',
      solution: points,
      steps: [{
        stepNumber: 0,
        action: 'Not enough points for a hull',
        data: { points },
      }],
      metrics: { iterations: 0, quality: 1 },
    };
  }

  // Step 1: Check all point pairs
  steps.push({
    stepNumber: stepCount++,
    action: 'Starting brute force convex hull',
    data: { pointCount: points.length },
  });

  const hullEdges: Array<[Point, Point]> = [];
  let iterationCount = 0;

  // For each pair of points, check if they form a hull edge
  for (let i = 0; i < points.length; i++) {
    for (let j = i + 1; j < points.length; j++) {
      const p1 = points[i];
      const p2 = points[j];

      // Check if all other points are on one side of the line p1-p2
      let allOnOneSide = true;
      let hasPointOnLeft = false;
      let hasPointOnRight = false;

      for (let k = 0; k < points.length; k++) {
        if (k !== i && k !== j) {
          iterationCount++;
          const crossProd = cross(p1, p2, points[k]);
          // For smaller inputs, emit a detailed comparison step to aid animations/teaching.
          if (points.length <= 30) {
            steps.push({
              stepNumber: stepCount++,
              action: `Compare ${p1.id}, ${p2.id} with ${points[k].id}`,
              data: { pair: [p1.id, p2.id], checking: points[k].id, cross: crossProd },
              highlight: { nodes: [p1.id, p2.id, points[k].id] },
            });
          }
          if (crossProd > 0) hasPointOnLeft = true;
          if (crossProd < 0) hasPointOnRight = true;
          if (hasPointOnLeft && hasPointOnRight) {
            allOnOneSide = false;
            break;
          }
        }
      }

      iterationCount++;

      // If all points are on one side or on the line, this edge is on the hull
      if (allOnOneSide) {
        // Check if this edge is not already added in reverse
        const alreadyExists = hullEdges.some(([a, b]) => 
          (a.id === p2.id && b.id === p1.id) || (a.id === p1.id && b.id === p2.id)
        );

        if (!alreadyExists) {
          hullEdges.push([p1, p2]);

          steps.push({
            stepNumber: stepCount++,
            action: `Found hull edge: ${p1.id} ↔ ${p2.id}`,
            data: {
              edge: [p1.id, p2.id],
              comparisonCount: iterationCount,
            },
            highlight: {
              edges: [[p1.id, p2.id]],
              nodes: [p1.id, p2.id],
            },
          });
        }
      }
    }
  }

  // Convert edges to ordered hull points
  const hullPoints: Point[] = [];
  const visited = new Set<string>();

  if (hullEdges.length > 0) {
    let current = hullEdges[0][0];
    hullPoints.push(current);
    visited.add(current.id);

    while (hullPoints.length < hullEdges.length) {
      let found = false;
      for (const [p1, p2] of hullEdges) {
        if (p1.id === current.id && !visited.has(p2.id)) {
          hullPoints.push(p2);
          visited.add(p2.id);
          current = p2;
          found = true;
          break;
        } else if (p2.id === current.id && !visited.has(p1.id)) {
          hullPoints.push(p1);
          visited.add(p1.id);
          current = p1;
          found = true;
          break;
        }
      }
      if (!found) break;
    }
  }

  steps.push({
    stepNumber: stepCount++,
    action: `Brute force complete: ${hullEdges.length} hull edges found`,
    data: { hullSize: hullPoints.length, hullPoints, edgeCount: hullEdges.length },
  });

  return {
    algorithm: 'convex-hull-brute-force',
    solution: hullPoints,
    steps,
    metrics: {
      iterations: iterationCount,
      quality: 1,
    },
  };
}

/**
 * Graham Scan Convex Hull Algorithm
 * Sort by polar angle and scan counterclockwise
 * Time: O(n log n), Space: O(n)
 */
function grahamScanConvexHull(points: Point[]): AlgorithmResult {
  const steps: AlgorithmStep[] = [];
  let stepCount = 0;
  let iterationCount = 0;

  if (points.length < 3) {
    return {
      algorithm: 'convex-hull-graham-scan',
      solution: points,
      steps: [{
        stepNumber: 0,
        action: 'Not enough points for a hull',
        data: { points },
      }],
      metrics: { iterations: 0, quality: 1 },
    };
  }

  steps.push({
    stepNumber: stepCount++,
    action: 'Starting Graham Scan',
    data: { pointCount: points.length },
  });

  // Step 1: Find bottom-most point (or left-most if tie)
  let start = points[0];
  for (let i = 1; i < points.length; i++) {
    if (points[i].y < start.y || (points[i].y === start.y && points[i].x < start.x)) {
      start = points[i];
    }
  }

  steps.push({
    stepNumber: stepCount++,
    action: `Found starting point: ${start.id} (bottom-most)`,
    data: { startPoint: start },
    highlight: { nodes: [start.id] },
  });

  // Step 2: Sort by polar angle with respect to start point
  const sorted = [...points].sort((a, b) => {
    iterationCount++;
    if (a.id === start.id) return -1;
    if (b.id === start.id) return 1;

    const crossProd = cross(start, a, b);
    if (crossProd === 0) {
      // Collinear: sort by distance
      return distance(start, a) - distance(start, b);
    }
    return crossProd > 0 ? -1 : 1;
  });

  steps.push({
    stepNumber: stepCount++,
    action: 'Sorted points by polar angle',
    data: {
      sortedOrder: sorted.map(p => p.id),
    },
  });

  // Step 3: Build hull using stack
  const hull: Point[] = [];

  for (let i = 0; i < sorted.length; i++) {
    const current = sorted[i];

    // Remove points that make a right turn
    while (hull.length > 1) {
      const last = hull[hull.length - 1];
      const second = hull[hull.length - 2];
      iterationCount++;
      const cp = cross(second, last, current);

      if (cp <= 0) {
        const removed = hull.pop();
        steps.push({
          stepNumber: stepCount++,
          action: `Removed ${removed!.id} (right turn detected)`,
          data: { removedPoint: removed, reason: 'right-turn' },
        });
      } else {
        break;
      }
    }

    hull.push(current);
    steps.push({
      stepNumber: stepCount++,
      action: `Added ${current.id} to hull`,
      data: { currentHull: [...hull] },
      highlight: {
        nodes: hull.map(p => p.id),
      },
    });
  }

  steps.push({
    stepNumber: stepCount++,
    action: `Graham Scan complete: ${hull.length} points on hull`,
    data: { hullSize: hull.length, hullPoints: hull },
  });

  return {
    algorithm: 'convex-hull-graham-scan',
    solution: hull,
    steps,
    metrics: {
      iterations: iterationCount,
      quality: 1,
    },
  };
}

/**
 * Divide and Conquer Convex Hull Algorithm
 * Recursively find hulls and merge them
 * Time: O(n log n), Space: O(n)
 */
function divideConquerConvexHull(points: Point[]): AlgorithmResult {
  const steps: AlgorithmStep[] = [];
  let stepCount = 0;
  let iterationCount = 0;

  if (points.length < 3) {
    return {
      algorithm: 'convex-hull-divide-conquer',
      solution: points,
      steps: [{
        stepNumber: 0,
        action: 'Not enough points for a hull',
        data: { points },
      }],
      metrics: { iterations: 0, quality: 1 },
    };
  }

  steps.push({
    stepNumber: stepCount++,
    action: 'Starting Divide and Conquer',
    data: { pointCount: points.length },
  });

  // Sort by x-coordinate
  const sorted = [...points].sort((a, b) => a.x - b.x || a.y - b.y);

  steps.push({
    stepNumber: stepCount++,
    action: 'Sorted points by x-coordinate',
    data: { sortedOrder: sorted.map(p => p.id) },
  });

  let mergeStepCount = 0;

  const countedCross = (o: Point, a: Point, b: Point): number => {
    iterationCount++;
    return cross(o, a, b);
  };

  const findHull = (pts: Point[], depth: number = 0): Point[] => {
    if (pts.length <= 3) {
      // Use the local monotonic chain helper so small hulls stay CCW and drop collinear interior points.
      return monotonicChain(pts);
    }

    // Divide
    const mid = Math.floor(pts.length / 2);
    const left = pts.slice(0, mid);
    const right = pts.slice(mid);

    steps.push({
      stepNumber: stepCount++,
      action: `Divide: ${left.length} points left, ${right.length} points right (depth ${depth})`,
      data: { depth, leftSize: left.length, rightSize: right.length },
    });

    // Conquer
    const leftHull = findHull(left, depth + 1);
    const rightHull = findHull(right, depth + 1);

    steps.push({
      stepNumber: stepCount++,
      action: `Merge: combining ${leftHull.length}-point hull with ${rightHull.length}-point hull (depth ${depth})`,
      data: { depth, leftHullSize: leftHull.length, rightHullSize: rightHull.length },
      highlight: {
        nodes: [...leftHull.map(p => p.id), ...rightHull.map(p => p.id)],
      },
    });

    // Merge: find upper and lower tangent lines
    return mergeHulls(leftHull, rightHull, depth);
  };

  const monotonicChain = (pts: Point[]): Point[] => {
    const arr = [...pts].sort((a, b) => a.x - b.x || a.y - b.y);
    if (arr.length <= 1) return arr;

    const lower: Point[] = [];
    for (const p of arr) {
      while (lower.length >= 2 && countedCross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) {
        lower.pop();
      }
      lower.push(p);
    }

    const upper: Point[] = [];
    for (let i = arr.length - 1; i >= 0; i--) {
      const p = arr[i];
      while (upper.length >= 2 && countedCross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) {
        upper.pop();
      }
      upper.push(p);
    }

    lower.pop();
    upper.pop();
    return lower.concat(upper);
  };

  const mergeHulls = (leftHull: Point[], rightHull: Point[], depth: number): Point[] => {
    // Tangent-based merge for animation: find upper and lower tangents with step highlights
    const nL = leftHull.length;
    const nR = rightHull.length;

    // helper to advance index circularly
    const nextIdx = (arr: Point[], idx: number) => (idx + 1) % arr.length;
    const prevIdx = (arr: Point[], idx: number) => (idx - 1 + arr.length) % arr.length;

    // find rightmost of leftHull
    let i = 0;
    for (let k = 1; k < leftHull.length; k++) {
      if (leftHull[k].x > leftHull[i].x || (leftHull[k].x === leftHull[i].x && leftHull[k].y > leftHull[i].y)) i = k;
    }
    // find leftmost of rightHull
    let j = 0;
    for (let k = 1; k < rightHull.length; k++) {
      if (rightHull[k].x < rightHull[j].x || (rightHull[k].x === rightHull[j].x && rightHull[k].y < rightHull[j].y)) j = k;
    }

    const initialLeftIndex = i;
    const initialRightIndex = j;

    steps.push({
      stepNumber: stepCount++,
      action: `Initialize tangents (depth ${depth})`,
      data: { leftStart: leftHull[i].id, rightStart: rightHull[j].id },
      highlight: { nodes: [leftHull[i].id, rightHull[j].id], edges: [[leftHull[i].id, rightHull[j].id]] },
    });

    // find upper tangent
    let changed = true;
    while (changed) {
      changed = false;
      while (countedCross(rightHull[j], leftHull[i], leftHull[nextIdx(leftHull, i)]) > 0) {
        i = nextIdx(leftHull, i);
        changed = true;
        steps.push({
          stepNumber: stepCount++,
          action: `Advance left index for upper tangent to ${leftHull[i].id}`,
          data: { i: leftHull[i].id, j: rightHull[j].id, phase: 'upper' },
          highlight: { nodes: [leftHull[i].id, rightHull[j].id], edges: [[leftHull[i].id, rightHull[j].id]] },
        });
      }
      while (countedCross(leftHull[i], rightHull[j], rightHull[prevIdx(rightHull, j)]) < 0) {
        j = prevIdx(rightHull, j);
        changed = true;
        steps.push({
          stepNumber: stepCount++,
          action: `Retreat right index for upper tangent to ${rightHull[j].id}`,
          data: { i: leftHull[i].id, j: rightHull[j].id, phase: 'upper' },
          highlight: { nodes: [leftHull[i].id, rightHull[j].id], edges: [[leftHull[i].id, rightHull[j].id]] },
        });
      }
    }

    const upperLeft = leftHull[i];
    const upperRight = rightHull[j];

    // find lower tangent
    // Reset to the same starting pair used for the upper tangent, then walk in the opposite directions.
    i = initialLeftIndex;
    j = initialRightIndex;

    changed = true;
    while (changed) {
      changed = false;
      while (countedCross(leftHull[i], rightHull[j], rightHull[nextIdx(rightHull, j)]) > 0) {
        j = nextIdx(rightHull, j);
        changed = true;
        steps.push({
          stepNumber: stepCount++,
          action: `Advance right index for lower tangent to ${rightHull[j].id}`,
          data: { i: leftHull[i].id, j: rightHull[j].id, phase: 'lower' },
          highlight: { nodes: [leftHull[i].id, rightHull[j].id], edges: [[leftHull[i].id, rightHull[j].id]] },
        });
      }
      while (countedCross(rightHull[j], leftHull[i], leftHull[prevIdx(leftHull, i)]) < 0) {
        i = prevIdx(leftHull, i);
        changed = true;
        steps.push({
          stepNumber: stepCount++,
          action: `Retreat left index for lower tangent to ${leftHull[i].id}`,
          data: { i: leftHull[i].id, j: rightHull[j].id, phase: 'lower' },
          highlight: { nodes: [leftHull[i].id, rightHull[j].id], edges: [[leftHull[i].id, rightHull[j].id]] },
        });
      }
    }

    const lowerLeft = leftHull[i];
    const lowerRight = rightHull[j];

    steps.push({
      stepNumber: stepCount++,
      action: `Tangent lines established (depth ${depth})`,
      data: { upper: [upperLeft.id, upperRight.id], lower: [lowerLeft.id, lowerRight.id] },
      highlight: { edges: [[upperLeft.id, upperRight.id], [lowerLeft.id, lowerRight.id]] },
    });

    // Construct merged hull by walking from upperLeft to lowerLeft on leftHull, then lowerRight to upperRight on rightHull
    const merged: Point[] = [];

    // left side from upperLeft to lowerLeft
    let idx = leftHull.indexOf(upperLeft);
    merged.push(leftHull[idx]);
    while (leftHull[idx].id !== lowerLeft.id) {
      idx = nextIdx(leftHull, idx);
      merged.push(leftHull[idx]);
    }

    // right side from lowerRight to upperRight
    idx = rightHull.indexOf(lowerRight);
    merged.push(rightHull[idx]);
    while (rightHull[idx].id !== upperRight.id) {
      idx = nextIdx(rightHull, idx);
      merged.push(rightHull[idx]);
    }

    // Remove consecutive duplicates
    const unique: Point[] = [];
    const seen = new Set<string>();
    for (const p of merged) {
      if (!seen.has(p.id)) {
        unique.push(p);
        seen.add(p.id);
      }
    }

    const finalHull = monotonicChain([...leftHull, ...rightHull]);

    steps.push({
      stepNumber: stepCount++,
      action: `Merged hull: ${finalHull.length} vertices (depth ${depth})`,
      data: { mergedSize: finalHull.length, mergedPoints: finalHull },
      highlight: { nodes: finalHull.length > 0 ? finalHull.map(p => p.id) : [], edges: finalHull.length > 0 ? finalHull.map((p, i) => [p.id, finalHull[(i + 1) % finalHull.length].id]) : [] },
    });

    return finalHull;
  };

  const hull = findHull(sorted);

  steps.push({
    stepNumber: stepCount++,
    action: `Divide and Conquer complete: ${hull.length} points on hull`,
    data: { hullSize: hull.length, hullPoints: hull },
  });

  return {
    algorithm: 'convex-hull-divide-conquer',
    solution: hull,
    steps,
    metrics: {
      iterations: iterationCount,
      quality: 1,
    },
  };
}

/**
 * Main dispatcher for convex hull algorithms
 */
export function solveConvexHull(
  points: Point[],
  algorithm: AlgorithmType
): AlgorithmResult {
  switch (algorithm) {
    case 'convex-hull-brute-force':
      return bruteForceConvexHull(points);
    case 'convex-hull-graham-scan':
      return grahamScanConvexHull(points);
    case 'convex-hull-divide-conquer':
      return divideConquerConvexHull(points);
    default:
      return {
        algorithm: 'convex-hull-graham-scan',
        solution: [],
        steps: [],
        metrics: {},
        error: `Unknown algorithm: ${algorithm}`,
      };
  }
}

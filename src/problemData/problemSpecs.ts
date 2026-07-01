import regexSpec from './specs/regex.json';
import knapsackSpec from './specs/knapsack.json';
import tspSpec from './specs/tsp.json';
import dfaSpec from './specs/dfa.json';
import nfaSpec from './specs/nfa.json';
import dpdaSpec from './specs/dpda.json';
import npdaSpec from './specs/npda.json';
import type { ProblemSpec } from './problemSpec';
import subsetSumSpec from './specs/subset-sum.json';
import satSpec from './specs/sat.json';
import cliqueSpec from './specs/clique.json';
import graphColoringSpec from './specs/graph-coloring.json';
import convexHullSpec from './specs/convex-hull.json';
import binPackingSpec from './specs/bin-packing.json';
import pumpSchedulingSpec from './specs/pump-scheduling.json';

export const problemSpecs: Record<string, ProblemSpec> = {
  [regexSpec.id]: regexSpec as ProblemSpec,
  [knapsackSpec.id]: knapsackSpec as ProblemSpec,
  [tspSpec.id]: tspSpec as ProblemSpec,
  [dfaSpec.id]: dfaSpec as ProblemSpec,
  [nfaSpec.id]: nfaSpec as ProblemSpec,
  [dpdaSpec.id]: dpdaSpec as ProblemSpec,
  [npdaSpec.id]: npdaSpec as ProblemSpec,
  [subsetSumSpec.id]: subsetSumSpec as ProblemSpec,
  [satSpec.id]: satSpec as ProblemSpec,
  [cliqueSpec.id]: cliqueSpec as ProblemSpec,
  [graphColoringSpec.id]: graphColoringSpec as ProblemSpec,
  [convexHullSpec.id]: convexHullSpec as ProblemSpec,
  [binPackingSpec.id]: binPackingSpec as ProblemSpec,
  [pumpSchedulingSpec.id]: pumpSchedulingSpec as ProblemSpec,
};

export const getProblemSpec = (problemId: string): ProblemSpec | null => {
  return problemSpecs[problemId] ?? null;
};

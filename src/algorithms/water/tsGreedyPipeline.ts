// J.2 browser fast-loop — synchronous greedy Phase 2 (selection) and Phase 3 (schedule).
// Provides instant visual feedback on drag; quality field is always 'heuristic'.
// No guarantee of optimality — say so in the action string and quality field.

import type { WaterNetwork, BBFrame, ScheduleFrame } from '../../types/WaterNetwork';

// Phase 2: greedy farm selection by value/demand ratio (fractional-knapsack order).
// Ignores network structure — fast but may select infeasible sets on tight networks.
export function tsGreedySelection(network: WaterNetwork, maxFlow: number): BBFrame[] {
  const sorted = [...network.farms].sort(
    (a, b) => b.value / b.demand - a.value / a.demand,
  );

  let remaining = maxFlow;
  const selected: string[] = [];
  let totalValue = 0;

  for (const farm of sorted) {
    if (farm.demand <= remaining) {
      selected.push(farm.id);
      remaining -= farm.demand;
      totalValue += farm.value;
    }
  }

  return [{
    action: `[fast] Greedy selection: ${selected.length} farms, value=${totalValue} — exact B&B loading…`,
    metrics: { optimal_value: totalValue, n_selected: selected.length, quality: 'heuristic' },
    state: {
      tree: [],
      selectedFarms: selected,
      phase:        'result',
      isTerminal:   true,
      isAccepted:   true,
      capacity:     maxFlow,
      boundMode:    'fractional',
      optimalValue: totalValue,
      quality:      'heuristic',
    },
  }];
}

// Phase 3: greedy schedule — one terminal frame per mode.
export function tsGreedySchedule(
  network: WaterNetwork,
  selectedFarmIds: string[],
  mode: string,
  dailyQuota: number,
): ScheduleFrame[] {
  const farms = network.farms.filter(f => selectedFarmIds.includes(f.id));

  if (mode === 'bin-packing') {
    const bins: Array<{
      index: number;
      farms: Array<{ id: string; demand: number }>;
      usedCapacity: number;
      remaining: number;
    }> = [];
    let cur = { index: 0, farms: [] as Array<{ id: string; demand: number }>, usedCapacity: 0, remaining: dailyQuota };
    bins.push(cur);

    for (const f of farms) {
      if (f.demand <= cur.remaining) {
        cur.farms.push({ id: f.id, demand: f.demand });
        cur.usedCapacity += f.demand;
        cur.remaining    -= f.demand;
      } else {
        cur = { index: bins.length, farms: [{ id: f.id, demand: f.demand }], usedCapacity: f.demand, remaining: dailyQuota - f.demand };
        bins.push(cur);
      }
    }

    return [{
      action: `[fast] Bin-packing: ${bins.length} bins (heuristic)`,
      metrics: { bins: bins.length, quality: 'heuristic' },
      state: {
        phase: 'result', mode: 'bin-packing', quality: 'heuristic',
        selectedFarms: selectedFarmIds,
        bins, dailyQuota,
        isTerminal: true, isAccepted: true,
      },
    }];
  }

  if (mode === 'job-shop') {
    const schedule: Array<{ farmId: string; startHr: number; endHr: number; slot: number }> = [];
    let t = 0;
    for (const f of farms) {
      schedule.push({ farmId: f.id, startHr: t, endHr: t + f.durationHrs, slot: 0 });
      t += f.durationHrs;
    }
    const horizon = Math.max(24, t);

    return [{
      action: `[fast] Job-shop: ${schedule.length} entries (heuristic)`,
      metrics: { schedule_length: schedule.length, quality: 'heuristic' },
      state: {
        phase: 'result', mode: 'job-shop', quality: 'heuristic',
        selectedFarms: selectedFarmIds,
        schedule, horizon,
        isTerminal: true, isAccepted: true,
      },
    }];
  }

  if (mode === 'coloring' || mode === 'mis') {
    // Build adjacency from neighbors.
    const nodeColoring: Record<string, number> = {};
    for (const f of farms) {
      const usedColors = new Set(
        (f.neighbors ?? []).map(nid => nodeColoring[nid]).filter(c => c !== undefined),
      );
      let c = 0;
      while (usedColors.has(c)) c++;
      nodeColoring[f.id] = c;
    }

    // MIS: keep only color-0 nodes (independent set approximation).
    const misSelected = mode === 'mis'
      ? farms.filter(f => nodeColoring[f.id] === 0).map(f => f.id)
      : selectedFarmIds;

    const nColors = new Set(Object.values(nodeColoring)).size;
    const palette = ['#4ade80', '#60a5fa', '#f472b6', '#fb923c', '#a78bfa', '#34d399', '#fbbf24', '#e879f9'];

    return [{
      action: `[fast] ${mode === 'coloring' ? `Graph coloring: ${nColors} colors` : `MIS: ${misSelected.length} selected`} (heuristic)`,
      metrics: { chromatic_number: nColors, mis_value: misSelected.reduce((s, id) => s + (network.farms.find(f => f.id === id)?.value ?? 0), 0), quality: 'heuristic' },
      state: {
        phase: 'result', mode, quality: 'heuristic',
        selectedFarms: misSelected,
        nodeColoring,
        colorPalette: palette,
        isTerminal: true, isAccepted: true,
      },
    }];
  }

  // Fallback for unknown modes.
  return [{
    action: `[fast] Schedule (${mode}): heuristic`,
    metrics: { quality: 'heuristic' },
    state: {
      phase: 'result', mode, quality: 'heuristic',
      selectedFarms: selectedFarmIds,
      isTerminal: true, isAccepted: true,
    },
  }];
}

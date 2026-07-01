import { useRef, useState, useCallback } from 'react';
import type { WaterNetwork, WaterStepFrame, BBFrame, ScheduleFrame, UpgradeResult } from '../types/WaterNetwork';
import { runTSMaxFlow } from '../algorithms/water/tsMaxFlow';
import { tsGreedySelection, tsGreedySchedule } from '../algorithms/water/tsGreedyPipeline';

export type PropagatingPhase = null | 'phase1' | 'phase2' | 'phase3';

const API = 'http://localhost:8000/api/solve';

async function fetchSolve<T>(body: object): Promise<T> {
  const r = await fetch(API, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!r.ok) throw new Error(`API ${r.status}: ${await r.text()}`);
  return r.json();
}

function delay(ms: number) {
  return new Promise<void>(res => setTimeout(res, ms));
}

interface RunOptions {
  network: WaterNetwork;
  boundMode: 'fractional' | 'network';
  schedMode: string;
  pipe?: [string, string];
  delta?: number;
  phaseEnabled?: { p1: boolean; p2: boolean; p3: boolean };
}

interface PipelineCallbacks {
  onPhase1?: (frames: WaterStepFrame[]) => void;
  onPhase2: (frames: BBFrame[]) => void;
  onPhase3: (frames: ScheduleFrame[]) => void;
  onUpgrade?: (result: UpgradeResult) => void;
  onError: (e: string) => void;
}

// J.2 — synchronous TS fast-loop for instant drag feedback.
// Applies the pipe delta locally, runs TS algorithms, and fires the same callbacks
// as the Python slow-loop so the UI updates immediately.
// Errors are intentionally swallowed — the slow-loop is authoritative.
function runFastLoop(opts: RunOptions, cb: PipelineCallbacks): void {
  const { network, schedMode, pipe, delta } = opts;
  const enabled = opts.phaseEnabled ?? { p1: true, p2: true, p3: true };

  // Apply pipe delta to local copy (mirrors backend upgrade-pipe transform).
  const fastNetwork: WaterNetwork = pipe && delta !== undefined && delta !== 0
    ? {
        ...network,
        pipes: network.pipes.map(p =>
          p.from === pipe[0] && p.to === pipe[1]
            ? { ...p, capacity: p.capacity + delta }
            : p,
        ),
      }
    : network;

  try {
    let maxFlow = 0;
    if (enabled.p1) {
      const p1Frames = runTSMaxFlow(fastNetwork);
      cb.onPhase1?.(p1Frames);
      maxFlow = (p1Frames[p1Frames.length - 1]?.metrics.max_flow as number) ?? 0;
    }

    let selectedFarms: string[] = [];
    if (enabled.p2) {
      const p2Frames = tsGreedySelection(fastNetwork, enabled.p1 ? maxFlow : 0);
      cb.onPhase2(p2Frames);
      selectedFarms = (p2Frames[p2Frames.length - 1]?.state.selectedFarms ?? []) as string[];
    } else {
      selectedFarms = fastNetwork.farms.map(f => f.id);
    }

    if (enabled.p3) {
      const p3Frames = tsGreedySchedule(fastNetwork, selectedFarms, schedMode, enabled.p1 ? maxFlow : 0);
      cb.onPhase3(p3Frames);
    }
  } catch {
    // Fast-loop failure is silent; Python slow-loop still runs.
  }
}

export function useWaterPipeline() {
  const [propagating, setPropagating] = useState<PropagatingPhase>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Abort flag to cancel in-flight pipelines when a new one starts.
  const runIdRef = useRef(0);

  const runPipeline = useCallback(async (opts: RunOptions, cb: PipelineCallbacks) => {
    const runId = ++runIdRef.current;
    const alive = () => runId === runIdRef.current;

    const { network, boundMode, schedMode, pipe, delta } = opts;
    const enabled = opts.phaseEnabled ?? { p1: true, p2: true, p3: true };

    try {
      // ── Phase 1 ──────────────────────────────────────────────────────
      let p1Frames: WaterStepFrame[] = [];
      if (enabled.p1) {
        setPropagating('phase1');
        if (pipe && delta !== undefined && delta !== 0) {
          const res = await fetchSolve<UpgradeResult>({
            problem_id: 'water-allocation',
            inputs: network,
            transformation: { id: 'upgrade-pipe', pipe, delta },
          });
          if (!alive()) return;
          cb.onUpgrade?.(res);
          p1Frames = res.after;
        } else {
          p1Frames = await fetchSolve<WaterStepFrame[]>({
            problem_id: 'water-allocation',
            inputs: network,
          });
          if (!alive()) return;
          cb.onPhase1?.(p1Frames);
        }
      }

      const terminal1 = p1Frames[p1Frames.length - 1];
      const maxFlow = enabled.p1
        ? (terminal1?.metrics.max_flow ?? terminal1?.metrics.cut_capacity)
        : undefined;

      // ── Phase 2 ──────────────────────────────────────────────────────
      let bbSelectedFarms: string[] = network.farms.map(f => f.id);
      if (enabled.p2) {
        // ── Stagger 300 ms → Phase 2 (E.4 causality) ────────────────────
        await delay(300);
        if (!alive()) return;

        setPropagating('phase2');
        const p2Frames = await fetchSolve<BBFrame[]>({
          problem_id: 'water-allocation',
          inputs: {
            ...network,
            phase: 'selection',
            bound_mode: boundMode,
            ...(typeof maxFlow === 'number' && { max_flow: maxFlow }),
          },
        });
        if (!alive()) return;
        cb.onPhase2(p2Frames);

        const terminalBB = p2Frames[p2Frames.length - 1];
        bbSelectedFarms = (terminalBB?.state.selectedFarms ?? []) as string[];
      }

      // ── Phase 3 ──────────────────────────────────────────────────────
      if (enabled.p3) {
        // ── Stagger 300 ms → Phase 3 (E.4 causality) ────────────────────
        await delay(300);
        if (!alive()) return;

        setPropagating('phase3');
        const p3Frames = await fetchSolve<ScheduleFrame[]>({
          problem_id: 'water-allocation',
          inputs: {
            ...network,
            phase: 'scheduling',
            mode: schedMode,
            selected_farms: bbSelectedFarms,
            ...(typeof maxFlow === 'number' && { daily_quota: maxFlow }),
          },
        });
        if (!alive()) return;
        cb.onPhase3(p3Frames);
      }

    } catch (e: unknown) {
      if (alive()) cb.onError(String(e));
    } finally {
      if (alive()) setPropagating(null);
    }
  }, []);

  // J.2 — debounced variant for pipe-drag interactions.
  // Fast TS loop fires immediately; Python exact solve fires after debounce delay.
  const debounceUpgrade = useCallback((opts: RunOptions, cb: PipelineCallbacks) => {
    // Instant feedback via synchronous TS algorithms.
    runFastLoop(opts, cb);

    // Authoritative exact solve after the user pauses dragging.
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => runPipeline(opts, cb), 300);
  }, [runPipeline]);

  return { propagating, runPipeline, debounceUpgrade };
}

import React, { useState, useCallback, useMemo, Suspense, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import {
  Typography,
  Container,
  Box,
  Paper,
  Button,
  TextField,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  CircularProgress,
  Alert,
  Stack,
  Select,
  MenuItem,
  FormControl,
  InputLabel,
  Checkbox,
  FormControlLabel,
  Switch,
  Slider,
  Collapse,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Divider,
} from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import PauseIcon from '@mui/icons-material/Pause';
import RestartAltIcon from '@mui/icons-material/RestartAlt';
import { getProblemSpec } from '../problemData/problemSpecs';
import type { ProblemInputSpec, ProblemTransformationSpec, StandardStepFrame, ProblemModeSpec, ProblemVariableSpec, ProblemOutputMetricSpec } from '../problemData/problemSpec';
import { getCanvasComponent } from './canvas/canvasRegistry';
import TopBanner from './TopBanner';

// --- C# backend helpers (DFA only) ---

const buildDFACSharpInstance = (inputs: Record<string, any>): string => {
  const nodesList = String(inputs.states ?? '').split(',').map((s: string) => s.trim()).filter(Boolean);
  const alphaList = String(inputs.alphabet ?? '').split(',').map((s: string) => s.trim()).filter(Boolean);
  const acceptList = String(inputs.acceptStates ?? '').split(',').map((s: string) => s.trim()).filter(Boolean);
  const start = String(inputs.startState ?? '').trim();
  const input = String(inputs.inputString ?? '').trim() || 'ε';
  const edgeList = String(inputs.transitions ?? '').split(/\r?\n/)
    .map((line: string) => line.trim()).filter(Boolean)
    .map((line: string) => {
      const arrowIdx = line.indexOf('->');
      const left = line.substring(0, arrowIdx);
      const to = line.substring(arrowIdx + 2).trim();
      const commaIdx = left.indexOf(',');
      const from = left.substring(0, commaIdx).trim();
      const symbol = left.substring(commaIdx + 1).trim();
      return `(${from},${symbol},${to})`;
    });
  return `(({${nodesList.join(',')}},{${alphaList.join(',')}},{${edgeList.join(',')}},${start},{${acceptList.join(',')}}),${input})`;
};

const simulateDFAStatePath = (inputs: Record<string, any>): string[] => {
  const transMap: Record<string, string> = {};
  String(inputs.transitions ?? '').split(/\r?\n/).map((l: string) => l.trim()).filter(Boolean).forEach((line: string) => {
    const arrowIdx = line.indexOf('->');
    const left = line.substring(0, arrowIdx);
    const to = line.substring(arrowIdx + 2).trim();
    const commaIdx = left.indexOf(',');
    const from = left.substring(0, commaIdx).trim();
    const symbol = left.substring(commaIdx + 1).trim();
    transMap[`${from},${symbol}`] = to;
  });
  const start = String(inputs.startState ?? '').trim();
  const path = [start];
  let current = start;
  for (const char of String(inputs.inputString ?? '')) {
    const next = transMap[`${current},${char}`];
    if (next === undefined) { path.push('garbage'); break; }
    current = next;
    path.push(current);
  }
  return path;
};

const buildDFAStepFrames = (statePath: string[], inputs: Record<string, any>) => {
  const allNodes = String(inputs.states ?? '').split(',').map((s: string) => s.trim()).filter(Boolean);
  const acceptStates = String(inputs.acceptStates ?? '').split(',').map((s: string) => s.trim()).filter(Boolean);
  const startState = String(inputs.startState ?? '').trim();
  const inputChars = Array.from(String(inputs.inputString ?? ''));
  const hasGarbage = statePath.includes('garbage');
  const nodes = hasGarbage ? [...allNodes, 'garbage'] : allNodes;

  const allEdges = String(inputs.transitions ?? '').split(/\r?\n/)
    .map((line: string) => line.trim()).filter(Boolean)
    .map((line: string) => {
      const arrowIdx = line.indexOf('->');
      const left = line.substring(0, arrowIdx);
      const to = line.substring(arrowIdx + 2).trim();
      const commaIdx = left.indexOf(',');
      return { source: left.substring(0, commaIdx).trim(), target: to, label: left.substring(commaIdx + 1).trim() };
    });

  const finalState = statePath[statePath.length - 1];
  const isAccepted = finalState !== 'garbage' && acceptStates.includes(finalState);

  return statePath.map((_, i) => {
    const current = statePath[i];
    const historicEdges = statePath.slice(0, i).map((src, j) => ({
      source: src, target: statePath[j + 1], label: inputChars[j] ?? '',
    }));
    const isTerminal = i === statePath.length - 1;
    return {
      action: i === 0 ? `Start at ${statePath[0]}` : `Read '${inputChars[i - 1]}' → ${current}`,
      state: {
        nodes,
        edges: allEdges,
        activeNodes: [current],
        activeEdges: i > 0 ? [{ source: statePath[i - 1], target: current, label: inputChars[i - 1] ?? '' }] : [],
        allActiveEdges: historicEdges,
        acceptStates,
        startState,
        isTerminal,
        isAccepted: isTerminal ? isAccepted : false,
        acceptedEndpointStates: isTerminal && isAccepted ? [finalState] : [],
        rejectedEndpointStates: isTerminal && !isAccepted ? [finalState] : [],
        path: statePath.slice(0, i + 1),
      },
    };
  });
};

const simulateNFAFrames = (inputs: Record<string, any>) => {
  const transMap: Record<string, Record<string, string[]>> = {};
  String(inputs.transitions ?? '').split(/\r?\n/).map((l: string) => l.trim()).filter(Boolean).forEach((line: string) => {
    const arrowIdx = line.indexOf('->');
    const left = line.substring(0, arrowIdx);
    const to = line.substring(arrowIdx + 2).trim();
    const commaIdx = left.indexOf(',');
    const from = left.substring(0, commaIdx).trim();
    const symbol = left.substring(commaIdx + 1).trim();
    if (!transMap[from]) transMap[from] = {};
    if (!transMap[from][symbol]) transMap[from][symbol] = [];
    transMap[from][symbol].push(to);
  });

  type Edge = { source: string; target: string; label: string };

  const epsilonClosureWithEdges = (states: string[]): { closure: string[]; epsilonEdges: Edge[] } => {
    const closure = new Set(states);
    const stack = [...states];
    const epsilonEdges: Edge[] = [];
    while (stack.length > 0) {
      const s = stack.pop()!;
      for (const t of (transMap[s]?.['ε'] ?? [])) {
        epsilonEdges.push({ source: s, target: t, label: 'ε' });
        if (!closure.has(t)) { closure.add(t); stack.push(t); }
      }
    }
    return { closure: Array.from(closure), epsilonEdges };
  };

  const allNodes = String(inputs.states ?? '').split(',').map((s: string) => s.trim()).filter(Boolean);
  const acceptStates = String(inputs.acceptStates ?? '').split(',').map((s: string) => s.trim()).filter(Boolean);
  const startState = String(inputs.startState ?? '').trim();
  const inputChars = Array.from(String(inputs.inputString ?? ''));
  const allEdges: Edge[] = String(inputs.transitions ?? '').split(/\r?\n/)
    .map((line: string) => line.trim()).filter(Boolean)
    .map((line: string) => {
      const arrowIdx = line.indexOf('->');
      const left = line.substring(0, arrowIdx);
      const to = line.substring(arrowIdx + 2).trim();
      const commaIdx = left.indexOf(',');
      return { source: left.substring(0, commaIdx).trim(), target: to, label: left.substring(commaIdx + 1).trim() };
    });

  const dedupeEdges = (edges: Edge[]): Edge[] => {
    const seen = new Set<string>();
    return edges.filter(e => {
      const key = `${e.source}|${e.target}|${e.label}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  };

  const makeFrame = (action: string, active: string[], stepEdges: Edge[], cumEdges: Edge[], isLast: boolean) => {
    const accepted = isLast && active.some((s: string) => acceptStates.includes(s));
    return {
      action,
      state: {
        nodes: allNodes,
        edges: allEdges,
        activeNodes: active,
        activeEdges: dedupeEdges(stepEdges),
        allActiveEdges: dedupeEdges(cumEdges),
        acceptStates,
        startState,
        isTerminal: isLast,
        isAccepted: accepted,
        acceptedEndpointStates: isLast ? active.filter((s: string) => acceptStates.includes(s)) : [],
        rejectedEndpointStates: isLast ? active.filter((s: string) => !acceptStates.includes(s)) : [],
        path: active,
      },
    };
  };

  const { closure: initialStates, epsilonEdges: initialEpsilonEdges } = epsilonClosureWithEdges([startState]);
  let activeStates = initialStates;
  let cumulativeEdges: Edge[] = [...initialEpsilonEdges];

  const frames: any[] = [
    makeFrame(
      `Start: ε-closure({${startState}}) = {${activeStates.join(', ')}}`,
      activeStates,
      initialEpsilonEdges,
      cumulativeEdges,
      inputChars.length === 0,
    ),
  ];

  for (let i = 0; i < inputChars.length; i++) {
    const char = inputChars[i];
    const symbolEdges: Edge[] = [];
    const nextRaw = new Set<string>();
    for (const s of activeStates) {
      for (const t of (transMap[s]?.[char] ?? [])) {
        symbolEdges.push({ source: s, target: t, label: char });
        nextRaw.add(t);
      }
    }
    const { closure: nextStates, epsilonEdges: stepEpsilonEdges } = epsilonClosureWithEdges(Array.from(nextRaw));
    activeStates = nextStates;
    const stepEdges = [...symbolEdges, ...stepEpsilonEdges];
    cumulativeEdges = [...cumulativeEdges, ...stepEdges];
    const isLast = i === inputChars.length - 1;
    frames.push(makeFrame(
      `Read '${char}': {${activeStates.length > 0 ? activeStates.join(', ') : '∅'}}`,
      activeStates,
      stepEdges,
      cumulativeEdges,
      isLast,
    ));
    if (activeStates.length === 0) break;
  }

  return frames;
};

const GenericProblemWorkspace: React.FC = () => {
  const { problemId } = useParams<{ problemId: string }>();
  const navigate = useNavigate();
  const spec = useMemo(() => getProblemSpec(problemId || ''), [problemId]);
  const modeEntries = useMemo(() => Object.entries(spec?.modes ?? {}), [spec]);

  const buildIrrigationGraph = useCallback((fieldCount: number, conflictDensity: number, averageDuration: number, aqueductLimit: number) => {
    let seed = 2166136261;
    const mix = (value: number) => {
      seed ^= value + 0x9e3779b9 + (seed << 6) + (seed >> 2);
      seed >>>= 0;
    };

    mix(fieldCount >>> 0);
    mix(Math.round(conflictDensity * 1000));
    mix(Math.round(averageDuration * 100));
    mix(Math.round(aqueductLimit));

    const random = (() => {
      let current = seed >>> 0;
      return () => {
        current = (1664525 * current + 1013904223) >>> 0;
        return current / 0xffffffff;
      };
    })();

    const nodes = Array.from({ length: fieldCount }, (_, index) => `Field ${index + 1}`);
    const edges: Array<{ source: string; target: string }> = [];

    for (let source = 0; source < fieldCount; source += 1) {
      for (let target = source + 1; target < fieldCount; target += 1) {
        if (random() < conflictDensity / 100) {
          edges.push({ source: nodes[source], target: nodes[target] });
        }
      }
    }

    return { nodes, edges };
  }, []);

  const buildRandomConvexHullSeed = useCallback(() => {
    const pointCount = 50 + Math.floor(Math.random() * 51);
    const width = 1200;
    const height = 800;
    const margin = 80;
    const columns = Math.ceil(Math.sqrt(pointCount));
    const rows = Math.ceil(pointCount / columns);
    const cellWidth = (width - margin * 2) / Math.max(1, columns - 1);
    const cellHeight = (height - margin * 2) / Math.max(1, rows - 1);
    const jitterX = Math.max(40, cellWidth * 0.35);
    const jitterY = Math.max(40, cellHeight * 0.35);

    const points = Array.from({ length: pointCount }, (_, index) => {
      const column = index % columns;
      const row = Math.floor(index / columns);
      const x = margin + column * cellWidth + (Math.random() - 0.5) * jitterX;
      const y = margin + row * cellHeight + (Math.random() - 0.5) * jitterY;
      return `${x.toFixed(1)} ${y.toFixed(1)}`;
    });

    return points.join('\n');
  }, []);

  type PumpNode = {
    id: string;
    name: string;
    flowGpm: number;
    powerKw: number;
    startupCost: number;
  };

  type TankNode = {
    initialGallons: number;
    minGallons: number;
  };

  type DemandNode = {
    values: number[];
    peakTariff: number;
    offPeakTariff: number;
    budgetLimitDollars: number;
  };

  const parseHourRanges = useCallback((text: string) => {
    return text
      .split(/[;,\n]/)
      .map((token) => token.trim())
      .filter(Boolean)
      .flatMap((token) => {
        const match = token.match(/^(\d{1,2})(?:\s*[-–]\s*(\d{1,2}))?$/);
        if (!match) return [] as Array<[number, number]>;
        const start = Math.max(0, Math.min(23, Number(match[1])));
        const end = match[2] !== undefined ? Math.max(0, Math.min(23, Number(match[2]))) : start;
        return [[Math.min(start, end), Math.max(start, end) + 1]] as Array<[number, number]>;
      });
  }, []);

  type PumpTopologyPanelContext = Record<string, any>;
  const pumpTopologyStateRef = React.useRef<PumpTopologyPanelContext | null>(null);
  const PumpTopologyPanel = React.useMemo<React.FC>(() => {
    return function PumpTopologyPanel() {
      const ctx = pumpTopologyStateRef.current;
      if (!ctx) {
        return null;
      }

      const {
        pumpAnimationTimerRef,
        pumpAnimationsEnabled,
        setPumpAnimationsEnabled,
        pumpAnimationPlaying,
        setPumpAnimationPlaying,
        pumpAnimationSpeed,
        setPumpAnimationSpeed,
        pumpAnimationHour,
        setPumpAnimationHour,
        selectedModeId,
        setSelectedModeId,
        setLocalModeId,
        pumps,
        setPumps,
        pumpDraft,
        setPumpDraft,
        selectedPumpId,
        setSelectedPumpId,
        tank,
        setTank,
        tankDraft,
        setTankDraft,
        tankCapacity,
        setTankCapacity,
        tankDialogOpen,
        setTankDialogOpen,
        demand,
        setDemand,
        demandDraft,
        setDemandDraft,
        demandDialogOpen,
        setDemandDialogOpen,
        draggingTank,
        setDraggingTank,
        zoomLevel,
        setZoomLevel,
        advancedMode,
        setAdvancedMode,
        localModeId,
        handleSolve,
        setInputs,
        pumpScheduleMatrix,
        finalMetrics,
        peakHoursText,
        offPeakHoursText,
      } = ctx;

      const svgRef = React.useRef<SVGSVGElement | null>(null);
      const isTankDraggingRef = React.useRef(false);
      const pumpModes = useMemo(() => ([
      {
        id: 'cost_minimization',
        label: 'Operational Cost Minimization',
        description: 'Minimize tariff cost and startup penalties over the 24-hour horizon.',
      },
      {
        id: 'emergency_resilience',
        label: 'Emergency Resilience',
        description: 'Maximize delivered water while staying within the emergency budget and reserve floor.',
      },
    ] as const), []);
      const peakWindows = useMemo(() => parseHourRanges(peakHoursText), [parseHourRanges, peakHoursText]);
      const offPeakWindows = useMemo(() => parseHourRanges(offPeakHoursText), [parseHourRanges, offPeakHoursText]);

      const pumpScheduleAnimationHours = useMemo(() => Math.max(24, ...pumpScheduleMatrix.map((row) => row.length)), [pumpScheduleMatrix]);
      const storageTrajectory = useMemo(() => Array.isArray(finalMetrics.simulated_storage_trajectory)
      ? finalMetrics.simulated_storage_trajectory.map((value: any) => Number(value) || 0)
      : [], [finalMetrics.simulated_storage_trajectory]);

    const stopPumpAnimation = React.useCallback(() => {
      if (pumpAnimationTimerRef.current !== null) {
        window.clearInterval(pumpAnimationTimerRef.current);
        pumpAnimationTimerRef.current = null;
      }
    }, []);

    const startPumpAnimation = React.useCallback((speed: number) => {
      stopPumpAnimation();
      if (pumpScheduleMatrix.length === 0) {
        setPumpAnimationHour(0);
        return;
      }
      const intervalMs = Math.max(150, 1000 / Math.max(0.25, speed));
      pumpAnimationTimerRef.current = window.setInterval(() => {
        setPumpAnimationHour((current) => (current + 1) % (pumpScheduleAnimationHours + 1));
      }, intervalMs);
    }, [pumpScheduleAnimationHours, pumpScheduleMatrix.length, stopPumpAnimation]);

    React.useEffect(() => {
      if (!pumpAnimationsEnabled || !pumpAnimationPlaying) {
        stopPumpAnimation();
        return;
      }
      startPumpAnimation(pumpAnimationSpeed);
      return () => stopPumpAnimation();
    }, [pumpAnimationPlaying, pumpAnimationSpeed, pumpAnimationsEnabled, startPumpAnimation, stopPumpAnimation]);

    React.useEffect(() => () => stopPumpAnimation(), [stopPumpAnimation]);

    React.useEffect(() => {
      if (selectedModeId === 'cost_minimization' || selectedModeId === 'emergency_resilience') {
        setLocalModeId(selectedModeId);
      }
    }, [selectedModeId]);

    const isPeakHour = (hour: number) => peakWindows.some(([start, end]) => hour >= start && hour < end);
    const isOffPeakHour = (hour: number) => offPeakWindows.some(([start, end]) => hour >= start && hour < end);
    const totalDemand = demand.values.reduce((sum, value) => sum + value, 0);
    const pumpTotalFlow = pumps.reduce((sum, pump) => sum + pump.flowGpm, 0);
    const reserveMargin = tank.initialGallons - tank.minGallons;
    const maxDemand = Math.max(...demand.values, 1);

    const randomBetween = (min: number, max: number, precision = 0) => Number((min + Math.random() * (max - min)).toFixed(precision));
    const randomPumpStats = () => ({ flowGpm: Math.round(randomBetween(220, 720)), powerKw: randomBetween(8, 36, 1), startupCost: randomBetween(2, 18, 2) });

    const updatePump = (pumpId: string, patch: Partial<PumpNode>) => {
      setPumps((current) => current.map((pump) => (pump.id === pumpId ? { ...pump, ...patch } : pump)));
    };

    const updatePumpDraft = (patch: Partial<PumpNode>) => {
      setPumpDraft((current) => {
        if (!current) {
          return current;
        }
        return { ...current, ...patch };
      });
    };

    const addPump = () => setPumps((current) => [...current, { id: `pump-${Date.now()}`, name: `Pump ${current.length + 1}`, ...randomPumpStats() }]);
    const deletePump = (pumpId: string) => {
      setPumps((current) => current.filter((pump) => pump.id !== pumpId));
      if (selectedPumpId === pumpId) {
        setSelectedPumpId(null);
        setPumpDraft(null);
      }
    };

    const randomDemandProfile = () => Array.from({ length: 24 }, (_, hour) => {
      if (isPeakHour(hour)) return Math.round(randomBetween(14500, 20500));
      if (isOffPeakHour(hour)) return Math.round(randomBetween(7000, 12000));
      return Math.round(randomBetween(7000, 12000));
    });

    const resetExample = () => {
      const nextCapacity = Math.round(randomBetween(22000, 36000));
      const nextInitial = Math.round(nextCapacity * randomBetween(0.35, 0.72, 2));
      const nextMin = Math.round(nextCapacity * randomBetween(0.12, 0.28, 2));
      setTankCapacity(nextCapacity);
      setPumps([
        { id: `pump-a-${Date.now()}`, name: 'Pump 1', ...randomPumpStats() },
        { id: `pump-b-${Date.now()}`, name: 'Pump 2', ...randomPumpStats() },
        { id: `pump-c-${Date.now()}`, name: 'Pump 3', ...randomPumpStats() },
      ]);
      setTank({ initialGallons: nextInitial, minGallons: Math.min(nextMin, nextInitial) });
      setDemand({
        values: randomDemandProfile(),
        peakTariff: randomBetween(0.24, 0.39, 2),
        offPeakTariff: randomBetween(0.08, 0.18, 2),
        budgetLimitDollars: Math.round(randomBetween(180, 420)),
      });
    };

    const updateTankFromPointer = (clientY: number, kind: 'initial' | 'minimum') => {
      const rect = svgRef.current?.getBoundingClientRect();
      if (!rect || tankCapacity <= 0) return;
      const svgY = ((clientY - rect.top) / rect.height) * svgHeight;
      const tankRatio = 1 - Math.max(0, Math.min(1, (svgY - towerBodyTop) / towerBodyHeight));
      const gallons = Math.round(tankRatio * tankCapacity);
      setTank((current) => {
        if (kind === 'initial') {
          const initialGallons = Math.max(current.minGallons, Math.min(gallons, tankCapacity));
          return { ...current, initialGallons };
        }
        const minGallons = Math.min(gallons, current.initialGallons);
        return { ...current, minGallons };
      });
    };

    const animatedTankGallons = (pumpAnimationsEnabled && storageTrajectory.length > 0 && draggingTank !== 'initial') ? storageTrajectory[Math.min(pumpAnimationHour, storageTrajectory.length - 1)] : tank.initialGallons;
    const tankFillRatio = tankCapacity > 0 ? Math.min(1, animatedTankGallons / tankCapacity) : 0;
    const tankMinRatio = tankCapacity > 0 ? Math.min(1, tank.minGallons / tankCapacity) : 0;
    const tankTopY = 78;
    const tankHeight = 248;
    const tankWidth = 164;
    const tankX = 420;
    const tankCenterX = tankX + tankWidth / 2;
    const tankCenterY = tankTopY + tankHeight / 2;
    const towerBodyTop = tankTopY + 12;
    const towerBodyHeight = 172;
    const towerBodyBot = towerBodyTop + towerBodyHeight;
    const towerBodyLeft = tankX + 18;
    const towerBodyRight = tankX + 146;
    const towerBodyWidth = 128;
    const towerFillHeight = Math.max(0, towerBodyHeight * tankFillRatio - 4);
    const towerFillY = towerBodyBot - towerFillHeight;
    const towerMinLineY = towerBodyTop + towerBodyHeight * (1 - tankMinRatio);
    const svgHeight = Math.max(560, 68 + Math.max(0, pumps.length - 1) * 82 + 110);
    const selectedPumpMode = pumpModes.find((mode) => mode.id === localModeId) ?? pumpModes[0];
    const currentAnimationHour = Math.max(0, Math.min(pumpAnimationHour, 23));
    const currentClockLabel = `${String(currentAnimationHour).padStart(2, '0')}:00`;
    const currentDrawGallons = demand.values[currentAnimationHour] ?? demand.values[0] ?? 0;
    const tankFillHeight = Math.max(0, tankHeight * tankFillRatio - 6);
    const tankFillY = tankTopY + tankHeight - tankFillHeight;
    const knapsackPeakWindows = parseHourRanges(peakHoursText);
    const knapsackTariffsArray = Array.from({ length: 24 }, (_, h) => (knapsackPeakWindows.some(([s, e]) => h >= s && h < e) ? Number(demand.peakTariff || 0.38) : Number(demand.offPeakTariff || 0.12)));
    const knapsackAvgTariff = knapsackTariffsArray.reduce((a, b) => a + b, 0) / knapsackTariffsArray.length;
    const knapsackBudget = Number(demand.budgetLimitDollars ?? 0);
    const knapsackData = pumps.map((pump) => {
      const dailyGallons = Math.round(pump.flowGpm * 60.0 * 24.0);
      const dailyCost = (Number(pump.powerKw) * 24.0 * knapsackAvgTariff) + Number(pump.startupCost || 0);
      return { name: pump.name, dailyGallons, dailyCost };
    });
    const knapsackResultCost = Number(finalMetrics?.energy_cost_total ?? 0);
    const knapsackResultSchedule = Array.isArray(finalMetrics?.pump_schedule_matrix) ? `${finalMetrics.pump_schedule_matrix.length} pump rows × ${finalMetrics.pump_schedule_matrix[0]?.length ?? 0} hours` : '—';
    const backendState = (finalStep?.state ?? {}) as any;
    const backendPumps: any[] = backendState?.pumps ?? [];
    const emergencyData = backendPumps.map((pump: any) => {
      const flow = pump?.flow_gpm ?? pump?.flowGpm ?? 0;
      return { name: String(pump?.name ?? 'Pump'), dailyGallons: Math.round(Number(flow) * 60.0 * 24.0) };
    });
    const emergencyTarget = backendState?.targetVolumeGal ?? (finalMetrics?.targetVolumeGal ?? finalMetrics?.target_volume_gal ?? null);
    const emergencyDerivedTarget = Array.isArray(demand.values) ? Math.round(demand.values.reduce((sum: number, value: number) => sum + Number(value || 0), 0)) : null;
    const emergencyMatched = finalMetrics?.matched_volume_gal ?? finalMetrics?.matchedVolumeGal ?? null;
    const emergencySelectedSubset = finalMetrics?.selected_pump_subset ?? backendState?.selectedPumpSubset ?? null;
    const emergencySelectedMask = backendState?.selectedMask ?? null;

    React.useEffect(() => {
      const nextInputs: Record<string, string | number | boolean> = {
        pump_lines: pumps.map((pump) => `${pump.name}, ${pump.flowGpm}, ${pump.powerKw}, ${pump.startupCost}`).join('\n'),
        demand_curve_profile: demand.values.join('\n'),
        peak_tariff: demand.peakTariff,
        off_peak_tariff: demand.offPeakTariff,
        tank_capacity: tankCapacity,
        tank_min_gal: tank.minGallons,
        initial_tank_pct: tankCapacity > 0 ? Number(((tank.initialGallons / tankCapacity) * 100).toFixed(2)) : 0,
        budget_limit_dollars: demand.budgetLimitDollars,
        critical_tank_deficit: tankCapacity > 0 ? Number((100 - Math.min(100, (tank.minGallons / tankCapacity) * 100)).toFixed(2)) : 0,
        peak_hours: peakHoursText,
      };

      setInputs((current) => {
        const currentKeys = Object.keys(nextInputs);
        const unchanged = currentKeys.every((key) => current[key] === nextInputs[key]);
        return unchanged ? current : { ...current, ...nextInputs };
      });
    }, [demand.budgetLimitDollars, demand.offPeakTariff, demand.peakTariff, demand.values, peakHoursText, pumps, setInputs, tank.initialGallons, tank.minGallons, tankCapacity]);

    // mouse wheel zoom removed to prevent accidental zooming while scrolling

    return (
      <Paper elevation={0} sx={{ p: 3, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 2, mb: 2, flexWrap: 'wrap' }}>
          <Box>
            <Typography variant="h5" sx={{ fontWeight: 'bold', color: 'primary.main' }}>Pump Topology</Typography>
            <Typography variant="body2" color="text.secondary">Pumps on the left feed a tank in the middle. Demand on the right draws from storage.</Typography>
          </Box>
          <Box sx={{ display: 'flex', gap: 2, alignItems: 'center' }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <Switch
                checked={pumpAnimationsEnabled}
                onChange={(event) => {
                  const nextEnabled = event.target.checked;
                  setPumpAnimationsEnabled(nextEnabled);
                  if (!nextEnabled) {
                    setPumpAnimationPlaying(false);
                    stopPumpAnimation();
                  }
                }}
              />
              <Typography variant="body2">{pumpAnimationsEnabled ? 'Animations on' : 'Animations off'}</Typography>
            </Box>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <Switch checked={advancedMode} onChange={(event) => setAdvancedMode(event.target.checked)} />
              <Typography variant="body2">{advancedMode ? 'Advanced on' : 'Advanced off'}</Typography>
            </Box>
          </Box>
        </Box>

        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr' }, gap: 2 }}>
          <Box
            onMouseMove={(event) => {
              if (draggingTank) {
                isTankDraggingRef.current = true;
                updateTankFromPointer(event.clientY, draggingTank);
              }
            }}
            onMouseUp={() => {
              setDraggingTank(null);
              setTimeout(() => { isTankDraggingRef.current = false; }, 50);
            }}
            onMouseLeave={() => {
              setDraggingTank(null);
              setTimeout(() => { isTankDraggingRef.current = false; }, 50);
            }}
            sx={{ borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'grey.900', overflowY: 'auto', overflowX: 'auto', maxHeight: '72vh' }}
          >
            <svg ref={svgRef} viewBox={`0 0 1040 ${svgHeight}`} width={`${Math.round(1040 * zoomLevel)}`} height={`${Math.round(svgHeight * zoomLevel)}`} preserveAspectRatio="none" style={{ display: 'block' }}>
              <defs>
                <linearGradient id="pumpBodyMini" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stopColor="#1f2937" /><stop offset="100%" stopColor="#0f172a" /></linearGradient>
                <linearGradient id="tankFillMini" x1="0%" y1="0%" x2="0%" y2="100%"><stop offset="0%" stopColor="#4fc3f7" /><stop offset="100%" stopColor="#1565c0" /></linearGradient>
                <clipPath id="demandClipMini"><rect x="0" y="0" width="190" height="176" rx="22" /></clipPath>
              </defs>

              <g transform="translate(438, 18)">
                <rect x="0" y="0" width="164" height="34" rx="12" fill="#0b1220" stroke="#42a5f5" strokeWidth="2" opacity="0.95" />
                <text x="82" y="22" fill="#e5e7eb" textAnchor="middle" fontSize="15" fontWeight="700" letterSpacing="1.5">{currentClockLabel}</text>
              </g>

              {pumps.map((pump, index) => {
                const pumpY = 68 + index * 82;
                const centerY = pumpY + 27;
                const pumpActive = pumpAnimationsEnabled && pumpScheduleMatrix[index]?.[Math.min(pumpAnimationHour, pumpScheduleAnimationHours - 1)] === 1;
                return (
                  <g key={pump.id}>
                    <path d={`M 202 ${centerY} C 270 ${centerY}, 300 ${centerY}, 386 ${tankCenterY}`} stroke={pumpActive ? '#7dd3fc' : '#63b3ff'} strokeWidth={pumpActive ? '7' : '5'} fill="none" opacity={pumpActive ? 1 : 0.6} />
                    <g transform={`translate(28, ${pumpY})`} style={{ cursor: 'pointer' }} onClick={() => { setSelectedPumpId(pump.id); setPumpDraft({ ...pump }); }}>
                      {/* Panel background */}
                      <rect x="0" y="0" width="170" height="62" rx="10" fill={pumpActive ? '#1e293b' : '#0b1220'} stroke={pumpActive ? '#ffd54f' : '#4fc3f7'} strokeWidth={pumpActive ? '3' : '2'} />
                      {/* Motor housing */}
                      <rect x="9" y="5" width="22" height="10" rx="3" fill="#0d2137" stroke={pumpActive ? '#ffd54f' : '#4fc3f7'} strokeWidth="1.5" />
                      {/* Shaft */}
                      <line x1="20" y1="15" x2="20" y2="21" stroke={pumpActive ? '#ffd54f' : '#4fc3f7'} strokeWidth="2" />
                      {/* Pump casing */}
                      <circle cx="20" cy="37" r="16" fill="#07111d" stroke={pumpActive ? '#ffd54f' : '#4fc3f7'} strokeWidth="2" />
                      {/* Impeller blades */}
                      <line x1="20" y1="25" x2="20" y2="31" stroke={pumpActive ? '#ffd54f' : '#475569'} strokeWidth="2" />
                      <line x1="20" y1="43" x2="20" y2="49" stroke={pumpActive ? '#ffd54f' : '#475569'} strokeWidth="2" />
                      <line x1="8"  y1="37" x2="14" y2="37" stroke={pumpActive ? '#ffd54f' : '#475569'} strokeWidth="2" />
                      <line x1="26" y1="37" x2="32" y2="37" stroke={pumpActive ? '#ffd54f' : '#475569'} strokeWidth="2" />
                      {/* Center hub */}
                      <circle cx="20" cy="37" r="4" fill={pumpActive ? '#ffd54f' : '#4fc3f7'} />
                      {/* Outlet pipe stub (connects to the curve pipe at x=202) */}
                      <line x1="36" y1="37" x2="62" y2="37" stroke={pumpActive ? '#7dd3fc' : '#4fc3f7'} strokeWidth="4" strokeLinecap="round" />
                      {/* Divider */}
                      <line x1="65" y1="8" x2="65" y2="54" stroke="#1e3a5f" strokeWidth="1" opacity="0.6" />
                      {/* Data labels */}
                      <text x="73" y="17" fill="#fff" fontSize="11" fontWeight="700">{pump.name}</text>
                      <text x="73" y="30" fill="#9ca3af" fontSize="9">{pump.flowGpm} GPM · {pump.powerKw.toFixed(1)} kW</text>
                      <text x="73" y="43" fill="#9ca3af" fontSize="9">${pump.startupCost.toFixed(2)} startup</text>
                      {pumpActive && <text x="155" y="14" fill="#ffd54f" fontSize="12" textAnchor="middle">⚡</text>}
                      {/* Delete (×) button */}
                      <g onClick={(e) => { e.stopPropagation(); deletePump(pump.id); }} style={{ cursor: 'pointer' }}>
                        <circle cx="156" cy="49" r="8" fill="#1a0a0a" stroke="#ff8a80" strokeWidth="1.5" opacity="0.85" />
                        <line x1="152" y1="45" x2="160" y2="53" stroke="#ff8a80" strokeWidth="1.5" />
                        <line x1="160" y1="45" x2="152" y2="53" stroke="#ff8a80" strokeWidth="1.5" />
                      </g>
                    </g>
                  </g>
                );
              })}

              <path d={`M ${tankX - 10} ${tankCenterY} H ${tankX - 48} V ${tankCenterY + 42}`} stroke="#63b3ff" strokeWidth="6" fill="none" opacity="0.75" />
              <path d={`M ${tankX + tankWidth + 8} ${tankCenterY} H ${902}`} stroke={pumpAnimationsEnabled ? '#7dd3fc' : '#63b3ff'} strokeWidth={pumpAnimationsEnabled ? '7' : '6'} fill="none" opacity={pumpAnimationsEnabled ? 1 : 0.75} strokeDasharray={pumpAnimationsEnabled ? '12 6' : undefined} />
              <text x="706" y={tankCenterY - 16} fill="#e5e7eb" textAnchor="middle" fontSize="12" fontWeight="700">Draw: {currentDrawGallons.toFixed(0)} gal</text>

              <g onClick={() => {
                if (isTankDraggingRef.current) return;
                setTankDraft({ capacity: tankCapacity, initialGallons: tank.initialGallons, minGallons: tank.minGallons });
                setTankDialogOpen(true);
              }} style={{ cursor: 'pointer' }}>
                {/* Clip path covers only the cylindrical body */}
                <clipPath id="tankClipMini"><rect x={towerBodyLeft} y={towerBodyTop} width={towerBodyWidth} height={towerBodyHeight} rx="18" /></clipPath>
                {/* Body background (behind fill) */}
                <rect x={towerBodyLeft} y={towerBodyTop} width={towerBodyWidth} height={towerBodyHeight} rx="18" fill="#07111d" />
                {/* Water fill */}
                {towerFillHeight > 0 && <rect x={towerBodyLeft + 2} y={towerFillY} width={towerBodyWidth - 4} height={towerFillHeight + 20} rx="14" fill="url(#tankFillMini)" clipPath="url(#tankClipMini)" opacity="0.95" />}
                {/* Minimum level line */}
                <line x1={towerBodyLeft + 10} y1={towerMinLineY} x2={towerBodyRight - 10} y2={towerMinLineY} stroke="#ffab91" strokeDasharray="7 6" strokeWidth="3" opacity={advancedMode ? 1 : 0.25} style={{ pointerEvents: 'none' }} />
                {/* Body border */}
                <rect x={towerBodyLeft} y={towerBodyTop} width={towerBodyWidth} height={towerBodyHeight} rx="18" fill="none" stroke="#4fc3f7" strokeWidth="3" />
                {/* Dome cap */}
                <ellipse cx={tankCenterX} cy={towerBodyTop} rx={towerBodyWidth / 2} ry="14" fill="#0d2137" stroke="#4fc3f7" strokeWidth="2" />
                <ellipse cx={tankCenterX} cy={towerBodyTop} rx={towerBodyWidth / 2 - 8} ry="9" fill="none" stroke="#4fc3f7" strokeWidth="1" opacity="0.3" />
                {/* Collar ring at bottom of body */}
                <rect x={towerBodyLeft - 7} y={towerBodyBot - 5} width={towerBodyWidth + 14} height="13" rx="4" fill="#0d2137" stroke="#4fc3f7" strokeWidth="2" />
                {/* 4 support legs */}
                {([towerBodyLeft + 6, towerBodyLeft + 32, towerBodyRight - 42, towerBodyRight - 16] as number[]).map((lx, i) => (
                  <rect key={i} x={lx} y={towerBodyBot + 8} width="10" height={tankTopY + tankHeight - towerBodyBot - 10} rx="3" fill="#0d2137" stroke="#4fc3f7" strokeWidth="1.5" />
                ))}
                {/* Cross bracing */}
                <line x1={towerBodyLeft + 6} y1={towerBodyBot + 10} x2={towerBodyRight - 6} y2={tankTopY + tankHeight - 6} stroke="#4fc3f7" strokeWidth="1.5" opacity="0.35" />
                <line x1={towerBodyRight - 6} y1={towerBodyBot + 10} x2={towerBodyLeft + 6} y2={tankTopY + tankHeight - 6} stroke="#4fc3f7" strokeWidth="1.5" opacity="0.35" />
                {/* Labels */}
                <text x={tankCenterX} y={towerBodyTop + 28} fill="#fff" textAnchor="middle" fontSize="14" fontWeight="700" style={{ pointerEvents: 'none' }}>Water Tower</text>
                <text x={tankCenterX} y={towerBodyTop + 46} fill="#cbd5e1" textAnchor="middle" fontSize="11" style={{ pointerEvents: 'none' }}>{animatedTankGallons.toFixed(0)} / {tankCapacity.toFixed(0)} gal</text>
                <text x={tankCenterX} y={towerBodyTop + 62} fill="#94a3b8" textAnchor="middle" fontSize="10" style={{ pointerEvents: 'none' }}>Min: {tank.minGallons.toFixed(0)} gal</text>
                {/* Drag handle – current water level */}
                <circle cx={towerBodyLeft + 16} cy={towerFillY} r="12" fill="#4fc3f7" stroke="#fff" strokeWidth="2" style={{ cursor: 'ns-resize' }} onMouseDown={(event) => { event.preventDefault(); event.stopPropagation(); setDraggingTank('initial'); setPumpAnimationsEnabled(false); }} onClick={(e) => e.stopPropagation()} />
                {/* Drag handle – minimum level */}
                {advancedMode && <circle cx={towerBodyRight - 16} cy={towerMinLineY} r="12" fill="#ffab91" stroke="#fff" strokeWidth="2" style={{ cursor: 'ns-resize' }} onMouseDown={(event) => { event.preventDefault(); event.stopPropagation(); setDraggingTank('minimum'); setPumpAnimationsEnabled(false); }} onClick={(e) => e.stopPropagation()} />}
              </g>

              <g transform="translate(780, 96)" style={{ cursor: 'pointer' }} onClick={() => { setDemandDraft({ values: [...demand.values], peakTariff: demand.peakTariff, offPeakTariff: demand.offPeakTariff, budgetLimitDollars: demand.budgetLimitDollars, peakHoursText, offPeakHoursText }); setDemandDialogOpen(true); }}>
                {/* Panel background */}
                <rect x="0" y="0" width="190" height="176" rx="22" fill="#111827" stroke="#42a5f5" strokeWidth="2" />
                {/* Title */}
                <text x="95" y="22" fill="#fff" textAnchor="middle" fontSize="14" fontWeight="700">Town Demand</text>
                {/* Mini demand bar chart (hours 0–11) */}
                <g transform="translate(10, 30)">
                  {demand.values.slice(0, 12).map((value, index) => {
                    const barH = Math.max(6, Math.min(22, (value / maxDemand) * 22));
                    const bx = index * 14;
                    const fill = isPeakHour(index) ? '#ff9800' : isOffPeakHour(index) ? '#42a5f5' : '#64748b';
                    return <rect key={index} x={bx} y={24 - barH} width="10" height={barH} rx="2" fill={fill} opacity="0.9" />;
                  })}
                </g>
                {/* City skyline silhouette */}
                <path
                  d="M 10,168 L 10,140 L 28,140 L 28,126 L 44,126 L 44,118 L 58,118 L 58,104 L 68,104 L 68,94 L 78,94 L 78,84 L 83,76 L 88,68 L 93,76 L 98,84 L 98,94 L 108,94 L 108,106 L 122,106 L 122,116 L 138,116 L 138,110 L 152,110 L 152,122 L 168,122 L 168,134 L 180,134 L 180,168 Z"
                  fill="#0d1f35"
                  stroke="#42a5f5"
                  strokeWidth="1.5"
                  opacity="0.95"
                />
                {/* Lit windows */}
                <rect x="14"  y="144" width="5" height="6" rx="1" fill="#ffd54f" opacity="0.9" />
                <rect x="21"  y="144" width="5" height="6" rx="1" fill="#64748b" opacity="0.5" />
                <rect x="14"  y="156" width="5" height="6" rx="1" fill="#ffd54f" opacity="0.9" />
                <rect x="21"  y="156" width="5" height="6" rx="1" fill="#ffd54f" opacity="0.9" />
                <rect x="33"  y="130" width="4" height="5" rx="1" fill="#ffd54f" opacity="0.9" />
                <rect x="33"  y="140" width="4" height="5" rx="1" fill="#64748b" opacity="0.5" />
                <rect x="47"  y="122" width="4" height="5" rx="1" fill="#ffd54f" opacity="0.9" />
                <rect x="47"  y="133" width="4" height="5" rx="1" fill="#ffd54f" opacity="0.9" />
                <rect x="62"  y="108" width="4" height="5" rx="1" fill="#64748b" opacity="0.5" />
                <rect x="62"  y="120" width="4" height="5" rx="1" fill="#ffd54f" opacity="0.9" />
                <rect x="71"  y="97"  width="4" height="5" rx="1" fill="#ffd54f" opacity="0.9" />
                <rect x="81"  y="88"  width="4" height="5" rx="1" fill="#ffd54f" opacity="0.9" />
                <rect x="81"  y="100" width="4" height="5" rx="1" fill="#64748b" opacity="0.5" />
                <rect x="92"  y="97"  width="4" height="5" rx="1" fill="#ffd54f" opacity="0.9" />
                <rect x="92"  y="108" width="4" height="5" rx="1" fill="#ffd54f" opacity="0.9" />
                <rect x="81"  y="112" width="4" height="5" rx="1" fill="#ffd54f" opacity="0.9" />
                <rect x="113" y="110" width="4" height="5" rx="1" fill="#64748b" opacity="0.5" />
                <rect x="113" y="120" width="4" height="5" rx="1" fill="#ffd54f" opacity="0.9" />
                <rect x="127" y="120" width="4" height="5" rx="1" fill="#ffd54f" opacity="0.9" />
                <rect x="142" y="114" width="4" height="5" rx="1" fill="#64748b" opacity="0.5" />
                <rect x="156" y="126" width="4" height="5" rx="1" fill="#ffd54f" opacity="0.9" />
                <rect x="172" y="138" width="4" height="5" rx="1" fill="#ffd54f" opacity="0.9" />
                {/* Ground line */}
                <line x1="8" y1="169" x2="182" y2="169" stroke="#42a5f5" strokeWidth="1.5" opacity="0.5" />
                {/* Click hint */}
                <text x="95" y="176" fill="#9ca3af" textAnchor="middle" fontSize="10">Click to edit demand</text>
              </g>
            </svg>

            {pumpAnimationsEnabled && (
              <Box sx={{ px: 2, py: 1.5, borderTop: '1px solid', borderColor: 'divider', bgcolor: 'grey.900' }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, flexWrap: 'wrap' }}>
                  <Button
                    size="small"
                    variant="contained"
                    onClick={() => {
                      const nextPlaying = !pumpAnimationPlaying;
                      setPumpAnimationsEnabled(true);
                      setPumpAnimationPlaying(nextPlaying);
                      if (!nextPlaying) {
                        stopPumpAnimation();
                      } else {
                        setPumpAnimationHour(0);
                      }
                    }}
                  >
                    {pumpAnimationPlaying ? <PauseIcon /> : <PlayArrowIcon />}
                  </Button>
                  <Button size="small" variant="outlined" onClick={() => { setPumpAnimationHour(0); }}>
                    <RestartAltIcon />
                  </Button>
                  <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 600 }}>Step</Typography>
                  <Slider
                    value={pumpAnimationHour}
                    min={0}
                    max={Math.max(0, pumpScheduleAnimationHours)}
                    step={1}
                    onChange={(_, value) => setPumpAnimationHour(Array.isArray(value) ? value[0] : value)}
                    valueLabelDisplay="auto"
                    sx={{ width: 220 }}
                  />
                  <Typography variant="body2" color="text.secondary">Hour {currentAnimationHour + 1} / {pumpScheduleAnimationHours}</Typography>
                  <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 600 }}>Speed</Typography>
                  <Slider
                    value={pumpAnimationSpeed}
                    min={0.25}
                    max={4}
                    step={0.25}
                    onChange={(_, value) => {
                      const nextSpeed = Array.isArray(value) ? value[0] : value;
                      setPumpAnimationSpeed(nextSpeed);
                    }}
                    valueLabelDisplay="auto"
                    sx={{ width: 180 }}
                  />
                </Box>
              </Box>
            )}
          </Box>

          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
            <Paper elevation={0} sx={{ p: 2, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'action.hover' }}>
              <Typography variant="subtitle2" sx={{ fontWeight: 'bold', color: 'primary.main', mb: 1 }}>Modes</Typography>
              <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                {pumpModes.map((mode) => (
                  <Button
                    key={mode.id}
                    variant={localModeId === mode.id ? 'contained' : 'outlined'}
                    onClick={() => { setLocalModeId(mode.id); setSelectedModeId(mode.id); }}
                    sx={{ fontWeight: 'bold' }}
                  >
                    {mode.label}
                  </Button>
                ))}
              </Box>
              {selectedPumpMode?.description && (
                <Typography variant="body2" color="text.secondary" sx={{ mt: 1.25 }}>{selectedPumpMode.description}</Typography>
              )}
            </Paper>

            <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', alignItems: 'center' }}>
            <Button variant="outlined" onClick={resetExample}>Randomize example</Button>
            <Button variant="outlined" onClick={addPump}>Add pump</Button>
            <Button variant="contained" onClick={() => { setPumpAnimationHour(0); void handleSolve(localModeId); }} disabled={isLoading} sx={{ fontWeight: 'bold' }}>
              {isLoading ? <><CircularProgress size={18} sx={{ mr: 1, color: 'inherit' }} />Solving...</> : 'Solve'}
            </Button>
            </Box>
          </Box>
        </Box>

        <Dialog open={Boolean(selectedPumpId && pumpDraft)} onClose={() => setSelectedPumpId(null)} fullWidth maxWidth="sm">
          <DialogTitle>{advancedMode ? 'Edit Pump' : 'Pump Details'}</DialogTitle>
          <DialogContent dividers>
            {pumpDraft && (
              <Box sx={{ display: 'grid', gap: 2, mt: 0.5 }}>
                <TextField label="Pump name" value={pumpDraft.name} onChange={(event) => updatePumpDraft({ name: event.target.value })} fullWidth />
                <TextField label="Flow (GPM)" type="number" value={pumpDraft.flowGpm} onChange={(event) => updatePumpDraft({ flowGpm: Number(event.target.value) || 0 })} fullWidth disabled={!advancedMode} />
                <TextField label="Power (kW)" type="number" value={pumpDraft.powerKw} onChange={(event) => updatePumpDraft({ powerKw: Number(event.target.value) || 0 })} fullWidth disabled={!advancedMode} />
                <TextField label="Startup cost ($)" type="number" value={pumpDraft.startupCost} onChange={(event) => updatePumpDraft({ startupCost: Number(event.target.value) || 0 })} fullWidth disabled={!advancedMode} />
                {!advancedMode && <Button variant="outlined" onClick={() => { const next = randomPumpStats(); setPumpDraft({ ...pumpDraft, ...next }); }}>Randomize pump stats</Button>}
              </Box>
            )}
          </DialogContent>
          <DialogActions>
            {selectedPumpId && <Button color="error" onClick={() => deletePump(selectedPumpId)}>Delete</Button>}
            <Button onClick={() => setSelectedPumpId(null)}>Close</Button>
            <Button variant="contained" onClick={() => { if (pumpDraft) updatePump(pumpDraft.id, pumpDraft); setSelectedPumpId(null); }}>Save</Button>
          </DialogActions>
        </Dialog>

        <Dialog open={tankDialogOpen} onClose={(_, reason) => { if (reason === 'backdropClick' || reason === 'escapeKeyDown') return; setTankDialogOpen(false); }} fullWidth maxWidth="sm">
          <DialogTitle>Edit Tank</DialogTitle>
          <DialogContent dividers>
            <Box sx={{ display: 'grid', gap: 2, mt: 0.5 }}>
              <TextField label="Maximum tank capacity (gal)" type="number" value={tankDraft?.capacity ?? tankCapacity} onChange={(event) => {
                const nextCapacity = Math.max(1000, Number(event.target.value) || 0);
                setTankDraft((current) => {
                  const base = current ?? { capacity: tankCapacity, initialGallons: tank.initialGallons, minGallons: tank.minGallons };
                  const initialGallons = Math.max(0, Math.min(base.initialGallons, nextCapacity));
                  const minGallons = Math.max(0, Math.min(base.minGallons, initialGallons));
                  return { capacity: nextCapacity, initialGallons, minGallons };
                });
              }} fullWidth />
              <TextField label="Minimum safe amount (gal)" type="number" value={tankDraft?.minGallons ?? tank.minGallons} onChange={(event) => setTankDraft((current) => {
                const base = current ?? { capacity: tankCapacity, initialGallons: tank.initialGallons, minGallons: tank.minGallons };
                return { ...base, minGallons: Math.max(0, Math.min(Number(event.target.value) || 0, base.initialGallons)) };
              })} fullWidth />
              <TextField label="Current volume (gal)" type="number" value={tankDraft?.initialGallons ?? tank.initialGallons} onChange={(event) => setTankDraft((current) => {
                const base = current ?? { capacity: tankCapacity, initialGallons: tank.initialGallons, minGallons: tank.minGallons };
                return { ...base, initialGallons: Math.max(base.minGallons, Math.min(Number(event.target.value) || 0, base.capacity)) };
              })} fullWidth />
            </Box>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setTankDialogOpen(false)}>Close</Button>
            <Button variant="contained" onClick={() => {
              if (tankDraft) {
                const nextCapacity = Math.max(1000, tankDraft.capacity);
                const nextInitial = Math.max(0, Math.min(tankDraft.initialGallons, nextCapacity));
                const nextMin = Math.max(0, Math.min(tankDraft.minGallons, nextInitial));
                setTankCapacity(nextCapacity);
                setTank({ initialGallons: nextInitial, minGallons: nextMin });
                        setPumpAnimationsEnabled(false);
              }
              setTankDialogOpen(false);
            }}>Save</Button>
          </DialogActions>
        </Dialog>

        <Dialog open={demandDialogOpen} onClose={(_, reason) => { if (reason === 'backdropClick' || reason === 'escapeKeyDown') return; setDemandDialogOpen(false); }} fullWidth maxWidth="md">
          <DialogTitle>{advancedMode ? 'Edit Demand Profile' : 'Demand Profile'}</DialogTitle>
          <DialogContent dividers>
            <Box sx={{ display: 'grid', gap: 2 }}>
              {!advancedMode && <Button variant="outlined" onClick={() => setDemandDraft({ values: Array.from({ length: 24 }, (_, hour) => (hour >= 7 && hour <= 10 ? 16500 : hour >= 17 && hour <= 21 ? 18500 : 9000)), peakTariff: 0.29, offPeakTariff: 0.14, budgetLimitDollars: 250, peakHoursText, offPeakHoursText })}>Randomize demand and rates</Button>}
              <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 2 }}>
                <TextField label="On-Peak Hours" value={demandDraft?.peakHoursText ?? peakHoursText} onChange={(event) => setDemandDraft((current) => ({ ...(current ?? { values: [...demand.values], peakTariff: demand.peakTariff, offPeakTariff: demand.offPeakTariff, budgetLimitDollars: demand.budgetLimitDollars, peakHoursText, offPeakHoursText }), peakHoursText: event.target.value }))} helperText="Use hour ranges like 7-10,17-21" fullWidth />
                <TextField label="Off-Peak Hours" value={demandDraft?.offPeakHoursText ?? offPeakHoursText} onChange={(event) => setDemandDraft((current) => ({ ...(current ?? { values: [...demand.values], peakTariff: demand.peakTariff, offPeakTariff: demand.offPeakTariff, budgetLimitDollars: demand.budgetLimitDollars, peakHoursText, offPeakHoursText }), offPeakHoursText: event.target.value }))} helperText="Use hour ranges like 0-6,11-16,22-23" fullWidth />
              </Box>
              <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 1.5 }}>
                {(demandDraft?.values ?? demand.values).map((value, hour) => <TextField key={hour} label={`Hour ${hour + 1}`} type="number" size="small" value={value} onChange={(event) => { const next = [...(demandDraft?.values ?? demand.values)]; next[hour] = Number(event.target.value) || 0; setDemandDraft((current) => ({ ...(current ?? { values: [...demand.values], peakTariff: demand.peakTariff, offPeakTariff: demand.offPeakTariff, budgetLimitDollars: demand.budgetLimitDollars, peakHoursText, offPeakHoursText }), values: next })); }} disabled={!advancedMode} />)}
              </Box>
              <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 2 }}>
                <TextField label="On-peak energy cost ($)" type="number" value={demandDraft?.peakTariff ?? demand.peakTariff} onChange={(event) => setDemandDraft((current) => ({ ...(current ?? { values: [...demand.values], peakTariff: demand.peakTariff, offPeakTariff: demand.offPeakTariff, budgetLimitDollars: demand.budgetLimitDollars, peakHoursText, offPeakHoursText }), peakTariff: Number(event.target.value) || 0 }))} disabled={!advancedMode} />
                <TextField label="Off-peak energy cost ($)" type="number" value={demandDraft?.offPeakTariff ?? demand.offPeakTariff} onChange={(event) => setDemandDraft((current) => ({ ...(current ?? { values: [...demand.values], peakTariff: demand.peakTariff, offPeakTariff: demand.offPeakTariff, budgetLimitDollars: demand.budgetLimitDollars, peakHoursText, offPeakHoursText }), offPeakTariff: Number(event.target.value) || 0 }))} disabled={!advancedMode} />
                <TextField label="Budget Ceiling ($)" type="number" value={demandDraft?.budgetLimitDollars ?? demand.budgetLimitDollars} onChange={(event) => setDemandDraft((current) => ({ ...(current ?? { values: [...demand.values], peakTariff: demand.peakTariff, offPeakTariff: demand.offPeakTariff, budgetLimitDollars: demand.budgetLimitDollars, peakHoursText, offPeakHoursText }), budgetLimitDollars: Math.max(0, Number(event.target.value) || 0) }))} />
              </Box>
            </Box>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setDemandDialogOpen(false)}>Close</Button>
            <Button variant="contained" onClick={() => {
              if (demandDraft) {
                setDemand({
                  values: demandDraft.values,
                  peakTariff: demandDraft.peakTariff,
                  offPeakTariff: demandDraft.offPeakTariff,
                  budgetLimitDollars: demandDraft.budgetLimitDollars,
                });
                setPeakHoursText(demandDraft.peakHoursText);
                setOffPeakHoursText(demandDraft.offPeakHoursText);
              }
              setDemandDialogOpen(false);
            }}>Save</Button>
          </DialogActions>
        </Dialog>
      </Paper>
    );
  };
  }, []);

  type AqueductTopologyPanelContext = Record<string, any>;
  const aqueductTopologyStateRef = React.useRef<AqueductTopologyPanelContext | null>(null);
  const AqueductTopologyPanel = React.useMemo<React.FC>(() => {
    return function AqueductTopologyPanel() {
      const ctx = aqueductTopologyStateRef.current;
      if (!ctx) return null;
      
      const { finalStep, currentStep, inputs } = ctx;
      const finalState = finalStep?.state as any;
      const currentState = currentStep?.state as any;
      const capacity = finalState?.capacity ?? {};
      const flowNetwork = currentState?.flow_network ?? finalState?.flow_network ?? {};
      const minCutEdges = finalState?.min_cut_edges ?? [];
      const reachableNodes = finalState?.reachable_nodes ?? [];
      const currentPath = currentState?.path ?? [];
      const maxFlow = currentState?.current_max_flow ?? finalState?.max_flow ?? 0;
      
      const nodes = Array.from(new Set([
        ...Object.keys(capacity),
        ...Object.values(capacity).flatMap((targets: any) => Object.keys(targets))
      ]));
      
      const sourceNode = inputs.source_node as string || 'Reservoir';
      const sinkNode = inputs.sink_node as string || 'City';
      
      const layout: Record<string, {x: number, y: number}> = {};
      layout[sourceNode] = { x: 100, y: 250 };
      layout[sinkNode] = { x: 900, y: 250 };
      
      const intermediateNodes = nodes.filter((n: any) => n !== sourceNode && n !== sinkNode);
      intermediateNodes.forEach((n: any, i: number) => {
        const col = (i % 2) + 1;
        const row = Math.floor(i / 2);
        layout[n] = {
          x: 100 + col * 266,
          y: 100 + row * 150
        };
      });

      return (
        <Paper elevation={0} sx={{ p: 3, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 2, mb: 2, flexWrap: 'wrap' }}>
            <Box>
              <Typography variant="h5" sx={{ fontWeight: 'bold', color: 'primary.main' }}>Aqueduct Network Topology</Typography>
              <Typography variant="body2" color="text.secondary">Source node on the left, sink node on the right. Min-Cut bottlenecks are highlighted in red.</Typography>
            </Box>
          </Box>
          <Box sx={{ borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'grey.900', overflowY: 'auto', overflowX: 'auto', maxHeight: '72vh' }}>
            <svg viewBox="0 0 1040 500" width="100%" height="500" preserveAspectRatio="xMidYMid meet" style={{ display: 'block' }}>
              <defs>
                <marker id="arrow" markerWidth="10" markerHeight="7" refX="22" refY="3.5" orient="auto">
                  <polygon points="0 0, 10 3.5, 0 7" fill="#4fc3f7" />
                </marker>
                <marker id="arrow-cut" markerWidth="10" markerHeight="7" refX="22" refY="3.5" orient="auto">
                  <polygon points="0 0, 10 3.5, 0 7" fill="#f44336" />
                </marker>
                <marker id="arrow-active" markerWidth="10" markerHeight="7" refX="22" refY="3.5" orient="auto">
                  <polygon points="0 0, 10 3.5, 0 7" fill="#ffeb3b" />
                </marker>
              </defs>
              
              {Object.entries(capacity).flatMap(([u, targets]) => 
                Object.entries(targets as Record<string, number>).map(([v, cap]) => {
                  if (cap <= 0) return null;
                  const f = flowNetwork[u]?.[v] || 0;
                  const isCut = minCutEdges.some((e: any) => e[0] === u && e[1] === v);
                  const isActivePath = currentPath.some((e: any) => e[0] === u && e[1] === v);
                  const p1 = layout[u] || {x: 0, y: 0};
                  const p2 = layout[v] || {x: 0, y: 0};
                  
                  // Calculate midpoint and perpendicular vectors for the cut arc
                  const mx = (p1.x + p2.x) / 2;
                  const my = (p1.y + p2.y) / 2;
                  const dx = p2.x - p1.x;
                  const dy = p2.y - p1.y;
                  const len = Math.hypot(dx, dy) || 1;
                  const px = (-dy / len) * 30; // 30px perpendicular extension
                  const py = (dx / len) * 30;
                  
                  return (
                    <g key={`${u}-${v}`}>
                      <line 
                        x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y} 
                        stroke={isCut ? '#f44336' : isActivePath ? '#ffeb3b' : '#4fc3f7'} 
                        strokeWidth={isCut ? 6 : isActivePath ? 6 : 4} 
                        opacity={isCut ? 1 : isActivePath ? 1 : 0.6}
                        markerEnd={isCut ? "url(#arrow-cut)" : isActivePath ? "url(#arrow-active)" : "url(#arrow)"}
                      />
                      {isCut && (
                        <line x1={mx - px} y1={my - py} x2={mx + px} y2={my + py} stroke="#f44336" strokeWidth="4" strokeDasharray="8 4" opacity="0.9" />
                      )}
                      
                      <rect x={mx - 20} y={my - 10} width={40} height={20} fill="#111827" rx={4} />
                      <text x={mx} y={my + 4} fill={isCut ? "#f44336" : "#e5e7eb"} fontSize="10" textAnchor="middle" fontWeight="bold">
                        {f}/{cap}
                      </text>
                    </g>
                  );
                })
              )}
              
              {nodes.map((n: any) => {
                const p = layout[n] || {x: 0, y: 0};
                const isSource = n === sourceNode;
                const isSink = n === sinkNode;
                const isReachable = reachableNodes.includes(n);
                
                return (
                  <g key={n}>
                    <circle cx={p.x} cy={p.y} r={isSource || isSink ? 24 : 18} fill={currentPath.some((e:any) => e[0] === n || e[1] === n) ? '#422000' : '#1e293b'} stroke={isSource ? "#4caf50" : isSink ? "#ff9800" : (isReachable ? "#4fc3f7" : "#64748b")} strokeWidth="3" />
                    <text x={p.x} y={p.y + 36} fill="#fff" fontSize="12" textAnchor="middle" fontWeight="bold">{n}</text>
                  </g>
                );
              })}
            </svg>
          </Box>
          <Box sx={{ mt: 2, display: 'flex', gap: 2 }}>
            <Box sx={{ p: 2, bgcolor: 'action.selected', borderRadius: 2, flex: 1 }}>
              <Typography variant="body2" color="text.secondary">Max Flow Capacity</Typography>
              <Typography variant="h6" color="primary.main" sx={{ fontWeight: 'bold' }}>{maxFlow} GPM</Typography>
            </Box>
            <Box sx={{ p: 2, bgcolor: 'rgba(244, 67, 54, 0.1)', border: '1px solid #f44336', borderRadius: 2, flex: 1 }}>
              <Typography variant="body2" color="error">Bottleneck Pipes (Min-Cut)</Typography>
              <Typography variant="body1" color="error" sx={{ fontWeight: 'bold' }}>
                {minCutEdges.length > 0 ? minCutEdges.map((e: any) => `${e[0]} → ${e[1]}`).join(', ') : 'None'}
              </Typography>
            </Box>
          </Box>
        </Paper>
      );
    }
  }, []);

  const [inputs, setInputs] = useState<Record<string, string | number | boolean>>({});
  const [demandFile, setDemandFile] = useState<File | null>(null);
  const [conflictFile, setConflictFile] = useState<File | null>(null);
  const [perFieldDemands, setPerFieldDemands] = useState<number[] | null>(null);
  const [conflictMatrix, setConflictMatrix] = useState<number[][] | null>(null);
  type Farm = { name: string; watering_time: number; priority: number; x: number; y: number; flow?: number };
  const [farms, setFarms] = useState<Farm[] | null>(null);
  const [steps, setSteps] = useState<StandardStepFrame[]>([]);
  const [currentStepIndex, setCurrentStepIndex] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [animationsEnabled, setAnimationsEnabled] = useState(false);
  const [transformationsEnabled, setTransformationsEnabled] = useState(false);
  const [selectedTransformationId, setSelectedTransformationId] = useState('');
  const [selectedModeId, setSelectedModeId] = useState('');
  const [advancedMode, setAdvancedMode] = useState(false);
  const [zoomLevel, setZoomLevel] = useState(1);
  const [localModeId, setLocalModeId] = useState<'cost_minimization' | 'emergency_resilience'>('cost_minimization');
  const [pumpAnimationsEnabled, setPumpAnimationsEnabled] = useState(false);
  const [pumpAnimationPlaying, setPumpAnimationPlaying] = useState(false);
  const [pumpAnimationSpeed, setPumpAnimationSpeed] = useState(1);
  const [pumpAnimationHour, setPumpAnimationHour] = useState(0);
  const pumpAnimationTimerRef = React.useRef<number | null>(null);
  const [peakHoursText, setPeakHoursText] = useState('7-10,17-21');
  const [offPeakHoursText, setOffPeakHoursText] = useState('0-6,11-16,22-23');
  const [tankCapacity, setTankCapacity] = useState(24000);
  const [pumps, setPumps] = useState<Array<{ id: string; name: string; flowGpm: number; powerKw: number; startupCost: number }>>([
    { id: 'pump-a', name: 'Pump 1', flowGpm: 520, powerKw: 28, startupCost: 6 },
    { id: 'pump-b', name: 'Pump 2', flowGpm: 340, powerKw: 18, startupCost: 4 },
    { id: 'pump-c', name: 'Pump 3', flowGpm: 260, powerKw: 12, startupCost: 3 },
  ]);
  const [tank, setTank] = useState<{ initialGallons: number; minGallons: number }>({ initialGallons: 14000, minGallons: 4500 });
  const [demand, setDemand] = useState<{ values: number[]; peakTariff: number; offPeakTariff: number; budgetLimitDollars: number }>({
    values: Array.from({ length: 24 }, (_, hour) => (hour >= 7 && hour <= 10 ? 16500 : hour >= 17 && hour <= 21 ? 18500 : 9000)),
    peakTariff: 0.29,
    offPeakTariff: 0.14,
    budgetLimitDollars: 250,
  });
  const [selectedPumpId, setSelectedPumpId] = useState<string | null>(null);
  const [pumpDraft, setPumpDraft] = useState<{ id: string; name: string; flowGpm: number; powerKw: number; startupCost: number } | null>(null);
  const [tankDialogOpen, setTankDialogOpen] = useState(false);
  const [demandDialogOpen, setDemandDialogOpen] = useState(false);
  const [tankDraft, setTankDraft] = useState<{ capacity: number; initialGallons: number; minGallons: number } | null>(null);
  const [demandDraft, setDemandDraft] = useState<{ values: number[]; peakTariff: number; offPeakTariff: number; budgetLimitDollars: number; peakHoursText: string; offPeakHoursText: string } | null>(null);
  const [draggingTank, setDraggingTank] = useState<null | 'initial' | 'minimum'>(null);
  const [pumpScheduleOpen, setPumpScheduleOpen] = useState(false);
  const [pumpTraceOpen, setPumpTraceOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewDialogOpen, setPreviewDialogOpen] = useState(false);
  const [pumpDetailsOpen, setPumpDetailsOpen] = useState(false);
  const [selectedScheduleHour, setSelectedScheduleHour] = useState(0);
  const [transformationFrames, setTransformationFrames] = useState<StandardStepFrame[]>([]);
  const [isTransformationLoading, setIsTransformationLoading] = useState(false);
  const [professionalView, setProfessionalView] = useState(true);
  const pumpTopologyPanel = problemId === 'pump-scheduling' ? <PumpTopologyPanel /> : null;

  React.useEffect(() => {
    if (spec?.inputs) {
      const initialInputs: Record<string, string | number | boolean> = {};
      spec.inputs.forEach(input => {
        if (problemId === 'convex-hull' && input.key === 'points') {
          initialInputs[input.key] = buildRandomConvexHullSeed();
          return;
        }
        initialInputs[input.key] = input.defaultValue ?? '';
      });
      setInputs(initialInputs);
    }
    if (spec?.all_variables?.length) {
      setInputs(prev => {
        const next = { ...prev };
        spec.all_variables.forEach(variable => {
          if (next[variable.key] === undefined) {
            next[variable.key] = variable.defaultValue ?? '';
          }
        });
        return next;
      });
    }
  }, [buildRandomConvexHullSeed, problemId, spec]);

  // CSV / matrix parsing helpers
  const parseCsvToNumberArray = async (file: File | null) => {
    if (!file) return null;
    const text = await file.text();
    const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    const values: number[] = [];
    for (const line of lines) {
      const parts = line.split(/,|\t/).map(p => p.trim()).filter(Boolean);
      if (parts.length === 0) continue;
      const num = Number(parts[0]);
      if (!Number.isNaN(num)) values.push(num);
    }
    return values.length ? values : null;
  };

  const parseCsvToMatrix = async (file: File | null) => {
    if (!file) return null;
    const text = await file.text();
    const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    const matrix: number[][] = [];
    for (const line of lines) {
      const parts = line.split(/,|\t/).map(p => p.trim()).filter(Boolean);
      const row = parts.map(p => Number(p) || 0);
      if (row.length) matrix.push(row);
    }
    return matrix.length ? matrix : null;
  };

  // parse uploaded files
  React.useEffect(() => {
    (async () => {
      if (demandFile) {
        const arr = await parseCsvToNumberArray(demandFile);
        setPerFieldDemands(arr);
      } else {
        setPerFieldDemands(null);
      }

      if (conflictFile) {
        const mat = await parseCsvToMatrix(conflictFile);
        setConflictMatrix(mat);
      } else {
        setConflictMatrix(null);
      }
    })();
  }, [demandFile, conflictFile]);

  // initialize farms when field_count changes
  React.useEffect(() => {
    const fieldCount = Number(inputs.field_count ?? 16) || 16;
    const averageDuration = Number(inputs.average_duration ?? 4) || 4;
    const priorityWeighting = 70;
    setFarms(prev => {
      const existing = prev ?? [];
      const next: Farm[] = [];
      for (let i = 0; i < fieldCount; i++) {
        const old = existing[i];
        next.push({
          name: old?.name ?? `Field ${i + 1}`,
          watering_time: old?.watering_time ?? averageDuration,
          priority: old?.priority ?? priorityWeighting,
          flow: old?.flow ?? Math.max(10, 40 + averageDuration * 35 + (i % 5) * 12),
          x: old?.x ?? (0.1 + (i % Math.ceil(Math.sqrt(fieldCount))) / Math.max(1, Math.ceil(Math.sqrt(fieldCount))) * 0.8),
          y: old?.y ?? (0.1 + Math.floor(i / Math.ceil(Math.sqrt(fieldCount))) / Math.max(1, Math.ceil(Math.sqrt(fieldCount))) * 0.8),
        });
      }
      return next;
    });
  }, [inputs.field_count, inputs.average_duration]);

  const availableTransformations = useMemo<ProblemTransformationSpec[]>(() => spec?.transformations ?? [], [spec]);

  const selectedTransformation = useMemo<ProblemTransformationSpec | null>(() => {
    if (!availableTransformations.length) return null;
    return availableTransformations.find(transformation => transformation.id === selectedTransformationId)
      ?? availableTransformations.find(transformation => transformation.recommended)
      ?? null;
  }, [availableTransformations, selectedTransformationId]);

  const selectedTransformationTargetSpec = useMemo(() => {
    if (!selectedTransformation) return null;
    return getProblemSpec(selectedTransformation.targetProblemId);
  }, [selectedTransformation]);

  const selectedMode = useMemo<ProblemModeSpec | null>(() => {
    if (!spec?.modes || !selectedModeId) return null;
    return spec.modes[selectedModeId] ?? null;
  }, [selectedModeId, spec]);

  const visibleVariables = useMemo<ProblemVariableSpec[]>(() => {
    if (!selectedMode) {
      return (spec?.inputs ?? []) as ProblemVariableSpec[];
    }
    const lookup = new Map((spec?.all_variables ?? []).map(variable => [variable.key, variable]));
    return selectedMode.inputs.map(key => lookup.get(key)).filter(Boolean) as ProblemVariableSpec[];
  }, [selectedMode, spec]);

  const outputDefinitions = useMemo<ProblemOutputMetricSpec[]>(() => spec?.outputs?.metrics ?? [], [spec]);

  const selectedOutputDefinitions = useMemo(() => {
    if (!outputDefinitions.length) return [];
    if (!selectedMode?.outputs?.length) return outputDefinitions;
    const lookup = new Map(outputDefinitions.map(metric => [metric.key, metric]));
    return selectedMode.outputs.map(key => lookup.get(key)).filter(Boolean) as ProblemOutputMetricSpec[];
  }, [outputDefinitions, selectedMode]);

  React.useEffect(() => {
    if (!availableTransformations.length) {
      setTransformationsEnabled(false);
      setSelectedTransformationId('');
      return;
    }
    setSelectedTransformationId(prev => {
      if (prev && availableTransformations.some(transformation => transformation.id === prev)) {
        return prev;
      }
      const recommended = availableTransformations.find(transformation => transformation.recommended) ?? availableTransformations[0] ?? null;
      return recommended?.id ?? '';
    });
  }, [availableTransformations]);

  React.useEffect(() => {
    if (!isPlaying || steps.length === 0 || !animationsEnabled) return;
    const interval = setInterval(() => {
      setCurrentStepIndex(prev => {
        if (prev >= steps.length - 1) {
          setIsPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, 1000 / (playbackSpeed * 2));
    return () => clearInterval(interval);
  }, [isPlaying, steps.length, playbackSpeed, animationsEnabled]);

  const handleInputChange = useCallback((key: string, value: any) => {
    setInputs(prev => ({ ...prev, [key]: value }));
  }, []);

  const renderFieldHeader = useCallback((label: string, description?: string) => (
    <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2, mb: 1, alignItems: 'baseline' }}>
      <Box sx={{ minWidth: 0 }}>
        <Typography variant="h6" color="primary.main" sx={{ fontWeight: 'bold', lineHeight: 1.2 }}>{label}</Typography>
        {description && <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>{description}</Typography>}
      </Box>
    </Box>
  ), []);

  const handleSolve = useCallback(async (modeOverride?: string) => {
    if (!spec) { setError('Problem specification not found'); return; }
    setIsLoading(true); setError(null); setSteps([]); setTransformationFrames([]); setCurrentStepIndex(0); setIsPlaying(false);
    try {
      const selectedTransformationPayload = transformationsEnabled && selectedTransformation
        ? { id: selectedTransformation.id, kind: selectedTransformation.kind ?? 'conversion', targetProblemId: selectedTransformation.targetProblemId }
        : null;

      // merge advanced customization into inputs for irrigation problems
      const payloadInputs = { ...inputs } as Record<string, any>;

      const effectiveMode = modeOverride ?? selectedModeId;

      // For pump scheduling: always build payload from live ref state so the solve
      // is never blocked by an inputs state timing gap (inputs starts as {}).
      if (problemId === 'pump-scheduling' && pumpTopologyStateRef.current) {
        const pctx = pumpTopologyStateRef.current;
        Object.assign(payloadInputs, {
          pump_lines: (pctx.pumps as any[]).map((p: any) => `${p.name}, ${p.flowGpm}, ${p.powerKw}, ${p.startupCost}`).join('\n'),
          demand_curve_profile: (pctx.demand as any).values.join('\n'),
          peak_tariff: (pctx.demand as any).peakTariff,
          off_peak_tariff: (pctx.demand as any).offPeakTariff,
          tank_capacity: pctx.tankCapacity,
          tank_min_gal: (pctx.tank as any).minGallons,
          initial_tank_gal: (pctx.tank as any).initialGallons,
          initial_tank_pct: pctx.tankCapacity > 0 ? Number(((pctx.tank as any).initialGallons / pctx.tankCapacity * 100).toFixed(2)) : 0,
          budget_limit_dollars: (pctx.demand as any).budgetLimitDollars,
          peak_hours: pctx.peakHoursText,
        });
      }

      if (problemId === 'irrigation-coloring' || problemId === 'irrigation-scheduling') {
        if (perFieldDemands) {
          // backend expects flow_rates; keep legacy key too
          payloadInputs.per_field_demands = perFieldDemands;
          payloadInputs.flow_rates = perFieldDemands;
        }
        if (conflictMatrix) payloadInputs.conflict_matrix = conflictMatrix;
        if (farms) payloadInputs.farms = farms.map(f => ({ name: f.name, watering_time: f.watering_time, priority: f.priority, x: f.x, y: f.y, flow: f.flow }));
        // map per-field priorities textarea (if present) to backend's expected key
        try {
          const pf = inputs.per_field_priorities_json ? JSON.parse(String(inputs.per_field_priorities_json)) : null;
          if (Array.isArray(pf) && pf.length) {
            payloadInputs.per_field_priorities = pf;
            payloadInputs.priority_values = pf;
          }
        } catch (_) {
          // ignore parse errors; backend will use defaults
        }
      }

      // Try C# backend first (DFA and NFA)
      if (problemId === 'dfa') {
        let csReachable = false;
        try {
          const instance = buildDFACSharpInstance(payloadInputs);
          const csRes = await fetch('/csharp-api/ProblemProvider/solve?solver=DFASolver', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(instance),
          });
          csReachable = true;

          if (csRes.ok) {
            const csData: string = await csRes.json();
            let statePath: string[];
            if (csData.startsWith('The sequence of states to accept is:')) {
              const pathStr = csData.replace('The sequence of states to accept is:', '').trim();
              statePath = pathStr.split(',').map((s: string) => s.trim());
            } else {
              statePath = simulateDFAStatePath(payloadInputs);
            }
            const frames = buildDFAStepFrames(statePath, payloadInputs);
            setSteps(frames);
            setCurrentStepIndex(Math.max(0, frames.length - 1));
            return;
          } else {
            const errText = await csRes.text().catch(() => `HTTP ${csRes.status}`);
            throw new Error(`C# backend (${csRes.status}): ${errText}`);
          }
        } catch (csErr: any) {
          if (csReachable) throw csErr;
          // port 27000 not reachable — fall through to port 8000
        }
      }

      if (problemId === 'nfa') {
        let csReachable = false;
        try {
          const instance = buildDFACSharpInstance(payloadInputs);
          const csRes = await fetch('/csharp-api/ProblemProvider/solve?solver=NFASolver', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(instance),
          });
          csReachable = true;

          if (csRes.ok) {
            const csData: string = await csRes.json();
            if (csData.startsWith('No Solution: Input contains')) {
              throw new Error(csData);
            }
            // Use local epsilon-closure simulation for NFA visualization
            const frames = simulateNFAFrames(payloadInputs);
            setSteps(frames);
            setCurrentStepIndex(Math.max(0, frames.length - 1));
            return;
          } else {
            const errText = await csRes.text().catch(() => `HTTP ${csRes.status}`);
            throw new Error(`C# backend (${csRes.status}): ${errText}`);
          }
        } catch (csErr: any) {
          if (csReachable) throw csErr;
          // port 27000 not reachable — fall through to port 8000
        }
      }

      if (problemId === 'pump-scheduling' && pumpTopologyStateRef.current && effectiveMode === 'cost_minimization') {
        const pctx = pumpTopologyStateRef.current;
        const peakHours = parseHourRanges(peakHoursText)
          .flatMap(([start, end]) => Array.from({ length: end - start }, (_, i) => start + i));
        const tankSection = `(${pctx.tankCapacity},${(pctx.tank as any).initialGallons})`;
        const demandCurve = `(${(pctx.demand as any).values.join(',')})`;
        const peakSection = peakHours.length > 0 ? `(${peakHours.join(',')})` : `()`;
        const ratesSection = `(${(pctx.demand as any).peakTariff},${(pctx.demand as any).offPeakTariff})`;
        const demandSection = `(${demandCurve},${peakSection},${ratesSection})`;
        const pumpsSection = `(${(pctx.pumps as any[]).map((p: any) => `(${p.name},${Math.round(p.flowGpm * 60)},${p.powerKw},${p.startupCost})`).join(',')})`;
        const csharpInstance = `(${tankSection},${demandSection},${pumpsSection})`;

        let csReachable = false;
        try {
          const animRes = await fetch('/csharp-api/ProblemProvider/visualize?visualization=PumpSchedulingCMVisualization', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(csharpInstance),
          });
          csReachable = true;

          if (animRes.ok) {
            const frames: any[] = await animRes.json();
            if (Array.isArray(frames) && frames.length > 0) {
              const pumpCount = (pctx.pumps as any[]).length;
              const pump_schedule_matrix = Array.from({ length: pumpCount }, (_, pi) =>
                frames.map((frame: any) => (frame.state?.pumps?.[pi]?.isOn ? 1 : 0))
              );
              const energy_cost_total = frames[frames.length - 1]?.metrics?.cumulativeCost ?? 0;
              // Build 25-point trajectory: initial level + one entry per hour
              const initialLevel = (pctx.tank as any).initialGallons ?? 0;
              const simulated_storage_trajectory = [
                initialLevel,
                ...frames.map((f: any) => f.metrics?.tankLevel ?? initialLevel),
              ];
              const enrichedFrames = frames.map((frame: any, i: number) =>
                i === frames.length - 1
                  ? { ...frame, metrics: { ...frame.metrics, energy_cost_total, pump_schedule_matrix, simulated_storage_trajectory } }
                  : frame
              );
              setSteps(enrichedFrames);
              setCurrentStepIndex(Math.max(0, enrichedFrames.length - 1));
              // Auto-enable pump topology + DAG animations and reset to hour 0
              (pctx as any).setPumpAnimationsEnabled?.(true);
              (pctx as any).setPumpAnimationHour?.(0);
              return;
            } else {
              throw new Error('C# backend returned no animation frames — the solver may not have found a feasible solution for the given inputs.');
            }
          } else {
            const errText = await animRes.text().catch(() => `HTTP ${animRes.status}`);
            throw new Error(`C# backend (${animRes.status}): ${errText}`);
          }
        } catch (csErr: any) {
          if (csReachable) throw csErr;
          // port 27000 not reachable — fall through to Python
        }
      }

      if (problemId === 'pump-scheduling' && pumpTopologyStateRef.current && effectiveMode === 'emergency_resilience') {
        const pctx = pumpTopologyStateRef.current;
        const peakHours = parseHourRanges(peakHoursText)
          .flatMap(([start, end]) => Array.from({ length: end - start }, (_, i) => start + i));
        // EM instance is a 4-section tuple: tank includes minLevel, budget is the 4th section.
        const tankSection = `(${pctx.tankCapacity},${(pctx.tank as any).initialGallons},${(pctx.tank as any).minGallons ?? 0})`;
        const demandCurve = `(${(pctx.demand as any).values.join(',')})`;
        const peakSection = peakHours.length > 0 ? `(${peakHours.join(',')})` : `()`;
        const ratesSection = `(${(pctx.demand as any).peakTariff},${(pctx.demand as any).offPeakTariff})`;
        const demandSection = `(${demandCurve},${peakSection},${ratesSection})`;
        const pumpsSection = `(${(pctx.pumps as any[]).map((p: any) => `(${p.name},${Math.round(p.flowGpm * 60)},${p.powerKw},${p.startupCost})`).join(',')})`;
        const budget = (pctx.demand as any).budgetLimitDollars ?? 0;
        const csharpInstance = `(${tankSection},${demandSection},${pumpsSection},${budget})`;

        let csReachable = false;
        try {
          const animRes = await fetch('/csharp-api/ProblemProvider/visualize?visualization=PumpSchedulingEMVisualization', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(csharpInstance),
          });
          csReachable = true;

          if (animRes.ok) {
            const frames: any[] = await animRes.json();
            if (Array.isArray(frames) && frames.length > 0) {
              const pumpCount = (pctx.pumps as any[]).length;
              const pump_schedule_matrix = Array.from({ length: pumpCount }, (_, pi) =>
                frames.map((frame: any) => (frame.state?.pumps?.[pi]?.isOn ? 1 : 0))
              );
              const energy_cost_total = frames[frames.length - 1]?.metrics?.cumulativeCost ?? 0;
              // Build 25-point trajectory: initial level + one entry per hour
              const initialLevel = (pctx.tank as any).initialGallons ?? 0;
              const simulated_storage_trajectory = [
                initialLevel,
                ...frames.map((f: any) => f.metrics?.tankLevel ?? initialLevel),
              ];
              const enrichedFrames = frames.map((frame: any, i: number) =>
                i === frames.length - 1
                  ? { ...frame, metrics: { ...frame.metrics, energy_cost_total, pump_schedule_matrix, simulated_storage_trajectory } }
                  : frame
              );
              setSteps(enrichedFrames);
              setCurrentStepIndex(Math.max(0, enrichedFrames.length - 1));
              // Auto-enable pump topology + DAG animations and reset to hour 0
              (pctx as any).setPumpAnimationsEnabled?.(true);
              (pctx as any).setPumpAnimationHour?.(0);
              return;
            } else {
              throw new Error('C# backend returned no animation frames — the solver may not have found a feasible solution for the given inputs.');
            }
          } else {
            const errText = await animRes.text().catch(() => `HTTP ${animRes.status}`);
            throw new Error(`C# backend (${animRes.status}): ${errText}`);
          }
        } catch (csErr: any) {
          if (csReachable) throw csErr;
          // port 27000 not reachable — fall through to Python
        }
      }

      const response = await fetch('http://localhost:8000/api/solve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ problem_id: problemId, inputs: payloadInputs, mode: (modeOverride ?? selectedModeId) || undefined, transformation: selectedTransformationPayload }),
      });

      if (!response.ok) {
        let errorMessage = 'Solver failed';
        try {
          const errorData = await response.json();
          errorMessage = errorData?.detail || errorData?.message || errorMessage;
        } catch (_) {
          try {
            const errorText = await response.text();
            errorMessage = errorText || errorMessage;
          } catch {
            // keep the default message
          }
        }
        throw new Error(errorMessage);
      }

      const data = await response.json();
      const dataObject = data && typeof data === 'object' && !Array.isArray(data) ? data as Record<string, any> : null;
      const conversionPayload = dataObject?.selectedTransformation ?? dataObject?.transformation ?? dataObject?.conversion ?? dataObject?.reduction ?? null;
      const conversionSteps = Array.isArray(conversionPayload?.steps) ? conversionPayload.steps : Array.isArray(conversionPayload?.frames) ? conversionPayload.frames : [];

      if (problemId === 'irrigation-coloring' || problemId === 'irrigation-scheduling') {
        const scheduleVector = Array.isArray(dataObject?.schedule_assignment_vector)
          ? dataObject.schedule_assignment_vector.map((value: unknown) => Number(value))
          : [];
        const fieldCount = Number(inputs.field_count ?? dataObject?.field_count ?? scheduleVector.length ?? 0) || scheduleVector.length || 0;
        const conflictDensity = Number(inputs.conflict_density ?? dataObject?.conflict_density ?? 40) || 40;
        const averageDuration = Number(inputs.average_duration ?? dataObject?.average_duration ?? 4) || 4;
        const aqueductLimit = Number(inputs.aqueduct_supply_limit ?? dataObject?.aqueduct_supply_limit ?? 2500) || 2500;
        const { nodes, edges } = buildIrrigationGraph(Math.max(1, fieldCount), conflictDensity, averageDuration, aqueductLimit);
        const coloring: Record<string, number> = {};
        nodes.forEach((node, index) => {
          const slot = scheduleVector[index] ?? -1;
          if (slot >= 0) {
            coloring[node] = slot;
          }
        });

        setSteps([{ action: 'Computation Complete', metrics: dataObject ?? data, state: { nodes, edges, coloring, schedule_assignment_vector: scheduleVector, metrics: dataObject ?? data, isTerminal: true, isAccepted: true } }]);
        setCurrentStepIndex(0);
      } else if (Array.isArray(data)) {
        setSteps(data);
        setCurrentStepIndex(Math.max(0, data.length - 1));
      } else if (Array.isArray(dataObject?.steps)) {
        setSteps(dataObject.steps);
        setCurrentStepIndex(Math.max(0, dataObject.steps.length - 1));
      } else {
        setSteps([{ action: 'Computation Complete', metrics: data, state: data }]);
        setCurrentStepIndex(0);
      }
      setTransformationFrames(conversionSteps);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unknown error');
      setSteps([]); setTransformationFrames([]);
    } finally { setIsLoading(false); }
  }, [spec, problemId, inputs, transformationsEnabled, selectedTransformation, selectedModeId]);

  const handleExecuteTransformation = useCallback(async () => {
    if (!spec || !selectedTransformation) return;
    setIsTransformationLoading(true); setError(null); setTransformationFrames([]);
    try {
      const shouldExecuteFromSourceProblem = selectedTransformation.id === 'sat-to-clique';
      const response = await fetch('http://localhost:8000/api/solve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          problem_id: shouldExecuteFromSourceProblem ? problemId : selectedTransformation.targetProblemId,
          inputs,
          transformation: { id: selectedTransformation.id, kind: selectedTransformation.kind ?? 'conversion', targetProblemId: selectedTransformation.targetProblemId },
        }),
      });
      if (!response.ok) throw new Error('Transformation failed');
      const data = await response.json();
      const dataObject = data && typeof data === 'object' && !Array.isArray(data) ? data as Record<string, any> : null;
      const conversionPayload = dataObject?.selectedTransformation ?? dataObject?.transformation ?? dataObject?.conversion ?? dataObject?.reduction ?? null;
      setTransformationFrames(Array.isArray(conversionPayload?.steps) ? conversionPayload.steps : Array.isArray(conversionPayload?.frames) ? conversionPayload.frames : Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unknown error');
      setTransformationFrames([]);
    } finally { setIsTransformationLoading(false); }
  }, [spec, inputs, selectedTransformation]);

  const renderModeVariable = (variable: ProblemVariableSpec) => {
    const currentValue = inputs[variable.key] ?? variable.defaultValue ?? '';
    const label = `${variable.k12_label || variable.label}${variable.unit ? ` (${variable.unit})` : ''}`;

    if (variable.type === 'textarea') {
      return (
        <Paper key={variable.key} elevation={0} sx={{ p: 2, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
          {renderFieldHeader(label, variable.description)}
          <TextField
            fullWidth
            multiline
            rows={4}
            value={String(currentValue)}
            onChange={e => handleInputChange(variable.key, e.target.value)}
            helperText={variable.key === 'pipe_locations'
              ? 'Paste one node per line as: name, x, y, z, pipe_diameter'
              : variable.description || ''}
          />
        </Paper>
      );
    }

    const numericValue = typeof currentValue === 'number' ? currentValue : Number(currentValue || variable.defaultValue || 0);
    const min = typeof variable.min === 'number' ? variable.min : 0;
    const max = typeof variable.max === 'number' ? variable.max : Math.max(min + 1, numericValue + 100);
    const step = typeof variable.step === 'number' ? variable.step : 1;

    return (
      <Paper key={variable.key} elevation={0} sx={{ p: 2, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2, mb: 1, alignItems: 'baseline' }}>
          <Typography variant="h6" color="primary.main" sx={{ fontWeight: 'bold', lineHeight: 1.2 }}>{label}</Typography>
          <Typography variant="body2" color="text.secondary">{numericValue.toFixed(step < 1 ? 1 : 0)}</Typography>
        </Box>
        <Slider
          value={numericValue}
          min={min}
          max={max}
          step={step}
          onChange={(_, value) => handleInputChange(variable.key, Array.isArray(value) ? value[0] : value)}
          valueLabelDisplay="auto"
        />
      </Paper>
    );
  };

  const renderInputField = (input: ProblemInputSpec) => {
    const value = inputs[input.key] ?? '';
    const fieldLabel = `${input.label}${input.unit ? ` (${input.unit})` : ''}`;
    switch (input.type) {
      case 'number':
        return (
          <Paper key={input.key} elevation={0} sx={{ p: 2, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
            {renderFieldHeader(fieldLabel, input.description)}
            <TextField type="number" value={value} onChange={e => handleInputChange(input.key, parseFloat(e.target.value) || 0)} fullWidth variant="outlined" size="small" />
          </Paper>
        );
      case 'textarea':
        return (
          <Paper key={input.key} elevation={0} sx={{ p: 2, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
            {renderFieldHeader(fieldLabel, input.description)}
            <TextField value={value} onChange={e => handleInputChange(input.key, e.target.value)} fullWidth multiline rows={4} variant="outlined" size="small" placeholder={input.placeholder} />
          </Paper>
        );
      case 'text_list':
        return (
          <Paper key={input.key} elevation={0} sx={{ p: 2, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
            {renderFieldHeader(fieldLabel, input.description)}
            <TextField value={value} onChange={e => handleInputChange(input.key, e.target.value)} fullWidth multiline rows={3} variant="outlined" size="small" placeholder="One item per line" />
          </Paper>
        );
      case 'select':
        return (
          <Paper key={input.key} elevation={0} sx={{ p: 2, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
            {renderFieldHeader(fieldLabel, input.description)}
            <FormControl fullWidth size="small">
              <Select value={value} onChange={e => handleInputChange(input.key, e.target.value)}>
                {input.options?.map(opt => <MenuItem key={opt.value} value={opt.value}>{opt.label}</MenuItem>)}
              </Select>
            </FormControl>
          </Paper>
        );
      case 'boolean':
        return (
          <Paper key={input.key} elevation={0} sx={{ p: 2, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
            {renderFieldHeader(fieldLabel, input.description)}
            <FormControlLabel control={<Checkbox checked={value === true} onChange={e => handleInputChange(input.key, e.target.checked)} />} label="Enabled" />
          </Paper>
        );
      default:
        return (
          <Paper key={input.key} elevation={0} sx={{ p: 2, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
            {renderFieldHeader(fieldLabel, input.description)}
            <TextField value={value} onChange={e => handleInputChange(input.key, e.target.value)} fullWidth variant="outlined" size="small" placeholder={input.placeholder} />
          </Paper>
        );
    }
  };

  const CanvasComponent = spec ? getCanvasComponent(spec.visualizationType) : null;
  const TransformationCanvasComponent = selectedTransformationTargetSpec ? getCanvasComponent(selectedTransformationTargetSpec.visualizationType) : null;
  const activeStepFrameIndex = animationsEnabled ? currentStepIndex : Math.max(0, steps.length - 1);
  const currentStep = steps[activeStepFrameIndex] || null;
  const finalStep = steps.length > 0 ? steps[steps.length - 1] : null;
  const finalMetrics = (finalStep?.metrics ?? {}) as Record<string, any>;
  const isAutomatonAccepted = finalStep?.state ? (finalStep.state as any).isAccepted : false;
  const processTraceRows = useMemo(() => {
    const rows = (finalStep?.state as any)?.processTrace;
    if (!Array.isArray(rows)) {
      if (problemId === 'aqueduct-bottleneck') return steps;
      return [];
    }

    const dedupedRows: any[] = [];
    let previousSignature: string | null = null;

    for (const row of rows) {
      const signature = JSON.stringify({
        step: row?.Step ?? row?.step ?? null,
        stage: row?.Stage ?? row?.stage ?? null,
        algorithm: row?.Algorithm ?? row?.algorithm ?? null,
        happened: row?.['What Happened'] ?? row?.whatHappened ?? null,
        mapping: row?.['Reduction Mapping'] ?? row?.reductionMapping ?? null,
      });

      if (signature === previousSignature) {
        continue;
      }

      dedupedRows.push(row);
      previousSignature = signature;
    }

    return dedupedRows;
  }, [finalStep]);
  const isPumpScheduling = problemId === 'pump-scheduling';
  const isAqueductBottleneck = problemId === 'aqueduct-bottleneck';
  const pumpScheduleMatrix = useMemo(() => {
    if (!isPumpScheduling) {
      return [] as number[][];
    }
    const rawMatrix = Array.isArray(finalMetrics.pump_schedule_matrix)
      ? finalMetrics.pump_schedule_matrix
      : Array.isArray(finalMetrics.maximized_yield_matrix)
        ? finalMetrics.maximized_yield_matrix
        : [];
    return rawMatrix
      .map((row: any) => (Array.isArray(row) ? row.map((value: any) => (Number(value) ? 1 : 0)) : []))
      .filter((row: number[]) => row.length > 0)
      .concat(Array.from({ length: Math.max(0, String(inputs.pump_lines ?? '').split(/\r?\n/).map((line) => line.trim()).filter(Boolean).length - rawMatrix.length) }, () => Array(24).fill(0)));
  }, [finalMetrics.maximized_yield_matrix, finalMetrics.pump_schedule_matrix, inputs.pump_lines, isPumpScheduling]);
  const pumpScheduleRowNames = useMemo(() => {
    return Array.from({ length: pumpScheduleMatrix.length }, (_, index) => `Pump ${index + 1}`);
  }, [pumpScheduleMatrix.length]);
  const pumpOperationalCost = Number(finalMetrics.energy_cost_total ?? 0);
  const selectedScheduleDemandValue = Number(demand.values[selectedScheduleHour] ?? demand.values[0] ?? 0);
  const selectedScheduleTankLevel = Number(
    Array.isArray(finalMetrics.simulated_storage_trajectory)
      ? finalMetrics.simulated_storage_trajectory[selectedScheduleHour] ?? finalMetrics.simulated_storage_trajectory[0] ?? tank.initialGallons
      : tank.initialGallons,
  );

  pumpTopologyStateRef.current = {
    pumpAnimationTimerRef,
    pumpAnimationsEnabled,
    setPumpAnimationsEnabled,
    pumpAnimationPlaying,
    setPumpAnimationPlaying,
    pumpAnimationSpeed,
    setPumpAnimationSpeed,
    pumpAnimationHour,
    setPumpAnimationHour,
    selectedModeId,
    setSelectedModeId,
    setLocalModeId,
    pumps,
    setPumps,
    pumpDraft,
    setPumpDraft,
    selectedPumpId,
    setSelectedPumpId,
    tank,
    setTank,
    tankDraft,
    setTankDraft,
    tankCapacity,
    setTankCapacity,
    tankDialogOpen,
    setTankDialogOpen,
    demand,
    setDemand,
    demandDraft,
    setDemandDraft,
    demandDialogOpen,
    setDemandDialogOpen,
    draggingTank,
    setDraggingTank,
    zoomLevel,
    setZoomLevel,
    advancedMode,
    setAdvancedMode,
    localModeId,
    handleSolve,
    setInputs,
    pumpScheduleMatrix,
    finalMetrics,
    peakHoursText,
    offPeakHoursText,
    isLoading,
  };
  
  aqueductTopologyStateRef.current = {
    finalStep,
    currentStep,
    inputs,
  };
  
  const activeTransformationStep = useMemo(() => {
    if (!transformationFrames || transformationFrames.length === 0) return null;
    return transformationFrames[transformationFrames.length - 1];
  }, [transformationFrames]);

  const traceEntries = useMemo(() => steps.map(s => s.action || '').filter(Boolean), [steps]);
  const pushdownBranchEntries = useMemo(() => {
    const branchPaths = (currentStep?.state as any)?.branchPaths ?? null;
    if (!branchPaths) return { accept: [] as Array<[string, any]>, reject: [] as Array<[string, any]> };
    const acceptList = (currentStep?.state as any)?.acceptStates ?? String(inputs["acceptStates"] || "").split(',').map((s: string) => s.trim());
    const entries = Object.entries(branchPaths) as Array<[string, any]>;
    return {
      accept: entries.filter(([_, pathArray]) => {
        const lastNode = pathArray[pathArray.length - 1];
        return lastNode !== 'garbage' && (Array.isArray(acceptList) ? acceptList.includes(lastNode) : false);
      }),
      reject: entries.filter(([_, pathArray]) => {
        const lastNode = pathArray[pathArray.length - 1];
        return lastNode === 'garbage' || !(Array.isArray(acceptList) ? acceptList.includes(lastNode) : false);
      })
    };
  }, [currentStep, inputs]);

  const irrigationTableRows = useMemo(() => {
    if (!(problemId === 'irrigation-coloring' || problemId === 'irrigation-scheduling')) {
      return [] as Array<{
        field: string;
        slot: string;
        degree: number;
        status: string;
        priority?: number;
        flow?: number;
        wateringTime?: number;
        x?: number;
        y?: number;
      }>;
    }

    const state = (currentStep?.state ?? finalStep?.state ?? {}) as Record<string, any>;
    const nodes: string[] = Array.isArray(state.nodes) ? state.nodes : [];
    const edges: Array<{ source: string; target: string }> = Array.isArray(state.edges) ? state.edges : [];
    const coloring: Record<string, number> = state.coloring ?? {};
    const scheduleVector: number[] = Array.isArray(state.schedule_assignment_vector) ? state.schedule_assignment_vector : nodes.map(node => (coloring[node] ?? -1));
    const modeKey = selectedModeId || 'window_minimization';

    const counts = new Map<string, number>();
    edges.forEach(edge => {
      counts.set(edge.source, (counts.get(edge.source) ?? 0) + 1);
      counts.set(edge.target, (counts.get(edge.target) ?? 0) + 1);
    });

    const fieldCount = nodes.length || scheduleVector.length || Number(inputs.field_count ?? 0) || 0;
    const conflictDensity = Number(inputs.conflict_density ?? 40) || 40;
    const averageDuration = Number(inputs.average_duration ?? 4) || 4;
    const aqueductLimit = Number(inputs.aqueduct_supply_limit ?? 2500) || 2500;
    const priorityBias = 70;

    const priorities = Array.from({ length: fieldCount }, (_, index) => Number(farms?.[index]?.priority ?? 70 * (1 + (index % 7) * 0.06)));
    const flows = Array.from({ length: fieldCount }, (_, index) => Number(farms?.[index]?.flow ?? Math.max(10, 40 + Number(farms?.[index]?.watering_time ?? averageDuration) * 35 + (index % 5) * 12)));

    return Array.from({ length: fieldCount }, (_, index) => {
      const farm = farms?.[index];
      const fieldName = farm?.name ?? nodes[index] ?? `Field ${index + 1}`;
      const slot = scheduleVector[index] ?? coloring[fieldName] ?? -1;
      const degree = counts.get(fieldName) ?? 0;
      const priority = priorities[index];
      const flow = flows[index];

      return {
        field: fieldName,
        slot: slot >= 0 ? `Slot ${slot + 1}` : 'Deferred',
        degree,
        status: slot >= 0 ? 'Scheduled' : 'Deferred',
        priority,
        flow: modeKey === 'water_source_allocation' ? flow : undefined,
        wateringTime: Number(farm?.watering_time ?? averageDuration),
        x: typeof farm?.x === 'number' ? farm.x : undefined,
        y: typeof farm?.y === 'number' ? farm.y : undefined,
      };
    });
  }, [currentStep?.state, finalStep?.state, farms, inputs, problemId, selectedModeId]);

  const irrigationVisualization = useMemo(() => {
    if (!(problemId === 'irrigation-coloring' || problemId === 'irrigation-scheduling')) {
      return null;
    }

    const state = (currentStep?.state ?? finalStep?.state ?? {}) as Record<string, any>;
    const nodes: string[] = Array.isArray(state.nodes) ? state.nodes : [];
    const edges: Array<{ source: string; target: string }> = Array.isArray(state.edges) ? state.edges : [];
    const coloring: Record<string, number> = state.coloring ?? {};
    const scheduleVector: number[] = Array.isArray(state.schedule_assignment_vector) ? state.schedule_assignment_vector : nodes.map(node => (coloring[node] ?? -1));
    const fieldCount = nodes.length || scheduleVector.length || Number(inputs.field_count ?? 0) || 0;
    const fallbackColumns = Math.ceil(Math.sqrt(Math.max(1, fieldCount)));
    const fallbackRows = Math.ceil(Math.max(1, fieldCount) / Math.max(1, fallbackColumns));

    const derivedFarms = Array.from({ length: fieldCount }, (_, index) => {
      const farm = farms?.[index];
      const fallbackX = 0.1 + (index % fallbackColumns) / Math.max(1, fallbackColumns - 1 || 1) * 0.8;
      const fallbackY = 0.1 + Math.floor(index / fallbackColumns) / Math.max(1, fallbackRows - 1 || 1) * 0.8;
      return {
        name: farm?.name ?? nodes[index] ?? `Field ${index + 1}`,
        x: typeof farm?.x === 'number' ? farm.x : fallbackX,
        y: typeof farm?.y === 'number' ? farm.y : fallbackY,
        watering_time: Number(farm?.watering_time ?? inputs.average_duration ?? 4),
        priority: Number(farm?.priority ?? 70),
        flow: Number(farm?.flow ?? Math.max(10, 40 + Number(farm?.watering_time ?? inputs.average_duration ?? 4) * 35 + (index % 5) * 12)),
        slot: scheduleVector[index] ?? coloring[nodes[index] ?? `Field ${index + 1}`] ?? -1,
      };
    });

    const colors = ['#34d399', '#60a5fa', '#f59e0b', '#f472b6', '#a78bfa', '#22c55e', '#fb7185', '#38bdf8'];
    const canvasWidth = Math.max(1800, 240 * fallbackColumns * 2);
    const canvasHeight = Math.max(1200, 220 * fallbackRows * 2);

    return { derivedFarms, edges, colors, canvasWidth, canvasHeight };
  }, [currentStep?.state, finalStep?.state, farms, inputs, problemId]);

  const irrigationVisualizationPanel = useMemo(() => {
    if (!(problemId === 'irrigation-coloring' || problemId === 'irrigation-scheduling')) {
      return null;
    }
    if (!irrigationVisualization) {
      return null;
    }

    if (!professionalView) {
      return (
        <Box sx={{ width: '100%', p: 2 }}>
          <Typography variant="subtitle2" sx={{ mb: 1 }}>Schedule Timeline</Typography>
          {irrigationVisualization.derivedFarms.map((farm, index) => {
            const slot = farm.slot;
            const slotLabel = slot >= 0 ? `Slot ${slot + 1}` : 'Deferred';
            const fill = slot >= 0 ? irrigationVisualization.colors[slot % irrigationVisualization.colors.length] : '#64748b';
            return (
              <Box key={farm.name + index} sx={{ display: 'grid', gridTemplateColumns: '180px 120px 1fr', gap: 1, alignItems: 'center', mb: 1 }}>
                <Box>
                  <Typography variant="body2" sx={{ fontWeight: 'bold' }}>{farm.name}</Typography>
                  <Typography variant="caption" color="text.secondary">Priority {farm.priority.toFixed(0)} | Water {farm.watering_time.toFixed(1)} hrs</Typography>
                </Box>
                <Box sx={{ px: 1.5, py: 0.75, borderRadius: 1, bgcolor: fill, color: '#08111f', fontWeight: 'bold', textAlign: 'center' }}>{slotLabel}</Box>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <Box sx={{ flex: 1, height: 10, borderRadius: 999, bgcolor: 'rgba(255,255,255,0.08)', overflow: 'hidden' }}>
                    <Box sx={{ width: `${Math.max(10, Math.min(100, farm.priority))}%`, height: '100%', bgcolor: fill }} />
                  </Box>
                  <Typography variant="caption" color="text.secondary">x={farm.x.toFixed(2)} y={farm.y.toFixed(2)}</Typography>
                </Box>
              </Box>
            );
          })}
        </Box>
      );
    }

    return (
      <Box sx={{ width: '100%', height: '100%', maxHeight: '72vh', overflow: 'auto', bgcolor: '#1a1a1a', borderRadius: 2 }}>
        <svg width={irrigationVisualization.canvasWidth} height={irrigationVisualization.canvasHeight} viewBox={`0 0 ${irrigationVisualization.canvasWidth} ${irrigationVisualization.canvasHeight}`}>
          <defs>
            <linearGradient id="irrigation-bg" x1="0" x2="1" y1="0" y2="1">
              <stop offset="0%" stopColor="#2a2a2a" />
              <stop offset="100%" stopColor="#1a1a1a" />
            </linearGradient>
            <linearGradient id="field-fill" x1="0" x2="1" y1="0" y2="1">
              <stop offset="0%" stopColor="#22c55e" />
              <stop offset="100%" stopColor="#166534" />
            </linearGradient>
          </defs>
          <rect x="0" y="0" width={irrigationVisualization.canvasWidth} height={irrigationVisualization.canvasHeight} rx="20" fill="#1a1a1a" />
          {irrigationVisualization.edges.map((edge, edgeIndex) => {
            const sourceIndex = irrigationVisualization.derivedFarms.findIndex(f => f.name === edge.source);
            const targetIndex = irrigationVisualization.derivedFarms.findIndex(f => f.name === edge.target);
            if (sourceIndex < 0 || targetIndex < 0) return null;
            const source = irrigationVisualization.derivedFarms[sourceIndex];
            const target = irrigationVisualization.derivedFarms[targetIndex];
            const x1 = 40 + source.x * (irrigationVisualization.canvasWidth - 80);
            const y1 = 40 + source.y * (irrigationVisualization.canvasHeight - 80);
            const x2 = 40 + target.x * (irrigationVisualization.canvasWidth - 80);
            const y2 = 40 + target.y * (irrigationVisualization.canvasHeight - 80);
            return <line key={`edge-${edgeIndex}`} x1={x1} y1={y1} x2={x2} y2={y2} stroke="rgba(248, 113, 113, 0.75)" strokeWidth="4" strokeLinecap="round" />;
          })}
          {irrigationVisualization.derivedFarms.map((farm, index) => {
            const slot = farm.slot;
            const fill = slot >= 0 ? irrigationVisualization.colors[slot % irrigationVisualization.colors.length] : '#94a3b8';
            const x = 40 + farm.x * (irrigationVisualization.canvasWidth - 80);
            const y = 40 + farm.y * (irrigationVisualization.canvasHeight - 80);
            return (
              <g key={`farm-${index}`}>
                <circle cx={x} cy={y} r="22" fill={fill} opacity="0.95" />
                <circle cx={x} cy={y} r="8" fill="#fef3c7" opacity="0.9" />
                <text x={x + 32} y={y - 4} fill="#ffffff" fontSize="13" fontWeight="700">{farm.name}</text>
                <text x={x + 32} y={y + 14} fill="#ffffff" fontSize="11">{slot >= 0 ? `Slot ${slot + 1}` : 'Deferred'}</text>
                <text x={x + 32} y={y + 30} fill="#ffffff" fontSize="11">P {farm.priority.toFixed(0)} | W {farm.watering_time.toFixed(1)}h | F {Number(farm.flow ?? 0).toFixed(0)} GPM</text>
              </g>
            );
          })}
        </svg>
      </Box>
    );
  }, [professionalView, irrigationVisualization, problemId]);

  if (!spec) {
    return (
      <Container maxWidth="lg" sx={{ py: 4 }}>
        <Alert severity="error">Problem Not Found</Alert>
        <Button startIcon={<ArrowBackIcon />} component={Link} to="/" sx={{ mt: 2 }}>Back to Home</Button>
      </Container>
    );
  }

  if (isPumpScheduling || isAqueductBottleneck) {
    return (
      <Box sx={{ flexGrow: 1, bgcolor: 'background.default', minHeight: '100vh', pb: 5 }}>
        <TopBanner title="Problem Workspace" />
        <Container maxWidth="xl" sx={{ mt: 4 }}>
          <Paper elevation={0} sx={{ p: 2, mb: 4, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 3 }}>
              <Box>
                <Typography variant="h5" sx={{ fontWeight: 'bold', lineHeight: 1.2 }}>{spec.name}</Typography>
                <Typography variant="body2" color="text.secondary">{spec.description}</Typography>
              </Box>
            </Box>
          </Paper>

          {isAqueductBottleneck ? (
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '380px minmax(0, 1fr)' }, gap: 3, alignItems: 'start' }}>
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                <Paper elevation={0} sx={{ p: 3, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
                  <Typography variant="h5" gutterBottom sx={{ fontWeight: 'bold', color: 'primary.main', borderBottom: '2px solid', borderColor: 'primary.main', pb: 1, mb: 3 }}>Inputs</Typography>
                  <Stack spacing={2.5}>
                    {spec.inputs.map(input => renderInputField(input))}
                    <FormControlLabel control={<Checkbox checked={animationsEnabled} onChange={e => { setAnimationsEnabled(e.target.checked); setIsPlaying(false); if (!e.target.checked && steps.length > 0) setCurrentStepIndex(steps.length - 1); }} />} label="Enable Step Animations" />
                    <Button variant="contained" onClick={() => { void handleSolve(); }} disabled={isLoading} sx={{ fontWeight: 'bold', mt: 1, py: 1.2 }}>
                      {isLoading ? <><CircularProgress size={20} sx={{ mr: 1, color: 'inherit' }} />Solving...</> : 'Solve'}
                    </Button>
                  </Stack>
                </Paper>
              </Box>
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                <AqueductTopologyPanel />
                
                <Paper elevation={0} sx={{ p: 3, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '2px solid', borderColor: 'primary.main', pb: 1, mb: 3, gap: 2, flexWrap: 'wrap' }}>
                    <Box>
                      <Typography variant="h5" sx={{ fontWeight: 'bold', color: 'primary.main' }}>Outputs & Theory</Typography>
                      <Typography variant="body2" color="text.secondary">Theoretical breakdown of the Max-Flow Min-Cut algorithm.</Typography>
                    </Box>
                  </Box>
                  <Stack spacing={2.5}>
                    <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                      <Button
                        variant="outlined"
                        onClick={() => {
                          if (!steps || steps.length === 0) {
                            setPreviewDialogOpen(true);
                            return;
                          }
                          setPreviewOpen((current) => !current);
                        }}
                      >
                        Computational Theory Usage
                      </Button>
                    </Box>
                    <Collapse in={previewOpen} timeout="auto" unmountOnExit>
                      <Box sx={{ p: 2, bgcolor: 'action.hover', borderRadius: 2, border: '1px dashed', borderColor: 'divider', mt: 1 }}>
                        <Typography variant="h6" sx={{ fontWeight: 'bold', mb: 1 }}>Computational Theory Application Preview</Typography>
                        <Box sx={{ fontFamily: 'monospace', fontSize: '0.95rem', bgcolor: 'background.paper', p: 1.5, borderRadius: 1 }}>
                          <Typography variant="caption" sx={{ display: 'block', color: 'text.secondary', mb: 0.5 }}>Problem</Typography>
                          <Typography variant="body2" sx={{ mb: 1 }}>Max-Flow Min-Cut (Edmonds-Karp)</Typography>

                          <Typography variant="caption" sx={{ display: 'block', color: 'text.secondary', mb: 0.5 }}>Theoretical Mapping (Inputs)</Typography>
                          <Typography variant="body2" sx={{ mb: 1, whiteSpace: 'pre-line' }}>
                            <strong>Directed Graph</strong> = The city's water network topology{'\n'}
                            <strong>Vertices (Nodes)</strong> = Pipe junctions and intermediate pumping stations{'\n'}
                            <strong>Source Node (s)</strong> = {String(inputs.source_node || 'Reservoir')} (unlimited supply){'\n'}
                            <strong>Sink Node (t)</strong> = {String(inputs.sink_node || 'City')} (the destination){'\n'}
                            <strong>Edge Capacity (c)</strong> = The maximum GPM a specific pipe can safely carry
                          </Typography>

                          <Typography variant="caption" sx={{ display: 'block', color: 'text.secondary', mb: 0.5, mt: 2 }}>Output</Typography>
                          <Typography variant="body2" sx={{ whiteSpace: 'pre-line' }}>
                            <strong>Maximum Flow:</strong> {((finalStep?.state as any)?.max_flow ?? 0).toLocaleString()} GPM{'\n'}
                            <strong>Minimum Cut (Bottlenecks):</strong> {((finalStep?.state as any)?.min_cut_edges ?? []).length > 0 ? ((finalStep?.state as any)?.min_cut_edges).map((e: any) => `${e[0]} → ${e[1]}`).join(', ') : 'None'}
                          </Typography>
                          <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                            <strong>Director's Note:</strong> The algorithm pushes flow through augmenting paths until no more paths exist. The mathematically proven weakest links (Min-Cut) are the exact pipes the city should upgrade to increase the total water flow!
                          </Typography>
                        </Box>
                      </Box>
                    </Collapse>
                  </Stack>
                </Paper>
                
                <Dialog open={previewDialogOpen} onClose={() => setPreviewDialogOpen(false)} fullWidth maxWidth="xs">
                  <DialogTitle>Computational Theory Usage</DialogTitle>
                  <DialogContent dividers>
                    <Typography variant="body2" color="text.secondary">Run the solver first to generate reduction/encoding preview information.</Typography>
                  </DialogContent>
                  <DialogActions>
                    <Button onClick={() => setPreviewDialogOpen(false)} variant="contained">Close</Button>
                  </DialogActions>
                </Dialog>

                {steps.length > 0 && animationsEnabled && (
                  <Paper elevation={0} sx={{ p: 3, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 2 }}>
                      <Button size="small" onClick={() => setIsPlaying(!isPlaying)} variant="contained">{isPlaying ? <PauseIcon /> : <PlayArrowIcon />}</Button>
                      <Button size="small" onClick={() => { setCurrentStepIndex(0); setIsPlaying(false); }} variant="outlined"><RestartAltIcon /></Button>
                      <TextField label="Speed" type="number" value={playbackSpeed} onChange={e => setPlaybackSpeed(parseFloat(e.target.value) || 1)} slotProps={{ htmlInput: { min: 0.25, max: 4, step: 0.25 } }} size="small" sx={{ width: '100px' }} />
                      <Typography sx={{ ml: 'auto', fontWeight: 'bold' }}>Step {currentStepIndex + 1} / {steps.length}</Typography>
                    </Box>
                    <input type="range" min="0" max={steps.length - 1} value={currentStepIndex} onChange={e => { setCurrentStepIndex(parseInt(e.target.value)); setIsPlaying(false); }} style={{ width: '100%', height: '6px' }} />
                    <Box sx={{ mt: 2, p: 2, bgcolor: 'action.hover', borderRadius: 2, border: '1px dashed', borderColor: 'divider' }}>
                      <Typography sx={{ color: 'success.main', fontWeight: 'bold', fontSize: '13px' }}>{currentStep?.action || 'No step execution data'}</Typography>
                    </Box>
                  </Paper>
                )}

                <Paper elevation={0} sx={{ p: 3, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '2px solid', borderColor: 'primary.main', pb: 1, mb: 3, gap: 2, flexWrap: 'wrap' }}>
                    <Box>
                      <Typography variant="h5" sx={{ fontWeight: 'bold', color: 'primary.main' }}>Process Trace</Typography>
                    </Box>
                  </Box>
                  {processTraceRows.length > 0 ? (
                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.25 }}>
                      {processTraceRows.map((row: any, index: number) => (
                        <Box key={`aq-process-trace-${index}`} sx={{ p: 1.25, borderRadius: 1.5, bgcolor: index % 2 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(255,255,255,0.06)', border: '1px solid', borderColor: 'divider' }}>
                          <Typography variant="caption" sx={{ display: 'block', color: 'primary.main', fontWeight: 'bold' }}>
                            Step {row.Step ?? index + 1}
                          </Typography>
                          <Typography variant="body2" sx={{ color: 'text.secondary', mt: 0.5 }}>
                            {row.action || row.whatHappened || ''}
                          </Typography>
                        </Box>
                      ))}
                    </Box>
                  ) : (
                    <Typography variant="body2" color="text.secondary">Run Solve to see the step-by-step augmenting paths.</Typography>
                  )}
                </Paper>
              </Box>
            </Box>
          ) : (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
              {isPumpScheduling && pumpTopologyPanel}
              
              {isPumpScheduling && (
                <>
            <Paper elevation={0} sx={{ p: 3, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '2px solid', borderColor: 'primary.main', pb: 1, mb: 3, gap: 2, flexWrap: 'wrap' }}>
                <Box>
                  <Typography variant="h5" sx={{ fontWeight: 'bold', color: 'primary.main' }}>Outputs</Typography>
                  <Typography variant="body2" color="text.secondary">Schedule table and operational cost for the current pump plan.</Typography>
                </Box>
              </Box>

              <Stack spacing={2.5}>
                <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                  <Button variant="outlined" onClick={() => setPumpScheduleOpen((current) => !current)}>
                    {pumpScheduleOpen ? 'Hide Hourly Pump Schedule' : 'Show Hourly Pump Schedule'}
                  </Button>
                  <Button variant="outlined" onClick={() => setPumpTraceOpen((current) => !current)}>
                    {pumpTraceOpen ? 'Hide Process Trace' : 'Show Process Trace'}
                  </Button>
                  <Button
                    variant="outlined"
                    onClick={() => {
                      if (!steps || steps.length === 0) {
                        setPreviewDialogOpen(true);
                        return;
                      }
                      setPreviewOpen((current) => !current);
                    }}
                  >
                    Computational Theory Usage
                  </Button>
                </Box>

                <Collapse in={pumpScheduleOpen} timeout="auto" unmountOnExit>
                  <Box sx={{ p: 2, bgcolor: 'action.hover', borderRadius: 2, border: '1px dashed', borderColor: 'divider' }}>
                    <Typography variant="h6" sx={{ fontWeight: 'bold', mb: 1 }}>Hourly Pump Schedule</Typography>
                    {pumpScheduleMatrix.length > 0 ? (
                      <>
                        <TableContainer component={Paper} elevation={0} sx={{ borderRadius: 2, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper', maxHeight: 420, overflowX: 'auto' }}>
                        <Table size="small" stickyHeader sx={{ minWidth: 900 }}>
                          <TableHead>
                            <TableRow>
                              <TableCell>Pump</TableCell>
                              {Array.from({ length: Math.max(...pumpScheduleMatrix.map((row) => row.length), 0) }, (_, hourIndex) => (
                                <TableCell
                                  key={`pump-hour-${hourIndex}`}
                                  align="center"
                                  onClick={() => setSelectedScheduleHour(hourIndex)}
                                  sx={{ cursor: 'pointer', bgcolor: selectedScheduleHour === hourIndex ? 'action.selected' : undefined }}
                                >
                                  Hour {hourIndex + 1}
                                </TableCell>
                              ))}
                            </TableRow>
                          </TableHead>
                          <TableBody>
                            {pumpScheduleMatrix.map((row, rowIndex) => (
                              <TableRow key={`pump-row-${rowIndex}`} hover>
                                <TableCell sx={{ fontWeight: 'bold' }}>{pumpScheduleRowNames[rowIndex] ?? `Pump ${rowIndex + 1}`}</TableCell>
                                {row.map((value, hourIndex) => (
                                  <TableCell key={`pump-cell-${rowIndex}-${hourIndex}`} align="center">
                                    <Box sx={{ width: 14, height: 14, mx: 'auto', borderRadius: 0.75, bgcolor: value ? '#4caf50' : '#374151' }} />
                                  </TableCell>
                                ))}
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </TableContainer>

                      <Box sx={{ mt: 1, display: 'flex', gap: 1 }}>
                        <Button variant="outlined" onClick={() => setPumpDetailsOpen((s) => !s)}>
                          {pumpDetailsOpen ? 'Hide Water Network Details' : 'Show Water Network Details'}
                        </Button>
                        <Button variant="outlined" onClick={() => {
                          try {
                            const itemsText = pumps.map(p => `${p.name}, ${Math.max(1, Math.round(p.flowGpm))}, ${p.powerKw?.toFixed ? p.powerKw.toFixed(1) : p.powerKw}, ${p.startupCost?.toFixed ? p.startupCost.toFixed(2) : p.startupCost}`).join('\n');
                            const payload = {
                              source: 'pump-scheduling',
                              itemsText,
                              capacity: String(Math.max(1, Math.round(tankCapacity))),
                              selectedScheduleHour,
                              pumpScheduleMatrix,
                              timestamp: Date.now(),
                            };
                            sessionStorage.setItem('pump_knapsack_reduction', JSON.stringify(payload));
                            navigate('/problems/knapsack/reduction');
                          } catch (e) {
                            setError(e instanceof Error ? e.message : String(e));
                          }
                        }}>
                          Open Knapsack Reduction
                        </Button>
                      </Box>

                      <Collapse in={pumpDetailsOpen} timeout="auto" unmountOnExit>
                        <Box sx={{ mt: 2, display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, gap: 2 }}>
                          <TableContainer component={Paper} elevation={0} sx={{ borderRadius: 2, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper', maxHeight: 420, overflowX: 'auto' }}>
                            <Table size="small" stickyHeader sx={{ minWidth: 420 }}>
                              <TableHead>
                                <TableRow>
                                  <TableCell>Pump</TableCell>
                                  <TableCell align="center">Status @ Hour {selectedScheduleHour + 1}</TableCell>
                                  <TableCell align="center">Flow (GPM)</TableCell>
                                  <TableCell align="center">Power (kW)</TableCell>
                                  <TableCell align="center">Startup ($)</TableCell>
                                </TableRow>
                              </TableHead>
                              <TableBody>
                                {pumpScheduleMatrix.map((row, rowIndex) => (
                                  <TableRow key={`detail-pump-${rowIndex}`} hover>
                                    <TableCell sx={{ fontWeight: 'bold' }}>{pumpScheduleRowNames[rowIndex] ?? `Pump ${rowIndex + 1}`}</TableCell>
                                    <TableCell align="center">{row[selectedScheduleHour] ? 'On' : 'Off'}</TableCell>
                                    <TableCell align="center">{pumps[rowIndex]?.flowGpm ?? '-'}</TableCell>
                                    <TableCell align="center">{pumps[rowIndex]?.powerKw?.toFixed ? pumps[rowIndex].powerKw.toFixed(1) : pumps[rowIndex]?.powerKw ?? '-'}</TableCell>
                                    <TableCell align="center">{pumps[rowIndex]?.startupCost?.toFixed ? `$${pumps[rowIndex].startupCost.toFixed(2)}` : pumps[rowIndex]?.startupCost ?? '-'}</TableCell>
                                  </TableRow>
                                ))}
                              </TableBody>
                            </Table>
                          </TableContainer>

                          <TableContainer component={Paper} elevation={0} sx={{ borderRadius: 2, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper', maxHeight: 420, overflowX: 'auto' }}>
                            <Table size="small" stickyHeader sx={{ minWidth: 420 }}>
                              <TableHead>
                                <TableRow>
                                  <TableCell>Water Network Element</TableCell>
                                  <TableCell align="center">Value @ Hour {selectedScheduleHour + 1}</TableCell>
                                </TableRow>
                              </TableHead>
                              <TableBody>
                                <TableRow hover>
                                  <TableCell sx={{ fontWeight: 'bold' }}>Tank Level (gal)</TableCell>
                                  <TableCell align="center">{selectedScheduleTankLevel.toFixed(0)}</TableCell>
                                </TableRow>
                                <TableRow hover>
                                  <TableCell sx={{ fontWeight: 'bold' }}>Tank Capacity (gal)</TableCell>
                                  <TableCell align="center">{tankCapacity.toFixed(0)}</TableCell>
                                </TableRow>
                                <TableRow hover>
                                  <TableCell sx={{ fontWeight: 'bold' }}>Tank Emergency Minimum (gal)</TableCell>
                                  <TableCell align="center">{tank.minGallons.toFixed(0)}</TableCell>
                                </TableRow>
                                <TableRow hover>
                                  <TableCell sx={{ fontWeight: 'bold' }}>Demand</TableCell>
                                  <TableCell align="center">{selectedScheduleDemandValue.toFixed(0)}</TableCell>
                                </TableRow>
                              </TableBody>
                            </Table>
                          </TableContainer>
                        </Box>
                      </Collapse>
                      </>
                    ) : (
                      <Typography variant="body2" color="text.secondary">Run Solve to generate the hourly pump schedule.</Typography>
                    )}
                  </Box>
                </Collapse>

                <Collapse in={previewOpen} timeout="auto" unmountOnExit>
                  <Box sx={{ p: 2, bgcolor: 'action.hover', borderRadius: 2, border: '1px dashed', borderColor: 'divider', mt: 1 }}>
                    <Typography variant="h6" sx={{ fontWeight: 'bold', mb: 1 }}>Computational Theory Application Preview</Typography>
                    <Box sx={{ fontFamily: 'monospace', fontSize: '0.95rem', bgcolor: 'background.paper', p: 1.5, borderRadius: 1 }}>
                      <Typography variant="caption" sx={{ display: 'block', color: 'text.secondary', mb: 0.5 }}>Problem</Typography>
                          <Typography variant="body2" sx={{ mb: 1 }}>{localModeId === 'cost_minimization' ? 'Shortest Path' : 'Constrained Longest Path'} on a Directed Acyclic Graph (DAG)</Typography>

                      <Typography variant="caption" sx={{ display: 'block', color: 'text.secondary', mb: 0.5 }}>Theoretical Mapping (State-Space Graph)</Typography>
                      <Typography variant="body2" sx={{ mb: 1, whiteSpace: 'pre-line' }}>
                        Instead of a static list of items, the solver models the physical tank as a massive graph flowing through time.{'\n\n'}
                        <strong>Graph Vertices (Nodes):</strong> A specific state in time and volume, e.g., (H5, 12,000 gal){'\n'}
                        <strong>Graph Edges:</strong> The decision to turn a specific combination of pumps ON or OFF to move to the next hour.{'\n'}
                        <strong>Edge Weight:</strong> {localModeId === 'cost_minimization' ? 'The financial cost (electricity + startup) of that pump combination.' : 'The volume of water retained (with cost acting as a strict budget constraint).'}{'\n'}
                        <strong>Invalid Edges (Cuts):</strong> Any pump combination that causes the tank to overflow or run dry is removed from the graph.{'\n'}
                        <strong>Source Node:</strong> (Start, {tank.initialGallons.toLocaleString()} gal){'\n'}
                        <strong>Sink Nodes:</strong> Any valid volume node at the end of Hour 23.
                      </Typography>

                      <Typography variant="caption" sx={{ display: 'block', color: 'text.secondary', mb: 0.5, mt: 2 }}>Data (Graph Dimensions)</Typography>
                      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1, mb: 1.5 }}>
                        <Box sx={{ p: 1.5, border: '1px solid', borderColor: 'divider', borderRadius: 1, bgcolor: 'rgba(255, 255, 255, 0.03)' }}>
                          <Typography variant="body2" sx={{ fontWeight: 'bold', color: 'primary.main' }}>DAG Size</Typography>
                          <Box sx={{ display: 'flex', gap: 3, mt: 0.5 }}>
                            <Typography variant="caption" sx={{ color: 'text.secondary' }}><strong>Stages:</strong> 24 hours</Typography>
                            <Typography variant="caption" sx={{ color: 'text.secondary' }}><strong>States per Stage:</strong> ~100 volume bins</Typography>
                            <Typography variant="caption" sx={{ color: 'text.secondary' }}><strong>Edges per State:</strong> {Math.pow(2, pumps.length)} pump combinations</Typography>
                          </Box>
                        </Box>
                      </Box>

                        <Typography variant="caption" sx={{ display: 'block', color: 'text.secondary', mb: 0.5, mt: 2 }}>Conceptual {localModeId === 'cost_minimization' ? 'Shortest' : 'Constrained Longest'} Path Search</Typography>
                      <Box sx={{ p: 1.5, bgcolor: '#0b1220', borderRadius: 1, border: '1px solid', borderColor: 'divider', overflowX: 'auto', mb: 1.5 }}>
                        <svg viewBox="0 0 1000 240" width="1000" height="240" style={{ display: 'block' }}>
                          <text x="0" y="24" fill="#64748b" fontSize="10">100%</text>
                          <text x="0" y="224" fill="#64748b" fontSize="10">0%</text>
                          
                          {Array.from({ length: 25 }).map((_, h) => {
                            const cx = 30 + h * 38;
                            return (
                              <g key={`grid-col-${h}`}>
                                <line x1={cx} y1="20" x2={cx} y2="220" stroke="#1e293b" strokeWidth="1" strokeDasharray="2 2" />
                                {Array.from({ length: 6 }).map((_, v) => (
                                  <circle key={`grid-dot-${h}-${v}`} cx={cx} cy={20 + v * 40} r="2" fill="#334155" />
                                ))}
                              </g>
                            );
                          })}

                          {Array.from({ length: 24 }).map((_, h) => {
                            const cx = 30 + h * 38 + 19;
                            let label = "";
                            if (h % 4 === 0 || h === 23) label = `H${h}`;
                            return label ? <text key={`grid-label-${h}`} x={cx} y="238" fill="#64748b" fontSize="10" textAnchor="middle">{label}</text> : null;
                          })}

                          {(() => {
                            const stTraj = Array.isArray(finalMetrics?.simulated_storage_trajectory) ? finalMetrics.simulated_storage_trajectory.map((v: any) => Number(v) || 0) : [];
                            const getVolY = (vGal: number) => 20 + (1 - Math.max(0, Math.min(1, vGal / (tankCapacity || 1)))) * 200;
                            
                            return (
                              <>
                                {pumpAnimationsEnabled && pumpAnimationHour < 24 && (
                                  <rect x={30 + pumpAnimationHour * 38} y="20" width="38" height="200" fill="#ffeb3b" opacity="0.08" />
                                )}
                                {stTraj.map((vol: number, h: number) => {
                                  if (h >= 24) return null;
                                  if (pumpAnimationsEnabled && h > pumpAnimationHour) return null;
                                  const cx = 30 + h * 38;
                                  const cy = getVolY(vol);
                                  const nextX = 30 + (h + 1) * 38;
                                  const alt1 = Math.min(tankCapacity, vol + tankCapacity * 0.15);
                                  const alt2 = Math.max(0, vol - tankCapacity * 0.12);
                                  const actualNext = stTraj[h+1];
                                  return (
                                    <g key={`branches-${h}`}>
                                      {actualNext !== undefined && Math.abs(alt1 - actualNext) > tankCapacity * 0.05 && <line x1={cx} y1={cy} x2={nextX} y2={getVolY(alt1)} stroke="#f44336" strokeWidth="1.5" opacity="0.35" strokeDasharray="4 3" />}
                                      {actualNext !== undefined && Math.abs(alt2 - actualNext) > tankCapacity * 0.05 && <line x1={cx} y1={cy} x2={nextX} y2={getVolY(alt2)} stroke="#f44336" strokeWidth="1.5" opacity="0.35" strokeDasharray="4 3" />}
                                    </g>
                                  );
                                })}
                                {stTraj.map((vol: number, h: number) => {
                                  if (h === 0) return null;
                                  if (pumpAnimationsEnabled && h > pumpAnimationHour + 1) return null;
                                  const isActive = pumpAnimationsEnabled && h === pumpAnimationHour + 1;
                                  return <line key={`optimal-path-${h}`} x1={30 + (h - 1) * 38} y1={getVolY(stTraj[h - 1])} x2={30 + h * 38} y2={getVolY(vol)} stroke={isActive ? "#ffeb3b" : "#4caf50"} strokeWidth={isActive ? "4" : "3"} style={{ transition: 'all 0.3s ease' }} />
                                })}
                                {stTraj.map((vol: number, h: number) => {
                                  if (pumpAnimationsEnabled && h > pumpAnimationHour + 1) return null;
                                  const isNext = pumpAnimationsEnabled && h === pumpAnimationHour + 1;
                                  const isCurrent = pumpAnimationsEnabled && h === pumpAnimationHour;
                                  return <circle key={`optimal-node-${h}`} cx={30 + h * 38} cy={getVolY(vol)} r={isNext || isCurrent ? "6" : "4"} fill={isNext ? "#ffeb3b" : isCurrent ? "#2196f3" : "#ffeb3b"} stroke={isNext ? "#ff9800" : isCurrent ? "#90caf9" : "#000"} strokeWidth={isNext || isCurrent ? "2.5" : "1.5"} style={{ transition: 'all 0.3s ease' }} />
                                })}
                              </>
                            );
                          })()}
                        </svg>
                      </Box>

                      {pumpAnimationsEnabled && (
                        <Box sx={{ display: 'flex', gap: 3, mb: 1.5, px: 1, flexWrap: 'wrap' }}>
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                            <Box sx={{ width: 12, height: 12, borderRadius: '50%', bgcolor: '#2196f3', border: '2px solid #90caf9' }} />
                            <Typography variant="caption" color="text.secondary">Current tank status</Typography>
                          </Box>
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                            <Box sx={{ width: 12, height: 12, borderRadius: '50%', bgcolor: '#ffeb3b', border: '2px solid #ff9800' }} />
                            <Typography variant="caption" color="text.secondary">Next tank status</Typography>
                          </Box>
                        </Box>
                      )}

                      <Typography variant="caption" sx={{ display: 'block', color: 'text.secondary', mt: 2, mb: 0.5 }}>Output</Typography>
                      <Typography variant="body2" sx={{ whiteSpace: 'pre-line' }}>
                          <strong>Optimal Path Found:</strong> {localModeId === 'cost_minimization' ? `Total operating cost $${Number(finalMetrics?.energy_cost_total ?? 0).toFixed(2)}` : `Maximized resilience storage for $${Number(finalMetrics?.energy_cost_total ?? 0).toFixed(2)}`}.{'\n'}
                      </Typography>
                      <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                        <strong>Director's Note:</strong> By treating the tank's volume as a persistent state, dynamic programming (like Dijkstra's algorithm for time) perfectly solves this NP-Hard scheduling challenge without overshooting or violating physics constraints!
                      </Typography>
                    </Box>
                  </Box>
                </Collapse>

                <Box sx={{ p: 2, bgcolor: 'action.selected', borderRadius: 2, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2, flexWrap: 'wrap' }}>
                  <Typography variant="body2" color="text.secondary" sx={{ fontWeight: '500' }}>Calculated Total Operational Cost</Typography>
                  <Typography variant="h6" sx={{ color: '#4caf50', fontWeight: 'bold' }}>${pumpOperationalCost.toFixed(2)}</Typography>
                </Box>
              </Stack>
            </Paper>

            <Dialog open={Boolean(error)} onClose={() => setError(null)} fullWidth maxWidth="sm">
              <DialogTitle>Unable to Solve</DialogTitle>
              <DialogContent dividers>
                <Typography variant="body2" color="text.secondary">
                  The provided inputs are invalid or do not admit a feasible solution for the selected mode.
                </Typography>
                <Alert severity="error" sx={{ mt: 2 }}>
                  {error}
                </Alert>
              </DialogContent>
              <DialogActions>
                <Button onClick={() => setError(null)} variant="contained">Close</Button>
              </DialogActions>
            </Dialog>

            <Dialog open={previewDialogOpen} onClose={() => setPreviewDialogOpen(false)} fullWidth maxWidth="xs">
              <DialogTitle>Computational Theory Usage</DialogTitle>
              <DialogContent dividers>
                <Typography variant="body2" color="text.secondary">Run the solver first to generate reduction/encoding preview information.</Typography>
              </DialogContent>
              <DialogActions>
                <Button onClick={() => setPreviewDialogOpen(false)} variant="contained">Close</Button>
              </DialogActions>
            </Dialog>

            <Collapse in={pumpTraceOpen} timeout="auto" unmountOnExit>
              <Paper elevation={0} sx={{ p: 3, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
                <Typography variant="h5" sx={{ fontWeight: 'bold', color: 'primary.main', borderBottom: '2px solid', borderColor: 'primary.main', pb: 1, mb: 3 }}>Process Trace</Typography>
                {processTraceRows.length > 0 ? (
                  <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.25 }}>
                    {processTraceRows.map((row: any, index: number) => (
                      <Box key={`pump-process-trace-${index}`} sx={{ p: 1.25, borderRadius: 1.5, bgcolor: index % 2 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(255,255,255,0.06)', border: '1px solid', borderColor: 'divider' }}>
                        <Typography variant="caption" sx={{ display: 'block', color: 'primary.main', fontWeight: 'bold' }}>
                          Step {row.Step ?? index + 1} | {row.Stage ?? 'Stage'}
                        </Typography>
                        <Typography variant="body2" sx={{ color: 'text.primary', fontWeight: 'bold' }}>
                          {row.Algorithm ?? 'Algorithm'}
                        </Typography>
                        <Typography variant="body2" sx={{ color: 'text.secondary', mt: 0.5 }}>
                          {row['What Happened'] ?? row.whatHappened ?? ''}
                          {row['Reduction Mapping'] && (
                            <Box sx={{ mt: 1, bgcolor: 'rgba(0,0,0,0.02)', p: 1, borderRadius: 1 }}>
                              <Typography variant="caption" sx={{ fontFamily: 'monospace', color: 'text.secondary' }}>{row['Reduction Mapping']}</Typography>
                            </Box>
                          )}
                        </Typography>
                      </Box>
                    ))}
                  </Box>
                ) : (
                  <Typography variant="body2" color="text.secondary">Run Solve to see the step-by-step process trace.</Typography>
                )}
              </Paper>
            </Collapse>
                </>
              )}
            </Box>
          )}
        </Container>
      </Box>
    );
  }

  return (
    <Box sx={{ flexGrow: 1, bgcolor: 'background.default', minHeight: '100vh', pb: 5 }}>
      <TopBanner title="Problem Workspace" />
      <Container maxWidth="xl" sx={{ mt: 4 }}>
        <Paper elevation={0} sx={{ p: 2, mb: 4, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 3 }}>
            <Box>
              <Typography variant="h5" sx={{ fontWeight: 'bold', lineHeight: 1.2 }}>{spec.name}</Typography>
              <Typography variant="body2" color="text.secondary">{spec.description}</Typography>
            </Box>
          </Box>
        </Paper>

        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '380px minmax(0, 1fr)' }, gap: 3, alignItems: 'start' }}>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
            <Paper elevation={0} sx={{ p: 3, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
              <Typography variant="h5" gutterBottom sx={{ fontWeight: 'bold', color: 'primary.main', borderBottom: '2px solid', borderColor: 'primary.main', pb: 1, mb: 3 }}>Inputs</Typography>
              <Stack spacing={2.5}>
                {modeEntries.length > 0 ? (
                  <>
                    <Paper elevation={0} sx={{ p: 2, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
                      <Typography variant="h6" color="primary.main" sx={{ fontWeight: 'bold', mb: 1 }}>Mode</Typography>
                      <FormControl fullWidth size="small">
                        <InputLabel>Select Mode</InputLabel>
                        <Select value={selectedModeId} label="Select Mode" onChange={e => setSelectedModeId(String(e.target.value))}>
                          {modeEntries.map(([key, mode]) => (
                            <MenuItem key={key} value={key}>{mode.label}</MenuItem>
                          ))}
                        </Select>
                      </FormControl>
                      {selectedMode?.description && (
                        <Typography variant="body2" color="text.secondary" sx={{ mt: 1.5 }}>{selectedMode.description}</Typography>
                      )}
                    </Paper>
                    {visibleVariables.map(renderModeVariable)}

                    {/* Advanced customization + per-farm settings for irrigation problems */}
                    {(problemId === 'irrigation-coloring' || problemId === 'irrigation-scheduling') && (
                      <>
                        <Paper elevation={0} sx={{ p: 2, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
                          <Typography variant="h6" color="primary.main" sx={{ fontWeight: 'bold', mb: 1 }}>Advanced Customization</Typography>
                          <Stack spacing={1}>
                            <input id="gw-demand-file" type="file" accept=".csv,text/csv" onChange={(e:any) => setDemandFile(e.target.files && e.target.files[0] ? e.target.files[0] : null)} />
                            <Typography variant="caption" color="text.secondary">Upload per-field demand CSV: one numeric demand per line, in farm order.</Typography>
                            <input id="gw-conflict-file" type="file" accept=".csv,text/csv" onChange={(e:any) => setConflictFile(e.target.files && e.target.files[0] ? e.target.files[0] : null)} />
                            <Typography variant="caption" color="text.secondary">Upload conflict matrix CSV: one row per farm, with comma-separated 0/1 entries per farm.</Typography>
                            <Divider />
                            <TextField label="Slot length (hrs)" type="number" value={String(inputs.slot_length_hours ?? inputs.slotLengthHours ?? 1)} onChange={(e) => handleInputChange('slot_length_hours', Number(e.target.value || 1))} size="small" />
                            <TextField label="Horizon (hrs)" type="number" value={String(inputs.time_horizon_hours ?? inputs.timeHorizonHours ?? 24)} onChange={(e) => handleInputChange('time_horizon_hours', Number(e.target.value || 24))} size="small" />
                            <TextField label="Solver timeout (ms)" type="number" value={String(inputs.timeout_ms ?? inputs.timeoutMs ?? 10000)} onChange={(e) => handleInputChange('timeout_ms', Number(e.target.value || 10000))} size="small" />
                          </Stack>
                        </Paper>

                        <Paper elevation={0} sx={{ p: 2, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
                          <Typography variant="h6" color="primary.main" sx={{ fontWeight: 'bold', mb: 1 }}>Per‑Farm Settings</Typography>
                          <Typography variant="caption" color="text.secondary" sx={{ mb: 1 }}>Customize name, watering time (hrs), flow (GPM), priority, and position (x,y in 0..1)</Typography>
                          <Stack spacing={1} sx={{ maxHeight: 320, overflow: 'auto', pr: 1 }}>
                            {Array.from({ length: Number(inputs.field_count ?? 16) }, (_, i) => {
                              const farm = farms?.[i];
                              const fallbackFlow = Math.max(10, 40 + Number(farm?.watering_time ?? inputs.average_duration ?? 4) * 35 + (i % 5) * 12);
                              return (
                                <Box key={`farm-gw-${i}`} sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                                  <TextField label="Name" value={farm?.name ?? `Field ${i + 1}`} onChange={(e) => { const v = e.target.value; setFarms((prev) => { const c = (prev ?? []).slice(); c[i] = { ...(c[i] ?? {} as Farm), name: v } as Farm; return c; }); }} size="small" sx={{ width: 160 }} />
                                  <TextField label="Watering (hrs)" type="number" value={String(farm?.watering_time ?? inputs.average_duration ?? 4)} onChange={(e) => { const v = Number(e.target.value || 0); setFarms((prev) => { const c = (prev ?? []).slice(); c[i] = { ...(c[i] ?? {} as Farm), watering_time: v } as Farm; return c; }); }} size="small" sx={{ width: 120 }} />
                                  <TextField label="Priority" type="number" value={String(farm?.priority ?? 70)} onChange={(e) => { const v = Number(e.target.value || 0); setFarms((prev) => { const c = (prev ?? []).slice(); c[i] = { ...(c[i] ?? {} as Farm), priority: v } as Farm; return c; }); }} size="small" sx={{ width: 100 }} />
                                  <TextField label="Flow (GPM)" type="number" value={String(farm?.flow ?? fallbackFlow)} onChange={(e) => { const v = Number(e.target.value || 0); setFarms((prev) => { const c = (prev ?? []).slice(); c[i] = { ...(c[i] ?? {} as Farm), flow: v } as Farm; return c; }); }} size="small" sx={{ width: 120 }} />
                                  <TextField label="X" type="number" value={String(farm?.x ?? 0)} onChange={(e) => { const v = Number(e.target.value || 0); setFarms((prev) => { const c = (prev ?? []).slice(); c[i] = { ...(c[i] ?? {} as Farm), x: v } as Farm; return c; }); }} size="small" sx={{ width: 80 }} />
                                  <TextField label="Y" type="number" value={String(farm?.y ?? 0)} onChange={(e) => { const v = Number(e.target.value || 0); setFarms((prev) => { const c = (prev ?? []).slice(); c[i] = { ...(c[i] ?? {} as Farm), y: v } as Farm; return c; }); }} size="small" sx={{ width: 80 }} />
                                </Box>
                              );
                            })}
                          </Stack>
                        </Paper>
                      </>
                    )}
                  </>
                ) : (
                  spec.inputs.map(input => renderInputField(input))
                )}
                {problemId !== 'pump-scheduling' && problemId !== 'aqueduct-bottleneck' && (
                  <>
                    <FormControlLabel control={<Checkbox checked={animationsEnabled} onChange={e => { setAnimationsEnabled(e.target.checked); setIsPlaying(false); if (!e.target.checked && steps.length > 0) setCurrentStepIndex(steps.length - 1); }} />} label="Enable Step Animations" />
                    <FormControlLabel control={<Checkbox checked={transformationsEnabled} onChange={e => { setTransformationsEnabled(e.target.checked); if (!e.target.checked) setTransformationFrames([]); }} disabled={!availableTransformations.length} />} label="Enable reductions / conversions" />
                    <FormControlLabel control={<Switch checked={professionalView} onChange={e => setProfessionalView(e.target.checked)} />} label="Graphical view" />
                    <Button variant="contained" onClick={() => { void handleSolve(); }} disabled={isLoading} sx={{ fontWeight: 'bold', mt: 1, py: 1.2 }}>
                      {isLoading ? <><CircularProgress size={20} sx={{ mr: 1, color: 'inherit' }} />Solving...</> : 'Solve'}
                    </Button>
                  </>
                )}
              </Stack>
            </Paper>

            {steps.length > 0 && (
              <Paper elevation={0} sx={{ p: 3, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '2px solid', borderColor: 'primary.main', pb: 1, mb: 3 }}>
                  <Typography variant="h5" sx={{ fontWeight: 'bold', color: 'primary.main' }}>Outputs</Typography>
                  {(['dfa', 'nfa', 'regex', 'dpda', 'npda'].includes(problemId || '')) && (
                    <Box sx={{ px: 2, py: 0.5, borderRadius: 1.5, bgcolor: isAutomatonAccepted ? 'rgba(76, 175, 80, 0.1)' : 'rgba(244, 67, 54, 0.1)', border: '1px solid', borderColor: isAutomatonAccepted ? '#4caf50' : '#f44336' }}>
                      <Typography variant="caption" color={isAutomatonAccepted ? "#4caf50" : "#f44336"} sx={{ fontWeight: 'bold', textTransform: 'uppercase' }}>{isAutomatonAccepted ? "ACCEPTED" : "REJECTED"}</Typography>
                    </Box>
                  )}
                </Box>
                {(['dfa', 'nfa', 'regex', 'dpda', 'npda'].includes(problemId || '')) ? (
                  <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, fontFamily: 'monospace', fontSize: '0.85rem', bgcolor: 'action.hover', p: 2, borderRadius: 2, border: '1px dashed', borderColor: 'divider' }}>
                    <Box><Typography variant="body2" component="span" sx={{ fontWeight: 'bold' }}>Input: </Typography><Typography variant="body2" component="span" sx={{ color: 'primary.main', fontWeight: 'bold' }}>{String(inputs["inputString"] || 'ε')}</Typography></Box>
                    <Box><Typography variant="body2" sx={{ fontWeight: 'bold', mb: 0.5 }}>Trace:</Typography>
                      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.75, maxHeight: 220, overflow: 'auto', pr: 1 }}>
                        {traceEntries.map((t, i) => <Typography key={`trace-${i}`} variant="body2" sx={{ color: 'text.secondary' }}>{t}</Typography>)}
                      </Box>
                    </Box>
                    {(['dpda', 'npda'].includes(problemId || '')) ? (
                      <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 2 }}>
                        <Box><Typography variant="body2" sx={{ fontWeight: 'bold', color: '#4caf50' }}>Accept Paths</Typography>
                          {pushdownBranchEntries.accept.map(([branchKey, pathArray]) => <Typography key={`acc-${branchKey}`} variant="body2" sx={{ color: '#4caf50', pl: 1 }}>{pathArray.join(' -> ')}</Typography>)}
                        </Box>
                        <Box><Typography variant="body2" sx={{ fontWeight: 'bold', color: '#f44336' }}>Reject Paths</Typography>
                          {pushdownBranchEntries.reject.map(([branchKey, pathArray]) => <Typography key={`rej-${branchKey}`} variant="body2" sx={{ color: '#f44336', pl: 1 }}>{pathArray.join(' -> ')}</Typography>)}
                        </Box>
                      </Box>
                    ) : (
                      <Box><Typography variant="body2" sx={{ fontWeight: 'bold', mb: 0.5 }}>Result:</Typography>
                        <Typography variant="body2" sx={{ color: isAutomatonAccepted ? '#4caf50' : '#f44336', fontWeight: 'bold' }}>{isAutomatonAccepted ? 'ACCEPTED' : 'REJECTED'}</Typography>
                      </Box>
                    )}
                  </Box>
                ) : (
                  <Stack spacing={1.5}>
                    {/* show Calculated Total Operational Cost above the trace when available */}
                    {finalMetrics?.energy_cost_total !== undefined && (
                      <Box sx={{ mb: 1, p: 1.5, bgcolor: 'action.selected', borderRadius: 2, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <Typography variant="body2" color="text.secondary" sx={{ fontWeight: '500' }}>Calculated Total Operational Cost</Typography>
                        <Typography variant="h6" sx={{ color: '#4caf50', fontWeight: 'bold' }}>${(finalMetrics?.energy_cost_total ?? 0).toFixed(2)}</Typography>
                      </Box>
                    )}

                    {processTraceRows.length > 0 && (
                      <Box sx={{ p: 2, bgcolor: 'action.hover', borderRadius: 2, border: '1px dashed', borderColor: 'divider' }}>
                        <Typography variant="body2" sx={{ fontWeight: 'bold', mb: 1 }}>Process Trace</Typography>
                        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                          {processTraceRows.map((row: any, index: number) => (
                            <Box key={`process-trace-${index}`} sx={{ p: 1.25, borderRadius: 1.5, bgcolor: index % 2 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(255,255,255,0.06)', border: '1px solid', borderColor: 'divider' }}>
                              <Typography variant="caption" sx={{ display: 'block', color: 'primary.main', fontWeight: 'bold' }}>
                                Step {row.Step ?? index + 1} | {row.Stage ?? 'Stage'}
                              </Typography>
                              <Typography variant="body2" sx={{ color: 'text.primary', fontWeight: 'bold' }}>
                                {row.Algorithm ?? 'Algorithm'}
                              </Typography>
                              <Typography variant="body2" sx={{ color: 'text.secondary', mt: 0.5 }}>
                                {row['What Happened'] ?? row.whatHappened ?? ''}
                                {row['Reduction Mapping'] && (
                                  <Box sx={{ mt: 1, bgcolor: 'rgba(0,0,0,0.02)', p: 1, borderRadius: 1 }}>
                                    <Typography variant="caption" sx={{ fontFamily: 'monospace', color: 'text.secondary' }}>{row['Reduction Mapping']}</Typography>
                                  </Box>
                                )}
                              </Typography>
                            </Box>
                          ))}
                        </Box>
                      </Box>
                    )}
                    {selectedOutputDefinitions.length > 0 ? (() => {
                      // hide large visualization-only outputs from the compact Outputs list
                      const hiddenKeys = new Set(['maximized_yield_matrix', 'simulated_storage_trajectory', 'energy_cost_total']);
                      // additionally hide schedule/tank profile for pump-scheduling cost_minimization
                      if (problemId === 'pump-scheduling' && selectedModeId === 'cost_minimization') {
                        hiddenKeys.add('pump_schedule_matrix');
                        hiddenKeys.add('tank_elevation_profile');
                      }
                      return selectedOutputDefinitions
                        .filter(metric => !hiddenKeys.has(metric.key))
                        .map(metric => {
                          const value = finalMetrics[metric.key];
                          let displayValue: string;
                          if (value === undefined || value === null) {
                            displayValue = '—';
                          } else if (metric.unit === '$') {
                            const num = typeof value === 'number' ? value : Number(String(value)) || 0;
                            displayValue = `$${num.toFixed(2)}`;
                          } else if (typeof value === 'object') {
                            displayValue = JSON.stringify(value);
                          } else {
                            displayValue = String(value) + (metric.unit ? ` ${metric.unit}` : '');
                          }
                          return (
                            <Box key={metric.key} sx={{ display: 'flex', justifyContent: 'space-between', p: 1.5, bgcolor: 'action.hover', borderRadius: 2 }}>
                              <Typography variant="body2" color="text.secondary" sx={{ fontWeight: '500' }}>{metric.label}</Typography>
                              <Typography variant="body2" sx={{ fontWeight: 'bold' }}>{displayValue}</Typography>
                            </Box>
                          );
                        });
                    })() : (() => {
                      const hiddenKeys = new Set(['maximized_yield_matrix', 'simulated_storage_trajectory', 'energy_cost_total']);
                      return Object.entries(finalStep?.metrics || {})
                        .filter(([key]) => !hiddenKeys.has(key))
                        .map(([key, value]) => (
                          <Box key={key} sx={{ display: 'flex', justifyContent: 'space-between', p: 1.5, bgcolor: 'action.hover', borderRadius: 2 }}>
                            <Typography variant="body2" color="text.secondary" sx={{ textTransform: 'capitalize', fontWeight: '500' }}>{key.replace(/_/g, ' ')}</Typography>
                            <Typography variant="body2" sx={{ fontWeight: 'bold' }}>{typeof value === 'object' ? JSON.stringify(value) : String(value)}</Typography>
                          </Box>
                        ));
                    })()}
                    {steps.length > 0 && problemId !== 'pump-scheduling' && (
                      <Box sx={{ mt: 1, p: 2, bgcolor: 'action.hover', borderRadius: 2, border: '1px dashed', borderColor: 'divider' }}>
                        <Typography variant="body2" sx={{ fontWeight: 'bold', mb: 1 }}>Step Trace</Typography>
                        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.75, maxHeight: 240, overflow: 'auto', pr: 1 }}>
                          {steps.map((step, index) => {
                            const isActive = index === activeStepFrameIndex;
                            return (
                              <Box
                                key={`step-list-${index}`}
                                sx={{
                                  p: 1,
                                  borderRadius: 1.5,
                                  bgcolor: isActive ? 'rgba(255, 152, 0, 0.14)' : 'transparent',
                                  border: isActive ? '1px solid rgba(255, 152, 0, 0.5)' : '1px solid transparent',
                                }}
                              >
                                <Typography variant="caption" sx={{ display: 'block', color: isActive ? 'primary.main' : 'text.secondary', fontWeight: 'bold' }}>
                                  Step {index + 1}
                                </Typography>
                                <Typography variant="body2" sx={{ color: isActive ? 'text.primary' : 'text.secondary' }}>
                                  {step.action || 'Unnamed step'}
                                </Typography>
                              </Box>
                            );
                          })}
                        </Box>
                      </Box>
                    )}
                  </Stack>
                )}
              </Paper>
            )}
          </Box>

          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
            {problemId === 'pump-scheduling' && pumpTopologyPanel}

            <Paper elevation={0} sx={{ p: 3, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper', minHeight: '480px', display: 'flex', flexDirection: 'column' }}>
              <Typography variant="h5" gutterBottom sx={{ fontWeight: 'bold', color: 'primary.main', borderBottom: '2px solid', borderColor: 'primary.main', pb: 1, mb: 3 }}>Interactive Visualization</Typography>
              <Box sx={{ flexGrow: 1, border: '2px dashed', borderColor: 'divider', borderRadius: 2, display: 'flex', alignItems: 'flex-start', justifyContent: 'flex-start', maxHeight: '72vh', overflow: 'auto' }}>
                {error ? <Alert severity="error">{error}</Alert> : steps.length === 0 ? <Typography color="text.secondary">Run solver to view visualization</Typography> : (
                  (problemId === 'irrigation-coloring' || problemId === 'irrigation-scheduling') && irrigationVisualizationPanel
                    ? irrigationVisualizationPanel
                    : CanvasComponent && <Suspense fallback={<CircularProgress />}><Box sx={{ width: '100%', height: '100%' }}><CanvasComponent stepFrame={currentStep} problemId={problemId || ''} width="100%" height="100%" animationsEnabled={animationsEnabled} steps={steps} currentStepIndex={activeStepFrameIndex} /></Box></Suspense>
                )}
              </Box>
              {(problemId === 'irrigation-coloring' || problemId === 'irrigation-scheduling') && irrigationTableRows.length > 0 && (
                <Box sx={{ mt: 3 }}>
                  <Typography variant="h6" sx={{ fontWeight: 'bold', color: 'primary.main', mb: 1.5 }}>Field Details</Typography>
                  <TableContainer component={Paper} elevation={0} sx={{ borderRadius: 2, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper', maxHeight: 360 }}>
                    <Table size="small" stickyHeader>
                      <TableHead>
                        <TableRow>
                          <TableCell>Field</TableCell>
                          <TableCell>Slot</TableCell>
                          <TableCell align="right">Conflict Degree</TableCell>
                          <TableCell align="right">Watering (hrs)</TableCell>
                          <TableCell align="right">Priority</TableCell>
                          <TableCell align="right">X</TableCell>
                          <TableCell align="right">Y</TableCell>
                          {(selectedModeId === 'water_source_allocation') ? <><TableCell align="right">Flow (GPM)</TableCell></> : null}
                          <TableCell>Status</TableCell>
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {irrigationTableRows.map((row) => (
                          <TableRow key={row.field} hover>
                            <TableCell>{row.field}</TableCell>
                            <TableCell>{row.slot}</TableCell>
                            <TableCell align="right">{row.degree}</TableCell>
                            <TableCell align="right">{row.wateringTime?.toFixed(1) ?? '—'}</TableCell>
                            <TableCell align="right">{row.priority?.toFixed(0) ?? '—'}</TableCell>
                            <TableCell align="right">{row.x?.toFixed(2) ?? '—'}</TableCell>
                            <TableCell align="right">{row.y?.toFixed(2) ?? '—'}</TableCell>
                            {selectedModeId === 'water_source_allocation' ? <TableCell align="right">{row.flow?.toFixed(0) ?? '—'}</TableCell> : null}
                            <TableCell>{row.status}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </TableContainer>
                </Box>
              )}
            </Paper>

            {transformationsEnabled && transformationFrames.length > 0 && selectedTransformationTargetSpec && TransformationCanvasComponent && (
              <Paper elevation={0} sx={{ p: 3, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper', minHeight: '420px', display: 'flex', flexDirection: 'column' }}>
                <Typography variant="h5" gutterBottom sx={{ fontWeight: 'bold', color: 'primary.main', borderBottom: '2px solid', borderColor: 'primary.main', pb: 1, mb: 3 }}>Reduction Visualization</Typography>
                <Box sx={{ flexGrow: 1, border: '2px dashed', borderColor: 'divider', borderRadius: 2, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Suspense fallback={<CircularProgress />}>
                    <Box sx={{ width: '100%', height: '100%' }}>
                      <TransformationCanvasComponent
                        stepFrame={activeTransformationStep}
                        problemId={selectedTransformationTargetSpec.id}
                        width="100%"
                        height="100%"
                        animationsEnabled={false}
                        steps={transformationFrames}
                        currentStepIndex={Math.max(0, transformationFrames.length - 1)}
                      />
                    </Box>
                  </Suspense>
                </Box>
                <Box sx={{ mt: 2, p: 2, bgcolor: 'action.hover', borderRadius: 2, border: '1px dashed', borderColor: 'divider' }}>
                  <Typography sx={{ color: 'success.main', fontWeight: 'bold', fontSize: '13px' }}>{activeTransformationStep?.action || 'No reduction step data'}</Typography>
                </Box>
              </Paper>
            )}

            {steps.length > 0 && animationsEnabled && (
              <Paper elevation={0} sx={{ p: 3, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 2 }}>
                  <Button size="small" onClick={() => setIsPlaying(!isPlaying)} variant="contained">{isPlaying ? <PauseIcon /> : <PlayArrowIcon />}</Button>
                  <Button size="small" onClick={() => { setCurrentStepIndex(0); setIsPlaying(false); }} variant="outlined"><RestartAltIcon /></Button>
                  <TextField label="Speed" type="number" value={playbackSpeed} onChange={e => setPlaybackSpeed(parseFloat(e.target.value) || 1)} slotProps={{ htmlInput: { min: 0.25, max: 4, step: 0.25 } }} size="small" sx={{ width: '100px' }} />
                  <Typography sx={{ ml: 'auto', fontWeight: 'bold' }}>Step {currentStepIndex + 1} / {steps.length}</Typography>
                </Box>
                <input type="range" min="0" max={steps.length - 1} value={currentStepIndex} onChange={e => { setCurrentStepIndex(parseInt(e.target.value)); setIsPlaying(false); }} style={{ width: '100%', height: '6px' }} />
                <Box sx={{ mt: 2, p: 2, bgcolor: 'action.hover', borderRadius: 2, border: '1px dashed', borderColor: 'divider' }}>
                  <Typography sx={{ color: 'success.main', fontWeight: 'bold', fontSize: '13px' }}>{currentStep?.action || 'No step execution data'}</Typography>
                </Box>
              </Paper>
            )}

            {transformationsEnabled && availableTransformations.length > 0 && (
              <Paper elevation={0} sx={{ p: 3, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
                <Typography variant="h5" sx={{ fontWeight: 'bold', color: 'primary.main', borderBottom: '2px solid', borderColor: 'primary.main', pb: 1, mb: 1.5 }}>Reductions & Conversions</Typography>
                <FormControl size="small" fullWidth><InputLabel>Choose target transformation</InputLabel><Select value={selectedTransformation?.id ?? ''} onChange={e => setSelectedTransformationId(String(e.target.value))}>{availableTransformations.map(t => <MenuItem key={t.id} value={t.id}>{t.label}</MenuItem>)}</Select></FormControl>
                <Button variant="outlined" onClick={handleExecuteTransformation} disabled={isTransformationLoading || !selectedTransformation} sx={{ fontWeight: 'bold', mt: 2 }}>{isTransformationLoading ? 'Running...' : 'Execute'}</Button>
              </Paper>
            )}
          </Box>
        </Box>
      </Container>
    </Box>
  );
};

export default GenericProblemWorkspace;
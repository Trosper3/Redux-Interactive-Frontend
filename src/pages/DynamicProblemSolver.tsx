import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { Typography, Container, Box, Paper, Button, TextField, Dialog, DialogTitle, DialogContent, DialogActions, FormControlLabel, Switch, IconButton } from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import RestartAltIcon from '@mui/icons-material/RestartAlt';
import { problemTitles, type ProblemId } from '../problemData/problemRegistry';
import DFASolverModule from '../problemModules/DFASolver';
import NFASolverModule from '../problemModules/NFASolver';
import DPDASolver from '../problemModules/DPDASolver';
import NPDASolver from '../problemModules/NPDASolver';
import TSPSolver from '../problemModules/TSPSolver';
import SATSolver from '../problemModules/SATSolver';
import ConvexHullSolver from '../problemModules/ConvexHullSolver';
import KnapsackSolver from '../problemModules/KnapsackSolver';
import { SubsetSumSolver } from '../problemModules/SubsetSumSolver';
import CliqueSolver from '../problemModules/CliqueSolver';
import GraphColoringSolver from '../problemModules/GraphColoringSolver';
import BinPackingSolver from '../problemModules/BinPackingSolver';
import RegexSolver from '../problemModules/RegexSolver';
import TopBanner from '../components/TopBanner';

interface GridProps {
  container?: boolean;
  children: React.ReactNode;
  spacing?: number;
  xs?: number;
  sm?: number;
  md?: number;
  sx?: any;
  [key: string]: any;
}

const Grid = ({ container, children, spacing = 0, xs, sm, md, sx, ...rest }: GridProps) => {
  const itemStyles = container
    ? {}
    : {
        gridColumn: {
          xs: xs ? `span ${Math.min(12, xs)}` : 'span 12',
          sm: sm ? `span ${Math.min(12, sm)}` : undefined,
          md: md ? `span ${Math.min(12, md)}` : undefined,
        },
      };

  return (
    <Box
      {...rest}
      sx={{
        display: container ? 'grid' : undefined,
        gridTemplateColumns: container ? 'repeat(12, minmax(0, 1fr))' : undefined,
        gap: container ? spacing : undefined,
        ...itemStyles,
        ...sx,
      }}
    >
      {children}
    </Box>
  );
};

const GRAPH_VIEWBOX_SIZE = 720;
const GRAPH_CENTER = GRAPH_VIEWBOX_SIZE / 2;
const GRAPH_BASE_RADIUS = 200;
const GRAPH_NODE_SPREAD = 1.25;

const isBlankOrEpsilonInput = (value: string) => {
  const trimmed = value.trim();
  return trimmed === '' || trimmed === 'ε' || trimmed.toLowerCase() === 'epsilon' || trimmed.toLowerCase() === 'eps';
};

// Helper component to render the DFA Graph via SVG
const DFAGraph = ({ statesStr, transitionsStr, startState, acceptStatesStr, activePath, accepts, reachedNodes, terminalNodes, startArrowGreen }: { statesStr: string, transitionsStr: string, startState: string, acceptStatesStr: string, activePath?: {source: string, target: string, symbol?: string, type?: 'accept'|'garbage'}[], accepts?: boolean, reachedNodes?: string[], terminalNodes?: { id: string; type: 'accept' | 'reject' | 'garbage_end' }[], startArrowGreen?: boolean }) => {
  const states = useMemo(() => statesStr.split(',').map(s => s.trim()).filter(Boolean), [statesStr]);
  const acceptStates = useMemo(() => acceptStatesStr.split(',').map(s => s.trim()).filter(Boolean), [acceptStatesStr]);
  const normalStates = useMemo(() => states.filter(state => state.toLowerCase() !== 'garbage'), [states]);
  const hasGarbageNode = states.some(state => state.toLowerCase() === 'garbage');

  const nodes = useMemo(() => {
    const n = normalStates.length;
    const radius = GRAPH_BASE_RADIUS * GRAPH_NODE_SPREAD;
    const garbageNode = hasGarbageNode
      ? [{ id: 'garbage', x: GRAPH_VIEWBOX_SIZE - 70, y: 70, radius: 32 }]
      : [];

    const circularNodes = normalStates.map((state, i) => {
      const angle = (i * 2 * Math.PI) / n - Math.PI / 2;
      return { id: state, x: GRAPH_CENTER + radius * Math.cos(angle), y: GRAPH_CENTER + radius * Math.sin(angle), radius: 20 };
    });

    return [...circularNodes, ...garbageNode];
  }, [normalStates, hasGarbageNode]);

  const transitions = useMemo(() => {
    const raw = transitionsStr.split('\n').map(t => t.trim()).filter(Boolean);
    const parsed = raw.map(line => {
      const [left, target] = line.split('->').map(s => s.trim());
      if (!left || !target) return null;
      const [source, symbol] = left.split(',').map(s => s.trim());
      return { source, symbol, target };
    }).filter(Boolean) as { source: string, symbol: string, target: string }[];

    const grouped: any[] = [];
    parsed.forEach(t => {
      const existing = grouped.find(g => g.source === t.source && g.target === t.target);
      if (existing) {
        existing.symbols.push(t.symbol);
      } else {
        grouped.push({ source: t.source, target: t.target, symbols: [t.symbol] });
      }
    });
    return grouped;
  }, [transitionsStr]);

  return (
    <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: '100%', height: '100%' }}>
      <svg viewBox={`0 0 ${GRAPH_VIEWBOX_SIZE} ${GRAPH_VIEWBOX_SIZE}`} preserveAspectRatio="xMidYMid meet" style={{ display: 'block', width: '100%', height: '100%', maxWidth: '100%', maxHeight: '100%' }}>
      <defs>
        <marker id="arrowhead" markerWidth="10" markerHeight="7" refX="10" refY="3.5" orient="auto">
          <polygon points="0 0, 10 3.5, 0 7" fill="#ff9800" />
        </marker>
        <marker id="arrowhead-highlight" markerWidth="10" markerHeight="7" refX="10" refY="3.5" orient="auto">
          <polygon points="0 0, 10 3.5, 0 7" fill="#4caf50" />
        </marker>
        <marker id="arrowhead-self" markerWidth="10" markerHeight="7" refX="10" refY="3.5" orient="auto">
          <polygon points="0 0, 10 3.5, 0 7" fill="#ff9800" />
        </marker>
        <marker id="arrowhead-self-highlight" markerWidth="10" markerHeight="7" refX="10" refY="3.5" orient="auto">
          <polygon points="0 0, 10 3.5, 0 7" fill="#4caf50" />
        </marker>
        <marker id="arrowhead-garbage" markerWidth="10" markerHeight="7" refX="10" refY="3.5" orient="auto">
          <polygon points="0 0, 10 3.5, 0 7" fill="#f44336" />
        </marker>
        <marker id="arrowhead-self-garbage" markerWidth="10" markerHeight="7" refX="10" refY="3.5" orient="auto">
          <polygon points="0 0, 10 3.5, 0 7" fill="#f44336" />
        </marker>
        <marker id="arrowhead-start" markerWidth="10" markerHeight="7" refX="10" refY="3.5" orient="auto">
          <polygon points="0 0, 10 3.5, 0 7" fill="#fdd835" />
        </marker>
        <marker id="arrowhead-start-green" markerWidth="10" markerHeight="7" refX="10" refY="3.5" orient="auto">
          <polygon points="0 0, 10 3.5, 0 7" fill="#4caf50" />
        </marker>
        <marker id="arrowhead-path" markerWidth="10" markerHeight="7" refX="10" refY="3.5" orient="auto">
          <polygon points="0 0, 10 3.5, 0 7" fill="#fdd835" />
        </marker>
        <marker id="arrowhead-self-path" markerWidth="10" markerHeight="7" refX="10" refY="3.5" orient="auto">
          <polygon points="0 0, 10 3.5, 0 7" fill="#fdd835" />
        </marker>
      </defs>

      {transitions.map((t, i) => {
        const sourceNode = nodes.find(n => n.id === t.source);
        const targetNode = nodes.find(n => n.id === t.target);
        if (!sourceNode || !targetNode) return null;

        const isSelf = t.source === t.target;
        const hasReverse = !isSelf && transitions.some(other => other.source === t.target && other.target === t.source);
        
        const matches = activePath?.filter(p => p.source === t.source && p.target === t.target) ?? [];
        const isPathHighlighted = matches.length > 0;
        
        let d = '';
        let labelX = 0;
        let labelY = 0;
        const radiusNode = 20;

        const cubicMidpoint = (startX: number, startY: number, control1X: number, control1Y: number, control2X: number, control2Y: number, endX: number, endY: number) => {
          const tMid = 0.5;
          const oneMinusT = 1 - tMid;
          const x = (oneMinusT ** 3) * startX + 3 * (oneMinusT ** 2) * tMid * control1X + 3 * oneMinusT * (tMid ** 2) * control2X + (tMid ** 3) * endX;
          const y = (oneMinusT ** 3) * startY + 3 * (oneMinusT ** 2) * tMid * control1Y + 3 * oneMinusT * (tMid ** 2) * control2Y + (tMid ** 3) * endY;
          return { x, y };
        };

        const quadraticMidpoint = (startX: number, startY: number, controlX: number, controlY: number, endX: number, endY: number) => {
          const tMid = 0.5;
          const oneMinusT = 1 - tMid;
          const x = (oneMinusT ** 2) * startX + 2 * oneMinusT * tMid * controlX + (tMid ** 2) * endX;
          const y = (oneMinusT ** 2) * startY + 2 * oneMinusT * tMid * controlY + (tMid ** 2) * endY;
          return { x, y };
        };
        
        if (isSelf) {
          const startX = sourceNode.x - 8;
          const startY = sourceNode.y - 18;
          const endX = sourceNode.x + 8;
          const endY = sourceNode.y - 18;
          const control1X = sourceNode.x - 40;
          const control1Y = sourceNode.y - 80;
          const control2X = sourceNode.x + 40;
          const control2Y = sourceNode.y - 80;

          d = `M ${startX} ${startY} C ${control1X} ${control1Y}, ${control2X} ${control2Y}, ${endX} ${endY}`;
          const mid = cubicMidpoint(startX, startY, control1X, control1Y, control2X, control2Y, endX, endY);
          labelX = mid.x;
          labelY = mid.y;
        } else {
          const dx = targetNode.x - sourceNode.x;
          const dy = targetNode.y - sourceNode.y;
          const dist = Math.sqrt(dx * dx + dy * dy);
          
          if (hasReverse) {
            const midX = (sourceNode.x + targetNode.x) / 2;
            const midY = (sourceNode.y + targetNode.y) / 2;
            const nx = -dy / dist;
            const ny = dx / dist;
            
            const curvature = Math.max(40, dist * 0.12);
            const cx = midX + nx * curvature;
            const cy = midY + ny * curvature;

            const startAngle = Math.atan2(cy - sourceNode.y, cx - sourceNode.x);
            const startX = sourceNode.x + radiusNode * Math.cos(startAngle);
            const startY = sourceNode.y + radiusNode * Math.sin(startAngle);

            const endAngle = Math.atan2(targetNode.y - cy, targetNode.x - cx);
            const endX = targetNode.x - radiusNode * Math.cos(endAngle);
            const endY = targetNode.y - radiusNode * Math.sin(endAngle);

            d = `M ${startX} ${startY} Q ${cx} ${cy} ${endX} ${endY}`;
            const mid = quadraticMidpoint(startX, startY, cx, cy, endX, endY);
            labelX = mid.x;
            labelY = mid.y;
          } else {
            const angle = Math.atan2(dy, dx);
            const startX = sourceNode.x + radiusNode * Math.cos(angle);
            const startY = sourceNode.y + radiusNode * Math.sin(angle);
            const endX = targetNode.x - radiusNode * Math.cos(angle);
            const endY = targetNode.y - radiusNode * Math.sin(angle);

            d = `M ${startX} ${startY} L ${endX} ${endY}`;
            labelX = (sourceNode.x + targetNode.x) / 2;
            labelY = (sourceNode.y + targetNode.y) / 2;
          }
        }

        let strokeColor = "#ff9800";
        let strokeWidth = "2";
        if (isPathHighlighted) {
          strokeColor = "#fdd835";
          strokeWidth = "3";
        }

        let marker = "";
        if (isSelf) {
          marker = isPathHighlighted ? "url(#arrowhead-self-path)" : "url(#arrowhead-self)";
        } else {
          marker = isPathHighlighted ? "url(#arrowhead-path)" : "url(#arrowhead)";
        }

        const labelText = t.symbols.join(', ');
        const labelWidth = Math.max(18, labelText.length * 7 + 8);
        const labelHeight = 18;

        return (
          <g key={i}>
            <path d={d} fill="transparent" stroke={strokeColor} strokeWidth={strokeWidth} markerEnd={marker} style={{ transition: 'stroke 0.3s' }} />
            <g transform={`translate(${labelX}, ${labelY})`}>
              <rect x={-labelWidth / 2} y={-labelHeight / 2} width={labelWidth} height={labelHeight} rx="4" fill="#ffffff" opacity="0.92" />
              <text x="0" y="0" fill="#111827" fontSize="12" fontWeight="bold" textAnchor="middle" dominantBaseline="central">
              {labelText}
              </text>
            </g>
          </g>
        );
      })}

      {nodes.filter(n => n.id === startState).map(n => {
        const endOffset = (n.radius + 4) / Math.SQRT2;
        const startOffset = endOffset + 30;
        const startArrowStroke = startArrowGreen ? '#4caf50' : '#ff9800';
        const startArrowMarker = startArrowGreen ? 'url(#arrowhead-start-green)' : 'url(#arrowhead-start)';
        return (
          <path
            key="start-arrow"
            d={`M ${n.x - startOffset} ${n.y - startOffset} L ${n.x - endOffset} ${n.y - endOffset}`}
            fill="transparent"
            stroke={startArrowStroke}
            strokeWidth="2"
            markerEnd={startArrowMarker}
          />
        );
      })}

      {nodes.map(n => {
        const terminalType = terminalNodes?.find(node => node.id === n.id)?.type;
        const isNodeVisited = reachedNodes && reachedNodes.includes(n.id);

        let circleStroke = "#ffffff";
        if (terminalType === 'accept') {
          circleStroke = "#4caf50";
        } else if (terminalType === 'reject' || terminalType === 'garbage_end' || n.id.toLowerCase() === 'garbage') {
          circleStroke = "#f44336";
        } else if (isNodeVisited) {
          circleStroke = "#fdd835";
        }

        const strokeWidth = terminalType || isNodeVisited ? "3" : "2";
        const nodeRadius = n.id.toLowerCase() === 'garbage' ? 32 : 20;
        const nodeFontSize = n.id.toLowerCase() === 'garbage' ? 12 : 14;

        return (
          <g key={n.id}>
            <circle cx={n.x} cy={n.y} r={nodeRadius} fill="#1e1e1e" stroke={circleStroke} strokeWidth={strokeWidth} style={{ transition: 'stroke 0.3s' }} />
            {acceptStates.includes(n.id) && <circle cx={n.x} cy={n.y} r={nodeRadius - 4} fill="transparent" stroke={circleStroke} strokeWidth={strokeWidth === "3" ? "2" : "1.5"} style={{ transition: 'stroke 0.3s' }} />}
            <text x={n.x} y={n.y} textAnchor="middle" dy=".3em" fill="#ffffff" fontSize={nodeFontSize} fontWeight="bold">
              {n.id}
            </text>
          </g>
        );
      })}
    </svg>
    </Box>
  );
};

const normalizeNfaSymbol = (symbol: string) => {
  const trimmed = symbol.trim();
  if (trimmed === 'ε' || trimmed.toLowerCase() === 'epsilon' || trimmed.toLowerCase() === 'eps') {
    return 'ε';
  }
  return trimmed;
};

const normalizeInputSymbols = (input: string) => {
  const trimmed = input.trim();
  if (trimmed === '' || trimmed === 'ε' || trimmed.toLowerCase() === 'epsilon' || trimmed.toLowerCase() === 'eps') {
    return [] as string[];
  }
  return input.split('').filter(Boolean);
};

interface NFAConfigPath {
  stateHistory: string[];
}

interface TraceOutput {
  inputString: string;
  traceTimeline: string;
  acceptPaths: string[];
  rejectPaths: string[];
}

// Specific component for NFA Problem
const NFASolver = () => {
  // Configured default presets matching requested accepted instance configuration
  const [states, setStates] = useState('q0, q1, q2');
  const [alphabet, setAlphabet] = useState('0, 1');
  const [transitions, setTransitions] = useState('q0,0->q0\nq0,0->q1\nq1,1->q2\nq1,ε->q0');
  const [startState, setStartState] = useState('q0');
  const [acceptStates, setAcceptStates] = useState('q2');
  const [inputString, setInputString] = useState('01');

  const { error, errorField, activePath, isAccepted, isRejected, traceOutput, visualStates, reachedNodes, terminalNodes } = useMemo(() => {
    const alphabetSet = alphabet.split(',').map(s => s.trim()).filter(Boolean);
    const acceptStatesSet = acceptStates.split(',').map(s => s.trim()).filter(Boolean);
    const rawTransitions = transitions.split('\n').map(t => t.trim()).filter(Boolean);

    const parsedTransitions: { source: string; symbol: string; target: string }[] = [];
    let hasError: string | null = null;
    let hasErrorField: string | null = null;

    rawTransitions.forEach(line => {
      const [left, target] = line.split('->').map(s => s.trim());
      if (!left || !target) return;
      const [source, rawSymbol] = left.split(',').map(s => s.trim());
      const symbol = normalizeNfaSymbol(rawSymbol);

      if (symbol !== 'ε' && !alphabetSet.includes(symbol)) {
        hasError = `Invalid transition "${line}": Symbol '${rawSymbol}' is not in the alphabet {${alphabetSet.join(', ')}}. Only ε may appear outside the alphabet.`;
        hasErrorField = 'transitions';
      }

      parsedTransitions.push({ source, symbol, target });
    });

    if (hasError) {
      return { error: hasError, errorField: hasErrorField, activePath: [], isAccepted: false, isRejected: false, traceOutput: null, visualStates: states, garbageUsed: false, terminalNodes: [] };
    }

    const transitionMap = parsedTransitions.reduce((acc, transition) => {
      if (!acc[transition.source]) acc[transition.source] = {};
      if (!acc[transition.source][transition.symbol]) acc[transition.source][transition.symbol] = [];
      acc[transition.source][transition.symbol].push(transition.target);
      return acc;
    }, {} as Record<string, Record<string, string[]>>);

    const getAllEpsilonBranches = (baseHistory: string[]): string[][] => {
      const results: string[][] = [baseHistory];
      const startTip = baseHistory[baseHistory.length - 1];
      
      const queue: { currentPath: string[]; localChainVisited: string[] }[] = [{
        currentPath: baseHistory,
        localChainVisited: [startTip]
      }];

      while (queue.length > 0) {
        const { currentPath, localChainVisited } = queue.shift()!;
        const tipNode = currentPath[currentPath.length - 1];
        const epsilonTargets = transitionMap[tipNode]?.['ε'] ?? [];

        epsilonTargets.forEach(target => {
          const occurrences = localChainVisited.filter(s => s === target).length;
          if (occurrences < 2) {
            const extendedPath = [...currentPath, target];
            const updatedVisitedList = [...localChainVisited, target];
            results.push(extendedPath);
            
            if (occurrences < 1) {
              queue.push({ currentPath: extendedPath, localChainVisited: updatedVisitedList });
            }
          }
        });
      }
      return results;
    };

    const inputSymbols = normalizeInputSymbols(inputString);
    for (const symbol of inputSymbols) {
      if (!alphabetSet.includes(symbol)) {
        return { error: `Input string contains symbol '${symbol}' not in the alphabet.`, errorField: 'inputString', activePath: [], isAccepted: false, isRejected: false, traceOutput: null, visualStates: states, garbageUsed: false, terminalNodes: [] };
      }
    }

    let initialBranches = getAllEpsilonBranches([startState]);
    let activePaths: NFAConfigPath[] = initialBranches.map(branch => ({
      stateHistory: branch
    }));

    const stepTraces: string[] = [];
    const initialConfigStates = Array.from(new Set(activePaths.map(p => p.stateHistory[p.stateHistory.length - 1])));
    let previousConfigurationStates = [...initialConfigStates];
    let garbageUsed = false;

    for (let i = 0; i < inputSymbols.length; i++) {
      const symbol = inputSymbols[i];
      const nextPaths: NFAConfigPath[] = [];
      const totalConfigurationTargets = new Set<string>();

      activePaths.forEach(path => {
        const leafState = path.stateHistory[path.stateHistory.length - 1];
        
        if (leafState === 'garbage') {
          nextPaths.push({ stateHistory: [...path.stateHistory, 'garbage'] });
          totalConfigurationTargets.add('garbage');
          return;
        }

        const targets = transitionMap[leafState]?.[symbol] ?? [];
        if (targets.length === 0) {
          nextPaths.push({ stateHistory: [...path.stateHistory, 'garbage'] });
          totalConfigurationTargets.add('garbage');
        } else {
          targets.forEach(target => {
            const epsilonOptions = getAllEpsilonBranches([target]);
            epsilonOptions.forEach(epsilonChain => {
              const fullMergedChain = [...path.stateHistory, ...epsilonChain];
              nextPaths.push({ stateHistory: fullMergedChain });
              totalConfigurationTargets.add(epsilonChain[epsilonChain.length - 1]);
            });
          });
        }
      });

      const destStateArray = Array.from(totalConfigurationTargets).sort();
      if (destStateArray.includes('garbage')) garbageUsed = true;

      if (i === 0) {
        stepTraces.push(`${previousConfigurationStates.sort().join(',')}, ${symbol}->${destStateArray.join(',')}`);
      } else {
        stepTraces.push(`${symbol}->${destStateArray.join(',')}`);
      }

      previousConfigurationStates = destStateArray;
      activePaths = nextPaths;
    }

    const acceptedPathsStrings = new Set<string>();
    const rejectedPathsStrings = new Set<string>();

    activePaths.forEach(p => {
      const finalNode = p.stateHistory[p.stateHistory.length - 1];
      const pathLine = p.stateHistory.join(' -> ');
      if (acceptStatesSet.includes(finalNode)) {
        acceptedPathsStrings.add(pathLine);
      } else {
        rejectedPathsStrings.add(pathLine);
      }
    });

    const formattedAcceptPaths = Array.from(acceptedPathsStrings);
    const formattedRejectPaths = Array.from(rejectedPathsStrings);

    const isAccepted = formattedAcceptPaths.length > 0;
    const isRejected = formattedRejectPaths.length > 0;

    const traceOutput: TraceOutput = {
      inputString: inputString || 'ε',
      traceTimeline: stepTraces.join('  '),
      acceptPaths: formattedAcceptPaths,
      rejectPaths: formattedRejectPaths
    };

    const visualStates = garbageUsed ? `${states}, garbage` : states;
    const reachedSet = new Set<string>([startState]);
    activePaths.forEach(p => p.stateHistory.forEach(s => reachedSet.add(s)));
    
    const graphEdges: { source: string; target: string; symbol?: string; type?: 'accept' | 'garbage' }[] = [];
    activePaths.forEach(p => {
      for (let k = 0; k < p.stateHistory.length - 1; k++) {
        graphEdges.push({
          source: p.stateHistory[k],
          target: p.stateHistory[k+1],
          type: isAccepted ? 'accept' : 'garbage'
        });
      }
    });

    const finalNodesMap = new Map<string, 'accept' | 'reject' | 'garbage_end'>();
    activePaths.forEach(p => {
      const finalNode = p.stateHistory[p.stateHistory.length - 1];
      if (acceptStatesSet.includes(finalNode) && isAccepted) {
        finalNodesMap.set(finalNode, 'accept');
      } else if (finalNode === 'garbage') {
        finalNodesMap.set('garbage', 'garbage_end');
      } else {
        if (!finalNodesMap.has(finalNode)) {
          finalNodesMap.set(finalNode, 'reject');
        }
      }
    });

    const terminalNodes = Array.from(finalNodesMap.entries()).map(([id, type]) => ({ id, type }));

    return { error: null, errorField: null, activePath: graphEdges, isAccepted, isRejected, traceOutput, visualStates, reachedNodes: Array.from(reachedSet), terminalNodes };
  }, [states, alphabet, transitions, startState, acceptStates, inputString]);

  return (
    <Grid container spacing={3}>
      <Grid xs={12} md={5}>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <Paper elevation={0} sx={{ p: 2, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
            <Typography variant="h6" gutterBottom color="primary.main">States Input (Q)</Typography>
            <TextField fullWidth variant="outlined" size="small" value={states} onChange={(e) => setStates(e.target.value)} />
          </Paper>
          <Paper elevation={0} sx={{ p: 2, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
            <Typography variant="h6" gutterBottom color="primary.main">Alphabet Input (Σ)</Typography>
            <TextField fullWidth variant="outlined" size="small" value={alphabet} onChange={(e) => setAlphabet(e.target.value)} />
          </Paper>
          <Paper elevation={0} sx={{ p: 2, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
            <Typography variant="h6" gutterBottom color="primary.main">Transition Function (δ)</Typography>
            <TextField fullWidth variant="outlined" size="small" multiline rows={5} value={transitions} onChange={(e) => setTransitions(e.target.value)} error={Boolean(error && errorField === 'transitions')} />
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
              Use ε for epsilon transitions. ε is allowed here but not part of the alphabet.
            </Typography>
            {error && errorField === 'transitions' && (<Typography variant="caption" color="error" sx={{ display: 'block', mt: 1 }}>{error}</Typography>)}
          </Paper>
          <Paper elevation={0} sx={{ p: 2, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
            <Typography variant="h6" gutterBottom color="primary.main">Start State (q0)</Typography>
            <TextField fullWidth variant="outlined" size="small" value={startState} onChange={(e) => setStartState(e.target.value)} />
          </Paper>
          <Paper elevation={0} sx={{ p: 2, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
            <Typography variant="h6" gutterBottom color="primary.main">Accept States (F)</Typography>
            <TextField fullWidth variant="outlined" size="small" value={acceptStates} onChange={(e) => setAcceptStates(e.target.value)} />
          </Paper>
          <Paper elevation={0} sx={{ p: 2, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
            <Typography variant="h6" gutterBottom color="primary.main">Input String</Typography>
            <TextField fullWidth variant="outlined" size="small" value={inputString} onChange={(e) => setInputString(e.target.value)} error={Boolean(error && errorField === 'inputString')} />
            {error && errorField === 'inputString' && (<Typography variant="caption" color="error" sx={{ display: 'block', mt: 1 }}>{error}</Typography>)}
          </Paper>
        </Box>
      </Grid>
      <Grid xs={12} md={7}>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3, height: '100%', minHeight: 0 }}>
          {error ? (
            <Paper elevation={0} sx={{ p: 3, borderRadius: 3, border: '1px solid', borderColor: 'error.main', bgcolor: 'rgba(211, 47, 47, 0.1)' }}>
              <Typography variant="h5" color="error" gutterBottom sx={{ fontWeight: 'bold' }}>Configuration Error</Typography>
              <Typography variant="body1" color="text.primary">{error}</Typography>
            </Paper>
          ) : (
            <Paper elevation={0} sx={{ p: 3, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 2 }}>
                   <Box>
                      <Typography variant="h5" color="primary.main" gutterBottom sx={{ fontWeight: 'bold' }}>NFA Components Summary</Typography>
                      <Typography variant="body2" color="text.secondary">
                         A nondeterministic finite automaton can branch on the same symbol, and ε transitions are allowed.
                      </Typography>
                   </Box>
                   {inputString !== undefined && (
                      <Box sx={{ px: 3, py: 1, borderRadius: 2, bgcolor: isAccepted ? 'rgba(76, 175, 80, 0.1)' : 'rgba(244, 67, 54, 0.1)', border: '1px solid', borderColor: isAccepted ? '#4caf50' : '#f44336' }}>
                        <Typography variant="h6" color={isAccepted ? "#4caf50" : "#f44336"} sx={{ fontWeight: 'bold', textTransform: 'uppercase' }}>
                          {isAccepted ? "ACCEPTED" : "REJECTED"}
                        </Typography>
                      </Box>
                   )}
                </Box>

                {traceOutput && (
                  <Box sx={{ mt: 1, display: 'flex', flexDirection: 'column', gap: 1.5, fontFamily: 'monospace', fontSize: '0.875rem', bgcolor: 'action.hover', p: 2, borderRadius: 2, border: '1px dashed', borderColor: 'divider' }}>
                    <Box>
                      <Typography variant="body2" component="span" sx={{ fontWeight: 'bold', fontFamily: 'inherit', color: 'text.primary' }}>Input: </Typography>
                      <Typography variant="body2" component="span" sx={{ fontFamily: 'inherit', color: 'primary.main', fontWeight: 'bold' }}>{traceOutput.inputString}</Typography>
                    </Box>
                    
                    <Box>
                      <Typography variant="body2" sx={{ fontWeight: 'bold', fontFamily: 'inherit', color: 'text.primary', mb: 0.5 }}>Trace:</Typography>
                      <Typography variant="body2" sx={{ fontFamily: 'inherit', color: 'text.secondary', wordBreak: 'break-all' }}>
                        {traceOutput.traceTimeline || 'None'}
                      </Typography>
                    </Box>

                    <Box>
                      <Typography variant="body2" component="div" sx={{ fontWeight: 'bold', fontFamily: 'inherit', color: '#4caf50', mb: 0.5 }}>Accept Paths:</Typography>
                      {traceOutput.acceptPaths.length > 0 ? (
                        traceOutput.acceptPaths.map((path, idx) => (
                          <Typography key={`acc-path-${idx}`} variant="body2" sx={{ fontFamily: 'inherit', color: '#4caf50', pl: 1 }}>
                            {path}
                          </Typography>
                        ))
                      ) : (
                        <Typography variant="body2" sx={{ fontFamily: 'inherit', color: 'text.disabled', pl: 1 }}>None</Typography>
                      )}
                    </Box>

                    <Box>
                      <Typography variant="body2" component="div" sx={{ fontWeight: 'bold', fontFamily: 'inherit', color: '#f44336', mb: 0.5 }}>Reject Paths:</Typography>
                      {traceOutput.rejectPaths.length > 0 ? (
                        traceOutput.rejectPaths.map((path, idx) => (
                          <Typography key={`rej-path-${idx}`} variant="body2" sx={{ fontFamily: 'inherit', color: '#f44336', pl: 1 }}>
                            {path}
                          </Typography>
                        ))
                      ) : (
                        <Typography variant="body2" sx={{ fontFamily: 'inherit', color: 'text.disabled', pl: 1 }}>None</Typography>
                      )}
                    </Box>
                  </Box>
                )}
              </Box>
            </Paper>
          )}

          {!error && (
            <Paper elevation={0} sx={{ flexGrow: 1, p: 3, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper', display: 'flex', flexDirection: 'column', minHeight: 0 }}>
              <Typography variant="h5" color="primary.main" gutterBottom sx={{ fontWeight: 'bold' }}>Interactive Visualization</Typography>
              <Box sx={{ flexGrow: 1, minHeight: 0, overflow: 'auto', border: '2px dashed', borderColor: 'divider', borderRadius: 2, display: 'flex', alignItems: 'center', justifyContent: 'center', bgcolor: 'grey.900', scrollbarWidth: 'thin', scrollbarColor: '#4b5563 #111827', '&::-webkit-scrollbar': { width: 10 }, '&::-webkit-scrollbar-track': { backgroundColor: '#111827', borderRadius: 999 }, '&::-webkit-scrollbar-thumb': { backgroundColor: '#4b5563', borderRadius: 999, border: '2px solid #111827' }, '&::-webkit-scrollbar-thumb:hover': { backgroundColor: '#6b7280' } }}>
                <DFAGraph statesStr={visualStates ?? states} transitionsStr={transitions} startState={startState} acceptStatesStr={acceptStates} activePath={activePath} accepts={isAccepted} reachedNodes={reachedNodes} terminalNodes={terminalNodes} startArrowGreen={isBlankOrEpsilonInput(inputString) && acceptStates.split(',').map(s => s.trim()).filter(Boolean).includes(startState)} />
              </Box>
            </Paper>
          )}
        </Box>
      </Grid>
    </Grid>
  );
};

// Specific component for DFA Problem
const DFASolver = () => {
  const [states, setStates] = useState('q0, q1, q2');
  const [alphabet, setAlphabet] = useState('0, 1');
  const [transitions, setTransitions] = useState('q0,0->q1\nq1,1->q2\nq2,0->q0');
  const [startState, setStartState] = useState('q0');
  const [acceptStates, setAcceptStates] = useState('q2');
  const [inputString, setInputString] = useState('01');

  const { error, errorField, activePath, isAccepted, isRejected, traceOutput, visualStates, reachedNodes, terminalNodes } = useMemo(() => {
    const alphabetSet = alphabet.split(',').map(s => s.trim()).filter(Boolean);
    const stateSet = new Set(states.split(',').map(s => s.trim()).filter(Boolean));
    const acceptStatesSet = acceptStates.split(',').map(s => s.trim()).filter(Boolean);
    const rawTransitions = transitions.split('\n').map(t => t.trim()).filter(Boolean);
    
    const parsedObj: Record<string, Record<string, string>> = {};
    let hasError: string | null = null;
    let hasErrorField: string | null = null;

    rawTransitions.forEach(line => {
      const [left, target] = line.split('->').map(s => s.trim());
      if (!left || !target) return;
      const [source, symbol] = left.split(',').map(s => s.trim());
      
      if (!alphabetSet.includes(symbol)) {
        hasError = `Invalid transition "${line}": Symbol '${symbol}' is not in the alphabet {${alphabetSet.join(', ')}}.`;
        hasErrorField = 'transitions';
      }
      
      if (!parsedObj[source]) parsedObj[source] = {};
      if (parsedObj[source][symbol] && parsedObj[source][symbol] !== target) {
        hasError = `DFA error on "${line}": symbol '${symbol}' from state '${source}' already maps to '${parsedObj[source][symbol]}'. DFAs require a single target per symbol.`;
        hasErrorField = 'transitions';
      } else {
        parsedObj[source][symbol] = target;
      }
    });

    if (hasError) {
      return { error: hasError, errorField: hasErrorField, activePath: [], isAccepted: false, isRejected: false, traceOutput: null, visualStates: states, garbageUsed: false, terminalNodes: [] };
    }

    let currentState = startState;
    const pathHistory = [startState];
    const stepTraces: string[] = [];
    let garbageUsed = false;

    const inputSymbols = normalizeInputSymbols(inputString);

    for (let i = 0; i < inputSymbols.length; i++) {
      const char = inputSymbols[i];
      if (!alphabetSet.includes(char)) {
        hasError = `Input string contains symbol '${char}' not in the alphabet.`;
        return { error: hasError, errorField: 'inputString', activePath: [], isAccepted: false, isRejected: false, traceOutput: null, visualStates: states, garbageUsed: false, terminalNodes: [] };
      }

      const nextState = parsedObj[currentState]?.[char];
      if (nextState && stateSet.has(nextState)) {
        if (i === 0) {
          stepTraces.push(`${currentState}, ${char}->${nextState}`);
        } else {
          stepTraces.push(`${char}->${nextState}`);
        }
        pathHistory.push(nextState);
        currentState = nextState;
      } else {
        garbageUsed = true;
        if (i === 0) {
          stepTraces.push(`${currentState}, ${char}->garbage`);
        } else {
          stepTraces.push(`${char}->garbage`);
        }
        pathHistory.push('garbage');
        currentState = 'garbage';
        
        for (let j = i + 1; j < inputSymbols.length; j++) {
          stepTraces.push(`${inputSymbols[j]}->garbage`);
          pathHistory.push('garbage');
        }
        break;
      }
    }

    const isAccepted = currentState !== 'garbage' && acceptStatesSet.includes(currentState);
    const isRejected = !isAccepted;

    const linearPathStr = pathHistory.join(' -> ');
    const traceOutput: TraceOutput = {
      inputString: inputString || 'ε',
      traceTimeline: stepTraces.join('  '),
      acceptPaths: isAccepted ? [linearPathStr] : [],
      rejectPaths: isRejected ? [linearPathStr] : []
    };

    const visualStates = garbageUsed ? `${states}, garbage` : states;
    const reachedSet = new Set<string>(pathHistory);
    
    const graphEdges: { source: string; target: string; symbol?: string; type?: 'accept' | 'garbage' }[] = [];
    for (let k = 0; k < pathHistory.length - 1; k++) {
      graphEdges.push({
        source: pathHistory[k],
        target: pathHistory[k+1],
        type: isAccepted ? 'accept' : 'garbage'
      });
    }

    const finalNodesMap = new Map<string, 'accept' | 'reject' | 'garbage_end'>();
    if (currentState === 'garbage') {
      finalNodesMap.set('garbage', 'garbage_end');
    } else if (isAccepted) {
      finalNodesMap.set(currentState, 'accept');
    } else {
      finalNodesMap.set(currentState, 'reject');
    }

    const terminalNodes = Array.from(finalNodesMap.entries()).map(([id, type]) => ({ id, type }));

    return { error: null, errorField: null, activePath: graphEdges, isAccepted, isRejected, traceOutput, visualStates, reachedNodes: Array.from(reachedSet), terminalNodes };

  }, [states, alphabet, transitions, startState, acceptStates, inputString]);

  return (
    <Grid container spacing={3}>
      <Grid xs={12} md={5}>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <Paper elevation={0} sx={{ p: 2, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
            <Typography variant="h6" gutterBottom color="primary.main">States Input (Q)</Typography>
            <TextField fullWidth variant="outlined" size="small" value={states} onChange={(e) => setStates(e.target.value)} />
          </Paper>
          <Paper elevation={0} sx={{ p: 2, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
            <Typography variant="h6" gutterBottom color="primary.main">Alphabet Input (Σ)</Typography>
            <TextField fullWidth variant="outlined" size="small" value={alphabet} onChange={(e) => setAlphabet(e.target.value)} />
          </Paper>
          <Paper elevation={0} sx={{ p: 2, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
            <Typography variant="h6" gutterBottom color="primary.main">Transition Function (δ)</Typography>
            <TextField fullWidth variant="outlined" size="small" multiline rows={4} value={transitions} onChange={(e) => setTransitions(e.target.value)} error={Boolean(error && errorField === 'transitions')} />
            {error && errorField === 'transitions' && (<Typography variant="caption" color="error" sx={{ display: 'block', mt: 1 }}>{error}</Typography>)}
          </Paper>
          <Paper elevation={0} sx={{ p: 2, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
            <Typography variant="h6" gutterBottom color="primary.main">Start State (q0)</Typography>
            <TextField fullWidth variant="outlined" size="small" value={startState} onChange={(e) => setStartState(e.target.value)} />
          </Paper>
          <Paper elevation={0} sx={{ p: 2, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
            <Typography variant="h6" gutterBottom color="primary.main">Accept States (F)</Typography>
            <TextField fullWidth variant="outlined" size="small" value={acceptStates} onChange={(e) => setAcceptStates(e.target.value)} />
          </Paper>
          <Paper elevation={0} sx={{ p: 2, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
            <Typography variant="h6" gutterBottom color="primary.main">Input String</Typography>
            <TextField fullWidth variant="outlined" size="small" value={inputString} onChange={(e) => setInputString(e.target.value)} error={Boolean(error && errorField === 'inputString')} />
            {error && errorField === 'inputString' && (<Typography variant="caption" color="error" sx={{ display: 'block', mt: 1 }}>{error}</Typography>)}
          </Paper>
        </Box>
      </Grid>
      <Grid xs={12} md={7}>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3, height: '100%', minHeight: 0 }}>
          {error ? (
            <Paper elevation={0} sx={{ p: 3, borderRadius: 3, border: '1px solid', borderColor: 'error.main', bgcolor: 'rgba(211, 47, 47, 0.1)' }}>
              <Typography variant="h5" color="error" gutterBottom sx={{ fontWeight: 'bold' }}>Configuration Error</Typography>
              <Typography variant="body1" color="text.primary">{error}</Typography>
            </Paper>
          ) : (
            <Paper elevation={0} sx={{ p: 3, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                   <Box>
                      <Typography variant="h5" color="primary.main" gutterBottom sx={{ fontWeight: 'bold' }}>DFA Components Summary</Typography>
                      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>A Deterministic Finite Automaton (DFA) model.</Typography>
                 </Box>
                   {inputString !== undefined && (
                      <Box sx={{ px: 3, py: 1.5, borderRadius: 2, bgcolor: isAccepted ? 'rgba(76, 175, 80, 0.1)' : 'rgba(244, 67, 54, 0.1)', border: '1px solid', borderColor: isAccepted ? '#4caf50' : '#f44336', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                        <Typography variant="h6" color={isAccepted ? '#4caf50' : '#f44336'} sx={{ fontWeight: 'bold', textTransform: 'uppercase' }}>
                          {isAccepted ? 'ACCEPTED' : 'REJECTED'}
                        </Typography>
                      </Box>
                   )}
                </Box>

                {traceOutput && (
                  <Box sx={{ mt: 1, display: 'flex', flexDirection: 'column', gap: 1.5, fontFamily: 'monospace', fontSize: '0.875rem', bgcolor: 'action.hover', p: 2, borderRadius: 2, border: '1px dashed', borderColor: 'divider' }}>
                    <Box>
                      <Typography variant="body2" component="span" sx={{ fontWeight: 'bold', fontFamily: 'inherit', color: 'text.primary' }}>Input: </Typography>
                      <Typography variant="body2" component="span" sx={{ fontFamily: 'inherit', color: 'primary.main', fontWeight: 'bold' }}>{traceOutput.inputString}</Typography>
                    </Box>
                    
                    <Box>
                      <Typography variant="body2" sx={{ fontWeight: 'bold', fontFamily: 'inherit', color: 'text.primary', mb: 0.5 }}>Trace:</Typography>
                      <Typography variant="body2" sx={{ fontFamily: 'inherit', color: 'text.secondary', wordBreak: 'break-all' }}>
                        {traceOutput.traceTimeline || 'None'}
                      </Typography>
                    </Box>

                    <Box>
                      <Typography variant="body2" component="div" sx={{ fontWeight: 'bold', fontFamily: 'inherit', color: '#4caf50', mb: 0.5 }}>Accept Paths:</Typography>
                      {traceOutput.acceptPaths.length > 0 ? (
                        traceOutput.acceptPaths.map((path, idx) => (
                          <Typography key={`dfa-acc-path-${idx}`} variant="body2" sx={{ fontFamily: 'inherit', color: '#4caf50', pl: 1 }}>
                            {path}
                          </Typography>
                        ))
                      ) : (
                        <Typography variant="body2" sx={{ fontFamily: 'inherit', color: 'text.disabled', pl: 1 }}>None</Typography>
                      )}
                    </Box>

                    <Box>
                      <Typography variant="body2" component="div" sx={{ fontWeight: 'bold', fontFamily: 'inherit', color: '#f44336', mb: 0.5 }}>Reject Paths:</Typography>
                      {traceOutput.rejectPaths.length > 0 ? (
                        traceOutput.rejectPaths.map((path, idx) => (
                          <Typography key={`dfa-rej-path-${idx}`} variant="body2" sx={{ fontFamily: 'inherit', color: '#f44336', pl: 1 }}>
                            {path}
                          </Typography>
                        ))
                      ) : (
                        <Typography variant="body2" sx={{ fontFamily: 'inherit', color: 'text.disabled', pl: 1 }}>None</Typography>
                      )}
                    </Box>
                  </Box>
                )}
              </Box>
            </Paper>
          )}
          {!error && (
            <Paper elevation={0} sx={{ flexGrow: 1, p: 3, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper', display: 'flex', flexDirection: 'column' }}>
              <Typography variant="h5" color="primary.main" gutterBottom sx={{ fontWeight: 'bold' }}>Interactive Visualization</Typography>
              <Box sx={{ flexGrow: 1, border: '2px dashed', borderColor: 'divider', borderRadius: 2, display: 'flex', alignItems: 'center', justifyContent: 'center', bgcolor: 'grey.900', overflow: 'auto' }}>
                <DFAGraph statesStr={visualStates ?? states} transitionsStr={transitions} startState={startState} acceptStatesStr={acceptStates} activePath={activePath} accepts={isAccepted} reachedNodes={reachedNodes} terminalNodes={terminalNodes} startArrowGreen={isBlankOrEpsilonInput(inputString) && acceptStates.split(',').map(s => s.trim()).filter(Boolean).includes(startState)} />
              </Box>
            </Paper>
          )}
        </Box>
      </Grid>
    </Grid>
  );
};

const parseLines = (value: string) => value.split('\n').map(line => line.trim()).filter(Boolean);

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));


type PumpItem = {
  id: string;
  name: string;
  flowGpm: number;
  powerKw: number;
  startupCost: number;
};

type TankState = {
  initialGallons: number;
  minGallons: number;
};

type DemandState = {
  values: number[];
  peakTariff: number;
  offPeakTariff: number;
};

const PUMP_CANVAS_WIDTH = 1040;
const PUMP_CANVAS_HEIGHT = 420;
const DEFAULT_PEAK_WINDOWS: Array<[number, number]> = [[7, 10], [17, 21]];

const randomBetween = (min: number, max: number, precision = 0) => {
  const value = min + Math.random() * (max - min);
  return Number(value.toFixed(precision));
};

const randomPumpStats = () => ({
  flowGpm: Math.round(randomBetween(220, 720)),
  powerKw: randomBetween(8, 36, 1),
  startupCost: randomBetween(2, 18, 2),
});

const createPump = (index: number): PumpItem => ({
  id: `pump-${Date.now().toString(36)}-${index}-${Math.random().toString(36).slice(2, 7)}`,
  name: `Pump ${String.fromCharCode(65 + (index % 26))}`,
  ...randomPumpStats(),
});

const createDemandProfile = () => Array.from({ length: 24 }, (_, hour) => {
  const base = hour >= 7 && hour <= 10 ? randomBetween(13000, 19000) : hour >= 17 && hour <= 21 ? randomBetween(15000, 21000) : randomBetween(7000, 12000);
  return Math.round(base);
});

const createTankState = (capacity: number): TankState => {
  const initialGallons = Math.round(capacity * randomBetween(0.45, 0.72, 2));
  const minGallons = Math.round(capacity * randomBetween(0.15, 0.32, 2));
  return { initialGallons, minGallons: Math.min(initialGallons, minGallons) };
};

const isPeakHour = (hour: number) => DEFAULT_PEAK_WINDOWS.some(([start, end]) => hour >= start && hour < end);

// --- Pump Scheduling C# backend helpers ---

function splitTopLevel(s: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '(') depth++;
    else if (s[i] === ')') depth--;
    else if (s[i] === ',' && depth === 0) {
      parts.push(s.slice(start, i).trim());
      start = i + 1;
    }
  }
  const last = s.slice(start).trim();
  if (last) parts.push(last);
  return parts;
}

function parseSpadeTree(s: string): string | any[] {
  s = s.trim();
  if (s.startsWith('(') && s.endsWith(')')) {
    const inner = s.slice(1, -1);
    if (!inner.trim()) return [];
    return splitTopLevel(inner).map(parseSpadeTree);
  }
  return s;
}

function parsePumpCertificate(cert: string): { energy_cost_total: number; pump_schedule_matrix: number[][] } | null {
  try {
    const parsed = parseSpadeTree(cert);
    if (!Array.isArray(parsed) || parsed.length !== 2) return null;
    const cost = parseFloat(parsed[0] as string);
    if (isNaN(cost)) return null;
    const pumpRows = parsed[1] as any[][];
    if (!Array.isArray(pumpRows)) return null;
    const pump_schedule_matrix = pumpRows.map((row: any[]) => row.slice(1).map(Number));
    return { energy_cost_total: cost, pump_schedule_matrix };
  } catch {
    return null;
  }
}

function buildCSharpInstance(
  tankCapacity: number,
  tank: TankState,
  demand: DemandState,
  pumps: PumpItem[]
): string {
  const peakHours = DEFAULT_PEAK_WINDOWS.flatMap(([start, end]) =>
    Array.from({ length: end - start }, (_, i) => start + i)
  );
  const tankSection = `(${tankCapacity},${tank.initialGallons})`;
  const demandCurve = `(${demand.values.join(',')})`;
  const peakSection = peakHours.length > 0 ? `(${peakHours.join(',')})` : `()`;
  const ratesSection = `(${demand.peakTariff},${demand.offPeakTariff})`;
  const demandSection = `(${demandCurve},${peakSection},${ratesSection})`;
  const pumpsSection = `(${pumps.map(p => `(${p.name},${Math.round(p.flowGpm * 60)},${p.powerKw},${p.startupCost})`).join(',')})`;
  return `(${tankSection},${demandSection},${pumpsSection})`;
}

const PumpSchedulingSolver = () => {
  const [advancedMode, setAdvancedMode] = useState(false);
  const [tankCapacity, setTankCapacity] = useState(24000);
  const [pumps, setPumps] = useState<PumpItem[]>(() => [createPump(0), createPump(1), createPump(2)]);
  const [tank, setTank] = useState<TankState>(() => createTankState(24000));
  const [demand, setDemand] = useState<DemandState>(() => ({
    values: createDemandProfile(),
    peakTariff: randomBetween(0.24, 0.36, 2),
    offPeakTariff: randomBetween(0.08, 0.18, 2),
  }));
  const [solveLoading, setSolveLoading] = useState(false);
  const [solveError, setSolveError] = useState<string | null>(null);
  const [solveResult, setSolveResult] = useState<any | null>(null);
  const [animationData, setAnimationData] = useState<any | null>(null);
  const [selectedPumpId, setSelectedPumpId] = useState<string | null>(null);
  const [pumpDraft, setPumpDraft] = useState<PumpItem | null>(null);
  const [demandDialogOpen, setDemandDialogOpen] = useState(false);
  const [draggingTank, setDraggingTank] = useState<null | 'initial' | 'minimum'>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  useEffect(() => {
    setTank((current) => {
      const initialGallons = clamp(current.initialGallons, 0, tankCapacity);
      const minGallons = clamp(Math.min(current.minGallons, initialGallons), 0, initialGallons);
      if (initialGallons === current.initialGallons && minGallons === current.minGallons) {
        return current;
      }
      return { initialGallons, minGallons };
    });
  }, [tankCapacity]);

  useEffect(() => {
    if (!selectedPumpId) {
      setPumpDraft(null);
      return;
    }
    const foundPump = pumps.find((pump) => pump.id === selectedPumpId) ?? null;
    setPumpDraft(foundPump ? { ...foundPump } : null);
  }, [selectedPumpId, pumps]);

  useEffect(() => {
    if (selectedPumpId && !pumps.some((pump) => pump.id === selectedPumpId)) {
      setSelectedPumpId(null);
    }
  }, [pumps, selectedPumpId]);

  const hourlyPlan = useMemo(() => demand.values.map((value, hour) => ({
    hour,
    demand: value,
    inPeak: isPeakHour(hour),
    rate: isPeakHour(hour) ? demand.peakTariff : demand.offPeakTariff,
  })), [demand]);

  const totalDemand = useMemo(() => demand.values.reduce((sum, value) => sum + value, 0), [demand.values]);
  const pumpTotalFlow = useMemo(() => pumps.reduce((sum, pump) => sum + pump.flowGpm, 0), [pumps]);
  const estimatedDailyCost = useMemo(() => hourlyPlan.reduce((sum, point) => sum + (point.demand / 1000) * point.rate, 0) + pumps.reduce((sum, pump) => sum + pump.startupCost, 0), [hourlyPlan, pumps]);
  const reserveMargin = tank.initialGallons - tank.minGallons;
  const maxDemand = Math.max(...demand.values, 1);
  const selectedPump = selectedPumpId ? pumps.find((pump) => pump.id === selectedPumpId) ?? null : null;

  const resetExample = () => {
    const nextCapacity = Math.round(randomBetween(20000, 32000));
    setTankCapacity(nextCapacity);
    setPumps([createPump(0), createPump(1), createPump(2)]);
    setTank(createTankState(nextCapacity));
    setDemand({
      values: createDemandProfile(),
      peakTariff: randomBetween(0.24, 0.36, 2),
      offPeakTariff: randomBetween(0.08, 0.18, 2),
    });
  };

  const addPump = () => {
    setPumps((current) => [...current, createPump(current.length)]);
  };

  const deletePump = (pumpId: string) => {
    setPumps((current) => current.filter((pump) => pump.id !== pumpId));
    if (selectedPumpId === pumpId) {
      setSelectedPumpId(null);
    }
  };

  const updatePump = (pumpId: string, patch: Partial<PumpItem>) => {
    setPumps((current) => current.map((pump) => pump.id === pumpId ? { ...pump, ...patch } : pump));
  };

  const openPumpDialog = (pumpId: string) => {
    setSelectedPumpId(pumpId);
  };

  const closePumpDialog = () => {
    setSelectedPumpId(null);
    setPumpDraft(null);
  };

  const savePumpDraft = () => {
    if (!pumpDraft) {
      return;
    }
    updatePump(pumpDraft.id, {
      name: pumpDraft.name.trim() || 'Pump',
      flowGpm: Math.max(0, Number(pumpDraft.flowGpm) || 0),
      powerKw: Math.max(0, Number(pumpDraft.powerKw) || 0),
      startupCost: Math.max(0, Number(pumpDraft.startupCost) || 0),
    });
    closePumpDialog();
  };

  const randomizeDemand = () => {
    setDemand((current) => ({
      ...current,
      values: createDemandProfile(),
      peakTariff: randomBetween(0.24, 0.36, 2),
      offPeakTariff: randomBetween(0.08, 0.18, 2),
    }));
  };

  const updateDemandHour = (hour: number, value: number) => {
    setDemand((current) => {
      const nextValues = [...current.values];
      nextValues[hour] = Math.max(0, Number(value) || 0);
      return { ...current, values: nextValues };
    });
  };

  const updateTankFromPointer = (clientY: number, target: 'initial' | 'minimum') => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect || tankCapacity <= 0) {
      return;
    }
    const clampedY = clamp(clientY - rect.top, 0, rect.height);
    const ratio = 1 - (clampedY / rect.height);
    const gallons = Math.round(ratio * tankCapacity);

    setTank((current) => {
      if (target === 'initial') {
        const initialGallons = clamp(Math.max(gallons, current.minGallons), current.minGallons, tankCapacity);
        return { ...current, initialGallons };
      }
      const minGallons = clamp(Math.min(gallons, current.initialGallons), 0, current.initialGallons);
      return { ...current, minGallons };
    });
  };

  const handleVisualizationMouseMove = (event: React.MouseEvent<HTMLDivElement>) => {
    if (!draggingTank) {
      return;
    }
    updateTankFromPointer(event.clientY, draggingTank);
  };

  const handleSolve = async () => {
    setSolveError(null);
    setSolveLoading(true);
    setSolveResult(null);
    setAnimationData(null);

    const csharpInstance = buildCSharpInstance(tankCapacity, tank, demand, pumps);

    const pythonPayload = {
      problem_id: 'pump-scheduling',
      inputs: {
        pumps: pumps.map((pump) => `${pump.name},${pump.flowGpm},${pump.powerKw},${pump.startupCost}`).join('\n'),
        demand_curve_profile: demand.values.join(','),
        peak_tariff: demand.peakTariff,
        off_peak_tariff: demand.offPeakTariff,
        tank_capacity: tankCapacity,
        initial_tank_pct: tankCapacity > 0 ? (tank.initialGallons / tankCapacity) * 100 : 0,
        tank_step_gal: Math.max(1, Math.round(tankCapacity / 100)),
        T: 24,
      },
      mode: 'cost_minimization',
    };

    const [csharpSolveSettled, csharpAnimateSettled, pythonSettled] = await Promise.allSettled([
      fetch('/csharp-api/ProblemProvider/solve?solver=PumpSchedulingCMSolver', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(csharpInstance),
      }).then(r => r.ok ? r.json() as Promise<string> : Promise.reject(new Error(`C# solve ${r.status}`))),

      fetch('/csharp-api/ProblemProvider/animate?visualization=PumpSchedulingCMVisualization', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(csharpInstance),
      }).then(r => r.ok ? r.json() as Promise<any[]> : Promise.reject(new Error(`C# animate ${r.status}`))),

      fetch('/api/solve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(pythonPayload),
      }).then(r => r.ok ? r.json() : Promise.reject(new Error(`Python ${r.status}`))),
    ]);

    // Animation: C# animate is primary, Python is fallback, null if neither
    let animFrames: any[] | null = null;
    let animSource: 'csharp' | 'python' | null = null;

    if (csharpAnimateSettled.status === 'fulfilled' &&
        Array.isArray(csharpAnimateSettled.value) &&
        csharpAnimateSettled.value.length > 0) {
      animFrames = csharpAnimateSettled.value;
      animSource = 'csharp';
    } else if (pythonSettled.status === 'fulfilled') {
      const raw = pythonSettled.value;
      animFrames = Array.isArray(raw) ? raw : [raw];
      animSource = 'python';
    }

    setAnimationData(animFrames ? { frames: animFrames, source: animSource } : null);

    // Cost/schedule: C# solve is primary, Python last frame is fallback
    let staticMetrics: { energy_cost_total: number; pump_schedule_matrix: number[][] } | null = null;

    if (csharpSolveSettled.status === 'fulfilled') {
      staticMetrics = parsePumpCertificate(csharpSolveSettled.value);
    }

    if (!staticMetrics) {
      const pythonRaw = pythonSettled.status === 'fulfilled' ? pythonSettled.value : null;
      const pythonLastFrame = pythonRaw
        ? (Array.isArray(pythonRaw) ? pythonRaw[pythonRaw.length - 1] : pythonRaw)
        : null;
      if (pythonLastFrame?.metrics) {
        staticMetrics = {
          energy_cost_total: pythonLastFrame.metrics.energy_cost_total,
          pump_schedule_matrix: pythonLastFrame.metrics.pump_schedule_matrix,
        };
      }
    }

    if (!staticMetrics) {
      setSolveError('Both C# and Python backends are unavailable. Check that at least one backend is running.');
      setSolveLoading(false);
      return;
    }

    setSolveResult({ metrics: staticMetrics });
    setSolveLoading(false);
  };

  const tankFillRatio = tankCapacity > 0 ? clamp(tank.initialGallons / tankCapacity, 0, 1) : 0;
  const tankMinRatio = tankCapacity > 0 ? clamp(tank.minGallons / tankCapacity, 0, 1) : 0;
  const tankTopY = 82;
  const tankHeight = 250;
  const tankWidth = 170;
  const tankX = 435;
  const tankCenterX = tankX + tankWidth / 2;
  const tankCenterY = tankTopY + tankHeight / 2;
  const pipeColor = '#63b3ff';

  return (
    <Grid container spacing={3}>
      <Grid xs={12} md={4}>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <Paper elevation={0} sx={{ p: 2.5, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
            <Typography variant="h6" color="primary.main" gutterBottom>Mode</Typography>
            <FormControlLabel
              control={<Switch checked={advancedMode} onChange={(event) => setAdvancedMode(event.target.checked)} />}
              label={advancedMode ? 'Advanced features on' : 'Advanced features off'}
            />
            <Typography variant="body2" color="text.secondary">
              Advanced mode opens editable dialogs for pumps and demand. Simple mode keeps values randomized and light-weight.
            </Typography>
            <Button startIcon={<RestartAltIcon />} variant="outlined" sx={{ mt: 2 }} onClick={resetExample}>
              Randomize example
            </Button>
          </Paper>

          <Paper elevation={0} sx={{ p: 2.5, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
            <Typography variant="h6" color="primary.main" gutterBottom>Quick stats</Typography>
            <Grid container spacing={1.5}>
              <Grid xs={6}><Paper sx={{ p: 1.5, bgcolor: 'grey.900' }}><Typography variant="caption" color="text.secondary">Pumps</Typography><Typography variant="h6" color="#ffb74d">{pumps.length}</Typography></Paper></Grid>
              <Grid xs={6}><Paper sx={{ p: 1.5, bgcolor: 'grey.900' }}><Typography variant="caption" color="text.secondary">Total flow</Typography><Typography variant="h6" color="#4fc3f7">{pumpTotalFlow.toFixed(0)} GPM</Typography></Paper></Grid>
              <Grid xs={6}><Paper sx={{ p: 1.5, bgcolor: 'grey.900' }}><Typography variant="caption" color="text.secondary">Daily demand</Typography><Typography variant="h6" color="#81c784">{totalDemand.toFixed(0)} gal</Typography></Paper></Grid>
              <Grid xs={6}><Paper sx={{ p: 1.5, bgcolor: 'grey.900' }}><Typography variant="caption" color="text.secondary">Cost</Typography><Typography variant="h6" color="#81c784">${estimatedDailyCost.toFixed(2)}</Typography></Paper></Grid>
            </Grid>
          </Paper>

          <Paper elevation={0} sx={{ p: 2.5, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
            <Typography variant="h6" color="primary.main" gutterBottom>Tank controls</Typography>
            <TextField
              fullWidth
              label="Tank capacity (gal)"
              type="number"
              size="small"
              value={tankCapacity}
              onChange={(event) => setTankCapacity(Math.max(1000, Number(event.target.value) || 0))}
            />
            <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
              Drag the tank fill level in the visualization. Advanced mode also exposes the minimum level marker.
            </Typography>
          </Paper>

          <Paper elevation={0} sx={{ p: 2.5, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
            <Typography variant="h6" color="primary.main" gutterBottom>Result summary</Typography>
            <Typography variant="body2" color="text.secondary">Initial storage: {tank.initialGallons.toFixed(0)} gal</Typography>
            <Typography variant="body2" color="text.secondary">Minimum storage: {tank.minGallons.toFixed(0)} gal</Typography>
            <Typography variant="body2" color="text.secondary">Reserve margin: {reserveMargin.toFixed(0)} gal</Typography>
            <Typography variant="body2" color="text.secondary">Peak hours: 07-10, 17-21</Typography>
            <Button variant="contained" color="primary" fullWidth sx={{ mt: 2 }} onClick={handleSolve} disabled={solveLoading}>
              {solveLoading ? 'Solving…' : 'Solve schedule'}
            </Button>
            {solveError && <Typography color="error" sx={{ mt: 1 }}>{solveError}</Typography>}
          </Paper>

          {solveResult && (
            <Paper elevation={0} sx={{ p: 2.5, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
              <Typography variant="h6" color="primary.main" gutterBottom>Calculated Total Operational Cost</Typography>
              <Typography variant="body2" color="text.secondary">Minimum 24-hour energy + startup cost</Typography>
              <Typography variant="h5" sx={{ color: '#4caf50', fontWeight: 'bold', mt: 0.5 }}>${(solveResult.metrics?.energy_cost_total ?? 0).toFixed(2)}</Typography>
              <Typography variant="h6" color="primary.main" sx={{ mt: 2 }} gutterBottom>Hourly Pump Schedule</Typography>
              <Box sx={{ mt: 1, display: 'grid', gap: 0.75 }}>
                {(solveResult.metrics?.pump_schedule_matrix ?? []).map((row: number[], rowIndex: number) => (
                  <Box key={rowIndex} sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <Typography variant="body2" sx={{ width: 90 }}>{pumps[rowIndex]?.name ?? `Pump ${rowIndex + 1}`}</Typography>
                    <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap' }}>
                      {row.map((bit: number, hourIndex: number) => (
                        <Box key={hourIndex} sx={{ width: 10, height: 10, borderRadius: 1, bgcolor: bit ? '#4caf50' : '#374151' }} />
                      ))}
                    </Box>
                  </Box>
                ))}
              </Box>
              <Typography variant="caption" sx={{ display: 'block', mt: 1.5, color: animationData ? '#4caf50' : '#f44336' }}>
                {animationData
                  ? `Animation data available (${animationData.source === 'csharp' ? 'C# backend' : 'Python backend'})`
                  : 'Animations unavailable — no visualization backend online'}
              </Typography>
            </Paper>
          )}
        </Box>
      </Grid>

      <Grid xs={12} md={8}>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3, minHeight: 0 }}>
          <Paper elevation={0} sx={{ p: 2.5, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2, mb: 2, flexWrap: 'wrap' }}>
              <Box>
                <Typography variant="h5" color="primary.main" sx={{ fontWeight: 'bold' }}>Water Network Visualization</Typography>
                <Typography variant="body2" color="text.secondary">
                  Pumps on the left feed the tank in the middle. The demand node on the right draws from tank storage hour by hour.
                </Typography>
              </Box>
              <Button variant="outlined" onClick={addPump}>Add pump</Button>
            </Box>

            <Box
              onMouseMove={handleVisualizationMouseMove}
              onMouseUp={() => setDraggingTank(null)}
              onMouseLeave={() => setDraggingTank(null)}
              sx={{ borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: '#09131f', overflow: 'hidden' }}
            >
              <svg ref={svgRef} viewBox={`0 0 ${PUMP_CANVAS_WIDTH} ${PUMP_CANVAS_HEIGHT}`} width="100%" height="100%" preserveAspectRatio="none" style={{ display: 'block' }}>
                <defs>
                  <linearGradient id="pumpBody" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#1f2937" />
                    <stop offset="100%" stopColor="#0f172a" />
                  </linearGradient>
                  <linearGradient id="tankFill" x1="0%" y1="0%" x2="0%" y2="100%">
                    <stop offset="0%" stopColor="#4fc3f7" />
                    <stop offset="100%" stopColor="#1565c0" />
                  </linearGradient>
                </defs>

                {pumps.map((pump, index) => {
                  const pumpY = 70 + index * 86;
                  const pumpHeight = 54;
                  const pumpCenterY = pumpY + pumpHeight / 2;
                  return (
                    <g key={pump.id}>
                      <path d={`M 205 ${pumpCenterY} C 275 ${pumpCenterY}, 305 ${pumpCenterY}, 390 ${tankCenterY}`} stroke={pipeColor} strokeWidth="5" fill="none" opacity="0.7" />
                      <circle cx="390" cy={tankCenterY} r="5" fill={pipeColor} />
                      <g transform={`translate(34, ${pumpY})`} style={{ cursor: 'pointer' }} onClick={() => openPumpDialog(pump.id)}>
                        <rect x="0" y="0" width="170" height={pumpHeight} rx="16" fill="url(#pumpBody)" stroke="#4fc3f7" strokeWidth="2" />
                        <circle cx="20" cy="27" r="11" fill="#08101b" stroke="#4fc3f7" strokeWidth="2" />
                        <text x="42" y="24" fill="#fff" fontSize="13" fontWeight="700">{pump.name}</text>
                        <text x="42" y="41" fill="#9ca3af" fontSize="11">{pump.flowGpm.toFixed(0)} GPM · {pump.powerKw.toFixed(1)} kW</text>
                        <g
                          transform="translate(142, 7)"
                          onClick={(event) => {
                            event.stopPropagation();
                            deletePump(pump.id);
                          }}
                          style={{ cursor: 'pointer' }}
                        >
                          <circle cx="10" cy="10" r="9" fill="#1f2937" stroke="#ff8a80" strokeWidth="2" />
                          <text x="10" y="14" textAnchor="middle" fill="#ff8a80" fontSize="14" fontWeight="700">×</text>
                        </g>
                      </g>
                    </g>
                  );
                })}

                <path d={`M ${tankX - 8} ${tankCenterY} H ${tankX - 52} V ${tankCenterY + 48}`} stroke={pipeColor} strokeWidth="6" fill="none" opacity="0.7" />
                <path d={`M ${tankX + tankWidth + 8} ${tankCenterY} H ${900}`} stroke={pipeColor} strokeWidth="6" fill="none" opacity="0.7" />
                <circle cx={tankX - 52} cy={tankCenterY + 48} r="5" fill={pipeColor} />

                <g>
                  <rect x={tankX} y={tankTopY} width={tankWidth} height={tankHeight} rx="26" fill="#07111d" stroke="#4fc3f7" strokeWidth="3" />
                  <clipPath id="tankClip">
                    <rect x={tankX} y={tankTopY} width={tankWidth} height={tankHeight} rx="26" />
                  </clipPath>
                  <rect
                    x={tankX + 6}
                    y={tankTopY + tankHeight - tankHeight * tankFillRatio}
                    width={tankWidth - 12}
                    height={tankHeight * tankFillRatio - 6}
                    rx="20"
                    fill="url(#tankFill)"
                    clipPath="url(#tankClip)"
                    opacity="0.95"
                  />
                  <line x1={tankX + 10} y1={tankTopY + tankHeight * (1 - tankMinRatio)} x2={tankX + tankWidth - 10} y2={tankTopY + tankHeight * (1 - tankMinRatio)} stroke="#ffab91" strokeDasharray="7 6" strokeWidth="3" opacity={advancedMode ? 1 : 0.25} />
                  <text x={tankCenterX} y={tankTopY + 28} fill="#fff" textAnchor="middle" fontSize="18" fontWeight="700">Tank</text>
                  <text x={tankCenterX} y={tankTopY + 50} fill="#cbd5e1" textAnchor="middle" fontSize="12">{tank.initialGallons.toFixed(0)} / {tankCapacity.toFixed(0)} gal</text>
                  <text x={tankCenterX} y={tankTopY + 68} fill="#94a3b8" textAnchor="middle" fontSize="11">Minimum: {tank.minGallons.toFixed(0)} gal</text>
                  <circle
                    cx={tankX + tankWidth / 2}
                    cy={tankTopY + tankHeight * (1 - tankFillRatio)}
                    r="11"
                    fill="#4fc3f7"
                    stroke="#fff"
                    strokeWidth="2"
                    style={{ cursor: 'ns-resize' }}
                    onMouseDown={() => setDraggingTank('initial')}
                  />
                  {advancedMode && (
                    <circle
                      cx={tankX + tankWidth / 2}
                      cy={tankTopY + tankHeight * (1 - tankMinRatio)}
                      r="10"
                      fill="#ffab91"
                      stroke="#fff"
                      strokeWidth="2"
                      style={{ cursor: 'ns-resize' }}
                      onMouseDown={() => setDraggingTank('minimum')}
                    />
                  )}
                </g>

                <g transform="translate(780, 105)" style={{ cursor: 'pointer' }} onClick={() => setDemandDialogOpen(true)}>
                  <rect x="0" y="0" width="190" height="176" rx="22" fill="#111827" stroke="#42a5f5" strokeWidth="2" />
                  <text x="95" y="28" fill="#fff" textAnchor="middle" fontSize="18" fontWeight="700">Demand</text>
                  <text x="95" y="49" fill="#cbd5e1" textAnchor="middle" fontSize="12">24 hourly demand values</text>
                  <text x="95" y="68" fill="#94a3b8" textAnchor="middle" fontSize="11">Peak / off-peak costs editable</text>
                  <g transform="translate(16, 84)">
                    {demand.values.slice(0, 12).map((value, index) => {
                      const barHeight = Math.max(10, Math.min(58, (value / maxDemand) * 58));
                      const barX = (index % 6) * 27;
                      const barY = index < 6 ? 62 - barHeight : 120 - barHeight;
                      return <rect key={index} x={barX} y={barY} width="16" height={barHeight} rx="4" fill={isPeakHour(index) ? '#ff9800' : '#42a5f5'} opacity="0.95" />;
                    })}
                  </g>
                  <text x="95" y="160" fill="#9ca3af" textAnchor="middle" fontSize="11">Click to edit demand profile</text>
                </g>
              </svg>
            </Box>
          </Paper>

          <Paper elevation={0} sx={{ p: 2.5, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
            <Typography variant="h5" color="primary.main" gutterBottom sx={{ fontWeight: 'bold' }}>24-Hour Schedule</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
              The table below still shows the hour-by-hour demand profile so the visualization and the solver stay aligned.
            </Typography>
            <Box sx={{ display: 'flex', gap: 2, alignItems: 'flex-start' }}>
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Box sx={{ minHeight: 0, maxHeight: 430, overflowY: 'auto', border: '2px dashed', borderColor: 'divider', borderRadius: 2, p: 2, bgcolor: 'grey.900', scrollbarWidth: 'thin', scrollbarColor: '#4b5563 #111827', '&::-webkit-scrollbar': { width: 10 }, '&::-webkit-scrollbar-track': { backgroundColor: '#111827', borderRadius: 999 }, '&::-webkit-scrollbar-thumb': { backgroundColor: '#4b5563', borderRadius: 999, border: '2px solid #111827' }, '&::-webkit-scrollbar-thumb:hover': { backgroundColor: '#6b7280' } }}>
                  <svg viewBox="0 0 720 220" width="100%" height="220" preserveAspectRatio="none">
                    {hourlyPlan.map((point, index) => {
                      const x = 24 + index * 28;
                      const height = clamp((point.demand / maxDemand) * 132, 18, 132);
                      return (
                        <g key={point.hour}>
                          <rect x={x} y={176 - height} width="18" height={height} rx="4" fill={point.inPeak ? '#ff9800' : '#42a5f5'} />
                          <text x={x + 9} y="198" fill="#fff" textAnchor="middle" fontSize="10">{point.hour}</text>
                        </g>
                      );
                    })}
                    <line x1="20" y1="176" x2="700" y2="176" stroke="#6b7280" />
                  </svg>
                  <Box sx={{ mt: 2, display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 2 }}>
                    {pumps.map((pump) => (
                      <Paper key={pump.id} sx={{ p: 2, bgcolor: 'rgba(255, 255, 255, 0.03)' }}>
                        <Typography color="text.primary" sx={{ fontWeight: 'bold' }}>{pump.name}</Typography>
                        <Typography variant="body2" color="text.secondary">Flow {pump.flowGpm.toFixed(0)} GPM | Power {pump.powerKw.toFixed(1)} kW | Start {pump.startupCost.toFixed(2)}</Typography>
                      </Paper>
                    ))}
                  </Box>
                </Box>
              </Box>
              <Box sx={{ width: 320, display: 'flex', flexDirection: 'column', gap: 2 }}>
                <Button variant="contained" color="primary" onClick={handleSolve} disabled={solveLoading}>
                  {solveLoading ? 'Solving…' : 'Solve'}
                </Button>
                <Button variant="outlined" startIcon={<RestartAltIcon />} onClick={resetExample}>
                  Refresh example
                </Button>
                <Paper sx={{ p: 2, bgcolor: 'grey.900' }}>
                  <Typography variant="caption" color="text.secondary">Tank fill</Typography>
                  <Typography variant="h6" color="#42a5f5">{tank.initialGallons.toFixed(0)} gal</Typography>
                </Paper>
                <Paper sx={{ p: 2, bgcolor: 'grey.900' }}>
                  <Typography variant="caption" color="text.secondary">Minimum level</Typography>
                  <Typography variant="h6" color="#ffab91">{tank.minGallons.toFixed(0)} gal</Typography>
                </Paper>
                {solveError && <Typography color="error">{solveError}</Typography>}
              </Box>
            </Box>
          </Paper>
        </Box>
      </Grid>

      <Dialog open={Boolean(selectedPump)} onClose={closePumpDialog} fullWidth maxWidth="sm">
        <DialogTitle>{advancedMode ? 'Edit Pump' : 'Pump Details'}</DialogTitle>
        <DialogContent dividers>
          {pumpDraft && (
            <Box sx={{ display: 'grid', gap: 2, mt: 0.5 }}>
              <TextField label="Pump name" value={pumpDraft.name} onChange={(event) => setPumpDraft({ ...pumpDraft, name: event.target.value })} fullWidth />
              <TextField label="Flow (GPM)" type="number" value={pumpDraft.flowGpm} onChange={(event) => setPumpDraft({ ...pumpDraft, flowGpm: Number(event.target.value) || 0 })} fullWidth disabled={!advancedMode} helperText={advancedMode ? 'Editable in advanced mode.' : 'Randomized in simple mode.'} />
              <TextField label="Power usage (kW)" type="number" value={pumpDraft.powerKw} onChange={(event) => setPumpDraft({ ...pumpDraft, powerKw: Number(event.target.value) || 0 })} fullWidth disabled={!advancedMode} />
              <TextField label="Startup cost ($)" type="number" value={pumpDraft.startupCost} onChange={(event) => setPumpDraft({ ...pumpDraft, startupCost: Number(event.target.value) || 0 })} fullWidth disabled={!advancedMode} />
              {!advancedMode && (
                <Button variant="outlined" startIcon={<RestartAltIcon />} onClick={() => {
                  const nextStats = randomPumpStats();
                  setPumpDraft({ ...pumpDraft, ...nextStats });
                  updatePump(pumpDraft.id, nextStats);
                }}>
                  Randomize pump stats
                </Button>
              )}
            </Box>
          )}
        </DialogContent>
        <DialogActions>
          {selectedPump && (
            <Button color="error" onClick={() => {
              deletePump(selectedPump.id);
              closePumpDialog();
            }}>
              Delete
            </Button>
          )}
          <Button onClick={closePumpDialog}>Cancel</Button>
          <Button variant="contained" onClick={savePumpDraft}>Save</Button>
        </DialogActions>
      </Dialog>

      <Dialog open={demandDialogOpen} onClose={() => setDemandDialogOpen(false)} fullWidth maxWidth="md">
        <DialogTitle>{advancedMode ? 'Edit Demand Profile' : 'Demand Profile'}</DialogTitle>
        <DialogContent dividers>
          <Box sx={{ display: 'grid', gap: 2 }}>
            {!advancedMode && (
              <>
                <Typography variant="body2" color="text.secondary">
                  Demand values and tariff costs are randomized in simple mode. Open advanced mode to edit each hour directly.
                </Typography>
                <Button variant="outlined" startIcon={<RestartAltIcon />} onClick={randomizeDemand}>
                  Randomize demand and rates
                </Button>
              </>
            )}
            <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 1.5 }}>
              {demand.values.map((value, hour) => (
                <TextField key={hour} label={`Hour ${hour + 1}`} type="number" size="small" value={value} onChange={(event) => updateDemandHour(hour, Number(event.target.value) || 0)} disabled={!advancedMode} />
              ))}
            </Box>
            <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 2 }}>
              <TextField label="On-peak energy cost ($)" type="number" value={demand.peakTariff} onChange={(event) => setDemand((current) => ({ ...current, peakTariff: Number(event.target.value) || 0 }))} disabled={!advancedMode} />
              <TextField label="Off-peak energy cost ($)" type="number" value={demand.offPeakTariff} onChange={(event) => setDemand((current) => ({ ...current, offPeakTariff: Number(event.target.value) || 0 }))} disabled={!advancedMode} />
            </Box>
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDemandDialogOpen(false)}>Close</Button>
        </DialogActions>
      </Dialog>
    </Grid>
  );
};

type DynamicProblemSolverProps = {
  problemIdOverride?: ProblemId;
};

export default function DynamicProblemSolver({ problemIdOverride }: DynamicProblemSolverProps) {
  const { problemId } = useParams();
  const normalizedProblemId = (problemIdOverride ?? problemId)?.trim().toLowerCase() as ProblemId | undefined;
  const problemTitle = normalizedProblemId && normalizedProblemId in problemTitles ? problemTitles[normalizedProblemId] : 'Problem Solver';
  const problemComponentMap: Partial<Record<ProblemId, JSX.Element>> = {
    dfa: <DFASolverModule />,
    nfa: <NFASolverModule />,
    dpda: <DPDASolver />,
    npda: <NPDASolver />,
    'pump-scheduling': <PumpSchedulingSolver />,
    knapsack: <KnapsackSolver />,
    'subset-sum': <SubsetSumSolver />,
    clique: <CliqueSolver />,
    'graph-coloring': <GraphColoringSolver />,
    'bin-packing': <BinPackingSolver />,
    regex: <RegexSolver />,
    tsp: <TSPSolver />,
    sat: <SATSolver />,
    'convex-hull': <ConvexHullSolver />,
  };

  return (
    <Box sx={{ flexGrow: 1, bgcolor: 'background.default', minHeight: '100vh', pb: 5 }}>
      <TopBanner title={problemTitle} />

      <Container maxWidth="xl" sx={{ mt: 4 }}>
        {normalizedProblemId && problemComponentMap[normalizedProblemId] ? (
          problemComponentMap[normalizedProblemId]
        ) : (
          <Paper elevation={0} sx={{ p: 4, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper', textAlign: 'center' }}>
            <Typography variant="h4" color="primary.main">
              Under Construction: {problemId}
            </Typography>
            <Typography variant="body1" color="text.secondary" sx={{ mt: 2 }}>
              The interactive UI for this specific problem is being built to match the dark theme and new structure.
            </Typography>
          </Paper>
        )}
      </Container>
    </Box>
  );
}
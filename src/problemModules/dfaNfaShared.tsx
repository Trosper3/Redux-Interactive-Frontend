import React, { useMemo } from 'react';
import { Box } from '@mui/material';

export const Grid = ({ container, children, spacing = 0, xs, sm, md, sx, ...rest }: any) => {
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

export const GRAPH_VIEWBOX_SIZE = 1100;
export const GRAPH_CENTER = GRAPH_VIEWBOX_SIZE / 2;
export const GRAPH_BASE_RADIUS = 220;
export const GRAPH_NODE_SPREAD = 1.35;

export const isBlankOrEpsilonInput = (value: string) => {
  const trimmed = value.trim();
  return trimmed === '' || trimmed === 'ε' || trimmed.toLowerCase() === 'epsilon' || trimmed.toLowerCase() === 'eps';
};

export const normalizeNfaSymbol = (symbol: string) => {
  const trimmed = symbol.trim();
  if (trimmed === 'ε' || trimmed.toLowerCase() === 'epsilon' || trimmed.toLowerCase() === 'eps') {
    return 'ε';
  }
  return trimmed;
};

export const normalizeInputSymbols = (input: string) => {
  const trimmed = input.trim();
  if (trimmed === '' || trimmed === 'ε' || trimmed.toLowerCase() === 'epsilon' || trimmed.toLowerCase() === 'eps') {
    return [] as string[];
  }
  return input.split('').filter(Boolean);
};

export const formatTraceStep = (step: { source: string; target: string; symbol?: string }) => {
  if (!step.symbol || step.symbol === 'ε') {
    return `${step.source} → ${step.target}`;
  }
  return `${step.source} -${step.symbol}-> ${step.target}`;
};

export const formatTracePath = (path: { source: string; target: string; symbol?: string }[], startState: string) => {
  if (path.length === 0) {
    return startState;
  }
  return path.map(formatTraceStep).join(' → ');
};

export const DFAGraph = ({ statesStr, transitionsStr, startState, acceptStatesStr, activePath, accepts, reachedNodes, terminalNodes, startArrowGreen, nodeSizingMode = 'default' }: { statesStr: string, transitionsStr: string, startState: string, acceptStatesStr: string, activePath?: {source: string, target: string, symbol?: string, type?: 'accept'|'garbage'}[], accepts?: boolean, reachedNodes?: string[], terminalNodes?: { id: string; type: 'accept' | 'reject' | 'garbage_end' }[], startArrowGreen?: boolean, nodeSizingMode?: 'default' | 'dynamic' }) => {
  const states = useMemo(() => statesStr.split(',').map(s => s.trim()).filter(Boolean), [statesStr]);
  const acceptStates = useMemo(() => acceptStatesStr.split(',').map(s => s.trim()).filter(Boolean), [acceptStatesStr]);
  const normalStates = useMemo(() => states.filter(state => state.toLowerCase() !== 'garbage'), [states]);
  const hasGarbageNode = states.some(state => state.toLowerCase() === 'garbage');

  const nodes = useMemo(() => {
    const n = normalStates.length;
    const radius = GRAPH_BASE_RADIUS * GRAPH_NODE_SPREAD;
    const garbageNode = hasGarbageNode
      ? [{ id: 'garbage', x: GRAPH_VIEWBOX_SIZE - 90, y: 90, radius: 32 }]
      : [];

    const circularNodes = normalStates.map((state, i) => {
      const angle = (i * 2 * Math.PI) / n - Math.PI / 2;
      const baseRadius = nodeSizingMode === 'dynamic' ? Math.max(24, Math.min(58, state.length * 4 + 12)) : 20;
      return { id: state, x: GRAPH_CENTER + radius * Math.cos(angle), y: GRAPH_CENTER + radius * Math.sin(angle), radius: baseRadius };
    });

    return [...circularNodes, ...garbageNode];
  }, [normalStates, hasGarbageNode, nodeSizingMode]);

  const transitions = useMemo(() => {
    // Allow transitions to be provided as either semicolon-separated CSV (source,symbol,target;...)
    // or newline-separated arrow format (source,symbol->target). Normalize to lines.
    const normalized = transitionsStr ? transitionsStr.replace(/;/g, '\n') : '';
    const raw = normalized.split('\n').map(t => t.trim()).filter(Boolean);

    const parsed = raw.map(line => {
      if (line.includes('->')) {
        const [left, target] = line.split('->').map(s => s.trim());
        if (!left || !target) return null;
        const [source, symbol] = left.split(',').map(s => s.trim());
        return { source, symbol, target };
      }
      // fallback CSV format: source,symbol,target
      const parts = line.split(',').map(s => s.trim()).filter(Boolean);
      if (parts.length >= 3) {
        const [source, symbol, target] = parts;
        return { source, symbol, target };
      }
      return null;
    }).filter(Boolean) as { source: string, symbol: string, target: string }[];

    const grouped: any[] = [];
    parsed.forEach(t => {
      const existing = grouped.find(g => g.source === t.source && g.target === t.target);
      if (existing) {
        if (!existing.symbols.includes(t.symbol)) existing.symbols.push(t.symbol);
      } else {
        grouped.push({ source: t.source, target: t.target, symbols: [t.symbol] });
      }
    });
    return grouped;
  }, [transitionsStr]);

  const edgeLabels = transitions.flatMap((t, i) => {
    const sourceNode = nodes.find(n => n.id === t.source);
    const targetNode = nodes.find(n => n.id === t.target);
    if (!sourceNode || !targetNode) return [];

    const isSelf = t.source === t.target;
    const hasReverse = !isSelf && transitions.some(other => other.source === t.target && other.target === t.source);

    let labelX = 0;
    let labelY = 0;
    const radiusNode = Math.max(sourceNode.radius ?? 20, targetNode.radius ?? 20);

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
      const startX = sourceNode.x - 12;
      const startY = sourceNode.y - radiusNode;
      const endX = sourceNode.x + 12;
      const endY = sourceNode.y - radiusNode;
      const control1X = sourceNode.x - 60;
      const control1Y = sourceNode.y - radiusNode - 70;
      const control2X = sourceNode.x + 60;
      const control2Y = sourceNode.y - radiusNode - 70;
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

        const mid = quadraticMidpoint(startX, startY, cx, cy, endX, endY);
        labelX = mid.x;
        labelY = mid.y;
      } else {
        const angle = Math.atan2(dy, dx);
        const startX = sourceNode.x + radiusNode * Math.cos(angle);
        const startY = sourceNode.y + radiusNode * Math.sin(angle);
        const endX = targetNode.x - radiusNode * Math.cos(angle);
        const endY = targetNode.y - radiusNode * Math.sin(angle);

        labelX = (sourceNode.x + targetNode.x) / 2;
        labelY = (sourceNode.y + targetNode.y) / 2;
      }
    }

    const labelText = t.symbols.join(', ');
    const labelWidth = Math.max(26, labelText.length * 7 + 16);
    const labelHeight = 18;

    return [
      <g key={`label-${i}`} transform={`translate(${labelX}, ${labelY})`}>
        <rect x={-labelWidth / 2} y={-labelHeight / 2} width={labelWidth} height={labelHeight} rx="4" fill="#ffffff" opacity="0.95" />
        <text x="0" y="0" fill="#111827" fontSize="12" fontWeight="bold" textAnchor="middle" dominantBaseline="central">{labelText}</text>
      </g>,
    ];
  });

  return (
    <Box sx={{ width: '100%', height: '100%' }}>
      <svg viewBox={`0 0 ${GRAPH_VIEWBOX_SIZE} ${GRAPH_VIEWBOX_SIZE}`} preserveAspectRatio="xMidYMid meet" style={{ width: '100%', height: '100%', display: 'block' }}>
      <defs>
        <marker id="arrowhead" markerWidth="10" markerHeight="7" refX="10" refY="3.5" orient="auto"><polygon points="0 0, 10 3.5, 0 7" fill="#ffeb3b" /></marker>
        <marker id="arrowhead-highlight" markerWidth="10" markerHeight="7" refX="10" refY="3.5" orient="auto"><polygon points="0 0, 10 3.5, 0 7" fill="#4caf50" /></marker>
        <marker id="arrowhead-self" markerWidth="10" markerHeight="7" refX="10" refY="3.5" orient="auto"><polygon points="0 0, 10 3.5, 0 7" fill="#ffeb3b" /></marker>
        <marker id="arrowhead-self-highlight" markerWidth="10" markerHeight="7" refX="10" refY="3.5" orient="auto"><polygon points="0 0, 10 3.5, 0 7" fill="#4caf50" /></marker>
        <marker id="arrowhead-garbage" markerWidth="10" markerHeight="7" refX="10" refY="3.5" orient="auto"><polygon points="0 0, 10 3.5, 0 7" fill="#f44336" /></marker>
        <marker id="arrowhead-self-garbage" markerWidth="10" markerHeight="7" refX="10" refY="3.5" orient="auto"><polygon points="0 0, 10 3.5, 0 7" fill="#f44336" /></marker>
        <marker id="arrowhead-start" markerWidth="10" markerHeight="7" refX="10" refY="3.5" orient="auto"><polygon points="0 0, 10 3.5, 0 7" fill="#ffeb3b" /></marker>
        <marker id="arrowhead-start-green" markerWidth="10" markerHeight="7" refX="10" refY="3.5" orient="auto"><polygon points="0 0, 10 3.5, 0 7" fill="#4caf50" /></marker>
        <marker id="arrowhead-path" markerWidth="10" markerHeight="7" refX="10" refY="3.5" orient="auto"><polygon points="0 0, 10 3.5, 0 7" fill="#2196f3" /></marker>
        <marker id="arrowhead-self-path" markerWidth="10" markerHeight="7" refX="10" refY="3.5" orient="auto"><polygon points="0 0, 10 3.5, 0 7" fill="#2196f3" /></marker>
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
        const radiusNode = Math.max(sourceNode.radius ?? 20, targetNode.radius ?? 20);

        if (isSelf) {
          const startX = sourceNode.x - 12;
          const startY = sourceNode.y - radiusNode;
          const endX = sourceNode.x + 12;
          const endY = sourceNode.y - radiusNode;
          const control1X = sourceNode.x - 60;
          const control1Y = sourceNode.y - radiusNode - 70;
          const control2X = sourceNode.x + 60;
          const control2Y = sourceNode.y - radiusNode - 70;

          d = `M ${startX} ${startY} C ${control1X} ${control1Y}, ${control2X} ${control2Y}, ${endX} ${endY}`;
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
          } else {
            const angle = Math.atan2(dy, dx);
            const startX = sourceNode.x + radiusNode * Math.cos(angle);
            const startY = sourceNode.y + radiusNode * Math.sin(angle);
            const endX = targetNode.x - radiusNode * Math.cos(angle);
            const endY = targetNode.y - radiusNode * Math.sin(angle);

            d = `M ${startX} ${startY} L ${endX} ${endY}`;
          }
        }

        let strokeColor = '#ffeb3b';
        let strokeWidth = '2';
        if (isPathHighlighted) {
          strokeColor = '#2196f3';
          strokeWidth = '3';
        }

        let marker = '';
        if (isSelf) {
          marker = isPathHighlighted ? 'url(#arrowhead-self-path)' : 'url(#arrowhead-self)';
        } else {
          marker = isPathHighlighted ? 'url(#arrowhead-path)' : 'url(#arrowhead)';
        }

        return (
          <g key={i}>
            <path d={d} fill="transparent" stroke={strokeColor} strokeWidth={strokeWidth} markerEnd={marker} style={{ transition: 'stroke 0.3s' }} />
          </g>
        );
      })}

      {nodes.filter(n => n.id === startState).map(n => {
        const endOffset = (n.radius + 4) / Math.SQRT2;
      const startOffset = endOffset + 45;
        const startArrowStroke = startArrowGreen ? '#4caf50' : '#ffeb3b';
        const startArrowMarker = startArrowGreen ? 'url(#arrowhead-start-green)' : 'url(#arrowhead-start)';
        return (
          <path key="start-arrow" d={`M ${n.x - startOffset} ${n.y - startOffset} L ${n.x - endOffset} ${n.y - endOffset}`} fill="transparent" stroke={startArrowStroke} strokeWidth="2" markerEnd={startArrowMarker} />
        );
      })}

      {nodes.map(n => {
        const isAccept = acceptStates.includes(n.id);
        const isStart = n.id === startState;
        const terminalType = terminalNodes?.find(node => node.id === n.id)?.type;

        let isNodeActive = false;
        if (activePath && activePath.length > 0) {
          isNodeActive = activePath[activePath.length - 1].target === n.id || (activePath.length === 0 && n.id === startState);
        } else if (activePath && activePath.length === 0 && startState === n.id) {
          isNodeActive = true;
        }

        if (!isNodeActive && reachedNodes && reachedNodes.includes(n.id)) {
          isNodeActive = true;
        }

        const circleStroke = terminalType === 'accept'
          ? '#2e7d32'
          : (terminalType === 'reject' || terminalType === 'garbage_end')
            ? '#f44336'
            : (isNodeActive ? '#2196f3' : (isStart ? '#42a5f5' : '#ffffff'));
        const strokeWidth = terminalType || isNodeActive ? '3' : '2';
        const nodeRadius = n.id.toLowerCase() === 'garbage' ? 32 : n.radius;
        const nodeFontSize = n.id.toLowerCase() === 'garbage' ? 12 : (nodeRadius >= 48 ? 11 : nodeRadius >= 38 ? 12 : 14);

        return (
          <g key={n.id}>
            <circle cx={n.x} cy={n.y} r={nodeRadius} fill="#1e1e1e" stroke={circleStroke} strokeWidth={strokeWidth} style={{ transition: 'stroke 0.3s' }} />
            {isAccept && <circle cx={n.x} cy={n.y} r={nodeRadius - 4} fill="transparent" stroke={circleStroke} strokeWidth={strokeWidth === '3' ? '2' : '1.5'} style={{ transition: 'stroke 0.3s' }} />}
            <text x={n.x} y={n.y} textAnchor="middle" dy=".3em" fill="#ffffff" fontSize={nodeFontSize} fontWeight="bold">{n.id}</text>
          </g>
        );
      })}

      {edgeLabels}
    </svg></Box>
  );
};

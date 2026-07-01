import React, { useMemo } from 'react';
import { Box, Typography, Paper } from '@mui/material';
import type { CanvasProps } from './canvasRegistry';

/**
 * TextCanvas - Renders text-based visualizations (traces, logs, stack displays).
 * Used for problems without geometric/graphical output (DPDA, NPDA, SAT traces, etc.).
 */
export const TextCanvas: React.FC<CanvasProps> = ({
  stepFrame,
  problemId,
  steps = [],
  currentStepIndex = 0,
  width = '100%',
  height = '100%',
}) => {
  const palette = {
    surface: '#101418',
    header: '#cbd5e1',
    text: '#e5e7eb',
    muted: '#94a3b8',
    border: '#3b424b',
    activeBg: 'rgba(148, 163, 184, 0.14)',
    activeBorder: 'rgba(203, 213, 225, 0.5)',
    satText: '#4ade80',
    satBg: 'rgba(74, 222, 128, 0.12)',
    satBorder: 'rgba(74, 222, 128, 0.45)',
    unsatText: '#f87171',
    unsatBg: 'rgba(248, 113, 113, 0.12)',
    unsatBorder: 'rgba(248, 113, 113, 0.45)',
  };

  const satView = useMemo(() => {
    if (problemId !== 'sat' || steps.length === 0) {
      return null;
    }

    const algorithm = String(steps[0]?.metrics?.algorithm || '').toLowerCase();
    const firstState = steps[0]?.state as any;
    const variables: string[] = Array.isArray(firstState?.variables) ? firstState.variables : [];
    const clauses: string[][] = Array.isArray(firstState?.clauses) ? firstState.clauses : [];

    if (algorithm === 'sat-bruteforce') {
      const assignmentSteps = steps.filter(step => {
        const metrics = step.metrics || {};
        return typeof metrics.assignment_index === 'number' || typeof metrics.permutation === 'number';
      });

      if (assignmentSteps.length === 0) {
        return null;
      }

      const rows = assignmentSteps.map((step, index) => {
        const metrics = step.metrics || {};
        const state = step.state as any || {};
        const assignment = state.assignment || {};
        const clauseResults = Array.isArray(state.clauseResults) ? state.clauseResults : [];
        const satisfiesFormula = Boolean(metrics.satisfies_formula ?? state.isAccepted ?? false);
        const assignmentIndex = typeof metrics.assignment_index === 'number'
          ? metrics.assignment_index
          : index + 1;

        return {
          stepIndex: index,
          assignmentIndex,
          assignment,
          clauseResults,
          satisfiesFormula,
        };
      });

      return {
        kind: 'truth-table' as const,
        variables,
        clauses,
        rows,
        activeRowIndex: Math.max(0, Math.min(currentStepIndex - 1, rows.length - 1)),
        title: 'Truth Table Playback',
      };
    }

    if (algorithm === 'sat-dpll') {
      const rows = steps.map((step, index) => {
        const metrics = step.metrics || {};
        const state = step.state as any || {};
        const assignment = state.assignment || {};
        const clauseResults = Array.isArray(state.clauseResults) ? state.clauseResults : [];
        const depth = typeof metrics.depth === 'number' ? metrics.depth : null;
        const currentLiteral = typeof state.currentLiteral === 'string' ? state.currentLiteral : null;
        const branchValue = typeof metrics.value === 'boolean' ? (metrics.value ? 'T' : 'F') : '';
        const branchVariable = typeof metrics.variable === 'string' ? metrics.variable : '';
        const assignmentSummary = Object.keys(assignment).length > 0
          ? Object.entries(assignment).map(([variable, value]) => `${variable}=${value ? 'T' : 'F'}`).join(', ')
          : '∅';
        const clauseSummary = clauseResults.length > 0
          ? clauseResults.map(value => (value ? 'T' : 'F')).join(' · ')
          : '—';
        const status = state.isTerminal
          ? (state.isAccepted ? 'SAT' : 'UNSAT')
          : step.action || 'SEARCH';

        return {
          stepIndex: index,
          action: step.action || '',
          depth,
          branch: branchVariable ? `${branchVariable}=${branchValue}` : '',
          currentLiteral,
          assignmentSummary,
          clauseSummary,
          status,
        };
      });

      return {
        kind: 'dpll-table' as const,
        variables,
        clauses,
        rows,
        activeRowIndex: Math.max(0, Math.min(currentStepIndex - 1, rows.length - 1)),
        title: 'DPLL Step Table',
      };
    }

    return null;
  }, [currentStepIndex, problemId, steps]);

  const owfView = useMemo(() => {
    if (problemId !== 'optimal-water-flow' || !stepFrame?.state) {
      return null;
    }

    const state = stepFrame.state as any;
    const results = state.results || {};
    const network = state.network || {};
    const nodes = Array.isArray(network.nodes) ? network.nodes : [];
    const pipes = Array.isArray(network.pipes) ? network.pipes : [];
    const maxX = Math.max(1, ...nodes.map((node: any) => Number(node.x ?? 0)));
    const maxY = Math.max(1, ...nodes.map((node: any) => Number(node.y ?? 0)));
    const minX = Math.min(0, ...nodes.map((node: any) => Number(node.x ?? 0)));
    const minY = Math.min(0, ...nodes.map((node: any) => Number(node.y ?? 0)));

    return {
      modeLabel: String(state.modeLabel || 'Optimal Water Flow'),
      message: String(state.message || stepFrame.action || 'Hydraulic solve in progress'),
      results: {
        nodalPressure: Number(results.nodal_pressure ?? 0),
        flowVelocity: Number(results.flow_velocity ?? 0),
        totalFrictionLoss: Number(results.total_friction_loss ?? 0),
        maxSafeCapacity: Number(results.max_safe_volumetric_capacity ?? 0),
        flowGpm: Number(results.flow_gpm ?? 0),
        sourceHeadFt: Number(results.source_head_ft ?? 0),
      },
      nodes,
      pipes,
      bounds: { minX, minY, maxX, maxY },
      isTerminal: Boolean(state.isTerminal),
      isAccepted: Boolean(state.isAccepted),
    };
  }, [problemId, stepFrame?.action, stepFrame?.state]);

  const content = useMemo(() => {
    if (!stepFrame) {
      return { title: 'Waiting', lines: [] };
    }

    const action = stepFrame.action || '';
    const metrics = stepFrame.metrics || {};
    const state = stepFrame.state || {};

    // Format metrics as readable lines
    const metricLines = Object.entries(metrics)
      .map(([key, value]) => `${key}: ${JSON.stringify(value)}`)
      .slice(0, 10); // Limit to prevent overflow

    // Format state as readable lines
    const stateLines = Object.entries(state)
      .map(([key, value]) => {
        if (key === 'stack' && Array.isArray(value)) {
          return `Stack: [${value.join(', ')}]`;
        }
        if (key === 'trace' && Array.isArray(value)) {
          return `Trace: ${value.join(' → ')}`;
        }
        return `${key}: ${JSON.stringify(value)}`;
      })
      .slice(0, 10); // Limit to prevent overflow

    const lines = [action, ...metricLines, ...stateLines].filter(Boolean);

    return {
      title: action || 'Step Output',
      lines,
    };
  }, [stepFrame]);

  if (satView?.kind === 'truth-table') {
    return (
      <Box
        component={Paper}
        sx={{
          width,
          height,
          overflow: 'auto',
          padding: 2,
          backgroundColor: palette.surface,
          borderRadius: '8px',
          fontFamily: 'monospace',
        }}
      >
        <Typography
          variant="h6"
          sx={{
            color: palette.header,
            marginBottom: 1,
            fontWeight: 'bold',
            fontSize: '14px',
          }}
        >
          {satView.title}
        </Typography>

        <Box sx={{ overflowX: 'auto' }}>
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: `repeat(${satView.variables.length + satView.clauses.length + 2}, minmax(72px, 1fr))`,
              gap: 1,
              alignItems: 'stretch',
              minWidth: Math.max(680, (satView.variables.length + satView.clauses.length + 2) * 72),
            }}
          >
            {satView.variables.map(variable => (
              <Typography key={variable} variant="subtitle2" color={palette.header} sx={{ fontWeight: 'bold' }}>
                {variable}
              </Typography>
            ))}
            {satView.clauses.map((_, index) => (
              <Typography key={`clause-${index}`} variant="subtitle2" color={palette.header} sx={{ fontWeight: 'bold' }}>
                C{index + 1}
              </Typography>
            ))}
            <Typography variant="subtitle2" color={palette.header} sx={{ fontWeight: 'bold' }}>
              Status
            </Typography>
            <Typography variant="subtitle2" color={palette.header} sx={{ fontWeight: 'bold' }}>
              Step
            </Typography>

            {satView.rows.map((row, index) => {
              const isActive = index === satView.activeRowIndex;
              return (
                <React.Fragment key={`sat-row-${row.assignmentIndex}`}>
                  {satView.variables.map(variable => (
                    <Box
                      key={`${row.assignmentIndex}-${variable}`}
                      sx={{
                        px: 1,
                        py: 0.75,
                        borderRadius: 1,
                        textAlign: 'center',
                        bgcolor: isActive ? palette.activeBg : 'rgba(255,255,255,0.02)',
                        border: isActive ? `1px solid ${palette.activeBorder}` : `1px solid ${palette.border}`,
                      }}
                    >
                      <Typography sx={{ color: palette.text, fontSize: '12px', fontWeight: 'bold' }}>
                        {row.assignment[variable] ? 'T' : 'F'}
                      </Typography>
                    </Box>
                  ))}

                  {satView.clauses.map((_, clauseIndex) => (
                    <Box
                      key={`${row.assignmentIndex}-clause-${clauseIndex}`}
                      sx={{
                        px: 1,
                        py: 0.75,
                        borderRadius: 1,
                        textAlign: 'center',
                        bgcolor: isActive ? palette.activeBg : 'rgba(255,255,255,0.02)',
                        border: isActive ? `1px solid ${palette.activeBorder}` : `1px solid ${palette.border}`,
                      }}
                    >
                      <Typography sx={{ color: palette.text, fontSize: '12px', fontWeight: 'bold' }}>
                        {row.clauseResults[clauseIndex] ? 'T' : 'F'}
                      </Typography>
                    </Box>
                  ))}

                  <Box
                    sx={{
                      px: 1,
                      py: 0.75,
                      borderRadius: 1,
                      textAlign: 'center',
                      bgcolor: row.satisfiesFormula ? palette.satBg : palette.unsatBg,
                      border: `1px solid ${row.satisfiesFormula ? palette.satBorder : palette.unsatBorder}`,
                    }}
                  >
                    <Typography sx={{ color: row.satisfiesFormula ? palette.satText : palette.unsatText, fontSize: '12px', fontWeight: 'bold' }}>
                      {row.satisfiesFormula ? 'SAT' : 'UNSAT'}
                    </Typography>
                  </Box>
                  <Box
                    sx={{
                      px: 1,
                      py: 0.75,
                      borderRadius: 1,
                      textAlign: 'center',
                      bgcolor: isActive ? palette.activeBg : 'rgba(255,255,255,0.02)',
                      border: isActive ? `1px solid ${palette.activeBorder}` : `1px solid ${palette.border}`,
                    }}
                  >
                    <Typography sx={{ color: isActive ? palette.header : palette.muted, fontSize: '12px', fontWeight: 'bold' }}>
                      #{row.assignmentIndex}
                    </Typography>
                  </Box>
                </React.Fragment>
              );
            })}
          </Box>
        </Box>
      </Box>
    );
  }

  if (owfView) {
    return (
      <Box
        component={Paper}
        sx={{
          width,
          height,
          overflow: 'auto',
          padding: 2,
          backgroundColor: '#1a1a1a',
          borderRadius: '8px',
        }}
      >
        <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2, alignItems: 'center', flexWrap: 'wrap', mb: 2 }}>
          <Box>
            <Typography variant="h6" sx={{ color: palette.header, fontWeight: 'bold', fontSize: '14px' }}>
              {owfView.modeLabel}
            </Typography>
            <Typography variant="body2" sx={{ color: palette.muted }}>
              {owfView.message}
            </Typography>
          </Box>
          <Box sx={{ px: 1.5, py: 0.75, borderRadius: 2, bgcolor: owfView.isAccepted ? 'rgba(74, 222, 128, 0.12)' : 'rgba(248, 113, 113, 0.12)', border: '1px solid', borderColor: owfView.isAccepted ? palette.satBorder : palette.unsatBorder }}>
            <Typography sx={{ color: owfView.isAccepted ? palette.satText : palette.unsatText, fontWeight: 'bold', fontSize: '12px' }}>
              {owfView.isTerminal ? (owfView.isAccepted ? 'SAFE' : 'UNSAFE') : 'ITERATING'}
            </Typography>
          </Box>
        </Box>

        <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 1.5, mb: 2 }}>
          {[
            { label: 'Nodal Pressure', value: `${owfView.results.nodalPressure.toFixed(2)} PSI`, color: palette.satText },
            { label: 'Flow Velocity', value: `${owfView.results.flowVelocity.toFixed(2)} ft/s`, color: '#90caf9' },
            { label: 'Friction Loss', value: `${owfView.results.totalFrictionLoss.toFixed(2)} ft`, color: '#ffd54f' },
            { label: 'Safe Capacity', value: `${owfView.results.maxSafeCapacity.toFixed(1)} GPM`, color: '#f9a825' },
          ].map(metric => (
            <Paper key={metric.label} sx={{ p: 1.5, bgcolor: '#242424', border: '1px solid', borderColor: 'divider' }}>
              <Typography variant="caption" color={palette.muted}>{metric.label}</Typography>
              <Typography variant="h6" sx={{ color: metric.color, fontWeight: 'bold' }}>{metric.value}</Typography>
            </Paper>
          ))}
        </Box>

        <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 1.5, mb: 2 }}>
          <Paper sx={{ p: 2, bgcolor: '#242424', border: '1px solid', borderColor: 'divider' }}>
            <Typography variant="subtitle2" color={palette.header} sx={{ mb: 1 }}>Network Snapshot</Typography>
            <Box sx={{ display: 'grid', gap: 1 }}>
              {owfView.nodes.map((node: any) => (
                <Box key={node.id} sx={{ display: 'flex', justifyContent: 'space-between', gap: 1, fontSize: '12px', color: palette.text }}>
                  <span>{node.label}</span>
                  <span>{typeof node.pressurePsi === 'number' ? `${node.pressurePsi.toFixed(1)} PSI` : `${Number(node.headFt ?? 0).toFixed(1)} ft`}</span>
                </Box>
              ))}
            </Box>
          </Paper>
          <Paper sx={{ p: 2, bgcolor: '#242424', border: '1px solid', borderColor: 'divider' }}>
            <Typography variant="subtitle2" color={palette.header} sx={{ mb: 1 }}>Pipe Segments</Typography>
            <Box sx={{ display: 'grid', gap: 1 }}>
              {owfView.pipes.map((pipe: any, index: number) => (
                <Box key={`${pipe.source}-${pipe.target}-${index}`} sx={{ display: 'flex', justifyContent: 'space-between', gap: 1, fontSize: '12px', color: palette.text }}>
                  <span>{pipe.source} → {pipe.target}</span>
                  <span>{Number(pipe.lengthFt ?? 0).toFixed(0)} ft | loss {Number(pipe.headLossFt ?? 0).toFixed(2)} ft</span>
                </Box>
              ))}
            </Box>
          </Paper>
        </Box>

        <Paper sx={{ p: 1.5, bgcolor: '#242424', border: '1px solid', borderColor: 'divider' }}>
          <Typography variant="subtitle2" color={palette.header}>Head / Pressure Progress</Typography>
          <Box sx={{ display: 'grid', gap: 1, mt: 1 }}>
            <Box sx={{ display: 'grid', gridTemplateColumns: '110px 1fr 70px', gap: 1, alignItems: 'center' }}>
              <Typography variant="body2" color={palette.muted}>Source Head</Typography>
              <Box sx={{ height: 10, borderRadius: 99, bgcolor: 'rgba(255,255,255,0.08)', overflow: 'hidden' }}>
                <Box sx={{ width: '100%', height: '100%', bgcolor: '#42a5f5' }} />
              </Box>
              <Typography variant="body2" color={palette.text} sx={{ textAlign: 'right' }}>{owfView.results.sourceHeadFt.toFixed(1)} ft</Typography>
            </Box>
            <Box sx={{ display: 'grid', gridTemplateColumns: '110px 1fr 70px', gap: 1, alignItems: 'center' }}>
              <Typography variant="body2" color={palette.muted}>Delivered Pressure</Typography>
              <Box sx={{ height: 10, borderRadius: 99, bgcolor: 'rgba(255,255,255,0.08)', overflow: 'hidden' }}>
                <Box sx={{ width: `${Math.min(100, (owfView.results.nodalPressure / 150) * 100)}%`, height: '100%', bgcolor: '#4caf50' }} />
              </Box>
              <Typography variant="body2" color={palette.text} sx={{ textAlign: 'right' }}>{owfView.results.nodalPressure.toFixed(1)} PSI</Typography>
            </Box>
          </Box>
        </Paper>

        <Paper sx={{ mt: 2, p: 1.5, bgcolor: '#242424', border: '1px solid', borderColor: 'divider' }}>
          <Typography variant="subtitle2" color={palette.header} sx={{ mb: 1 }}>2D Pipe Schematic</Typography>
          <Box sx={{ width: '100%', overflow: 'auto' }}>
            <svg viewBox="0 0 520 260" width="100%" height="260" preserveAspectRatio="xMidYMid meet">
              {owfView.pipes.map((pipe: any, index: number) => {
                const source = owfView.nodes.find((node: any) => node.id === pipe.source);
                const target = owfView.nodes.find((node: any) => node.id === pipe.target);
                if (!source || !target) return null;
                const sx = 50 + ((Number(source.x ?? 0) - owfView.bounds.minX) / Math.max(1, owfView.bounds.maxX - owfView.bounds.minX)) * 420;
                const sy = 210 - ((Number(source.y ?? 0) - owfView.bounds.minY) / Math.max(1, owfView.bounds.maxY - owfView.bounds.minY)) * 150;
                const tx = 50 + ((Number(target.x ?? 0) - owfView.bounds.minX) / Math.max(1, owfView.bounds.maxX - owfView.bounds.minX)) * 420;
                const ty = 210 - ((Number(target.y ?? 0) - owfView.bounds.minY) / Math.max(1, owfView.bounds.maxY - owfView.bounds.minY)) * 150;
                return (
                  <g key={`${pipe.source}-${pipe.target}-${index}`}>
                    <line x1={sx} y1={sy} x2={tx} y2={ty} stroke="#42a5f5" strokeWidth="4" opacity="0.85" />
                    <circle cx={sx} cy={sy} r="10" fill="#1e1e1e" stroke="#90caf9" strokeWidth="2" />
                    <circle cx={tx} cy={ty} r="10" fill="#1e1e1e" stroke="#90caf9" strokeWidth="2" />
                    <text x={(sx + tx) / 2} y={(sy + ty) / 2 - 8} fill="#fff" fontSize="11" textAnchor="middle">P{pipe.pipeNumber ?? index + 1}</text>
                    <text x={(sx + tx) / 2} y={(sy + ty) / 2 + 8} fill="#cbd5e1" fontSize="10" textAnchor="middle">{Number(pipe.lengthFt ?? 0).toFixed(1)} ft</text>
                  </g>
                );
              })}
              {owfView.nodes.map((node: any, index: number) => {
                const x = 50 + ((Number(node.x ?? 0) - owfView.bounds.minX) / Math.max(1, owfView.bounds.maxX - owfView.bounds.minX)) * 420;
                const y = 210 - ((Number(node.y ?? 0) - owfView.bounds.minY) / Math.max(1, owfView.bounds.maxY - owfView.bounds.minY)) * 150;
                const isSource = node.type === 'source';
                const isDemand = node.type === 'demand';
                return (
                  <g key={`${node.id}-${index}`}>
                    <circle cx={x} cy={y} r="18" fill={isSource ? '#1d4ed8' : isDemand ? '#16a34a' : '#374151'} stroke="#e5e7eb" strokeWidth="2" />
                    <text x={x} y={y - 26} fill="#fff" fontSize="11" textAnchor="middle">{node.label}</text>
                    <text x={x} y={y + 4} fill="#fff" fontSize="10" textAnchor="middle">z={Number(node.z ?? 0).toFixed(0)}</text>
                  </g>
                );
              })}
            </svg>
          </Box>
        </Paper>

        <Paper sx={{ mt: 2, p: 1.5, bgcolor: '#242424', border: '1px solid', borderColor: 'divider' }}>
          <Typography variant="subtitle2" color={palette.header} sx={{ mb: 1 }}>Pipe Details</Typography>
          <Box sx={{ display: 'grid', gap: 1 }}>
            {owfView.pipes.map((pipe: any, index: number) => (
              <Box key={`pipe-table-${index}`} sx={{ display: 'grid', gridTemplateColumns: '1.2fr 0.8fr 0.8fr 0.8fr 0.8fr 0.8fr', gap: 1, alignItems: 'center', fontSize: '12px', color: palette.text, p: 1, borderRadius: 1, bgcolor: 'rgba(255,255,255,0.03)' }}>
                <span>{pipe.source} → {pipe.target}</span>
                <span>Pipe {pipe.pipeNumber ?? index + 1}</span>
                <span>Length {Number(pipe.lengthFt ?? 0).toFixed(1)} ft</span>
                <span>Δz {Number(pipe.elevationChangeFt ?? 0).toFixed(1)} ft</span>
                <span>D {Number(pipe.diameterIn ?? 0).toFixed(1)} in</span>
                <span>C {Number(pipe.roughnessC ?? 0).toFixed(0)}</span>
              </Box>
            ))}
          </Box>
        </Paper>
      </Box>
    );
  }

  if (satView?.kind === 'dpll-table') {
    return (
      <Box
        component={Paper}
        sx={{
          width,
          height,
          overflow: 'auto',
          padding: 2,
          backgroundColor: palette.surface,
          borderRadius: '8px',
          fontFamily: 'monospace',
        }}
      >
        <Typography
          variant="h6"
          sx={{
            color: palette.header,
            marginBottom: 1,
            fontWeight: 'bold',
            fontSize: '14px',
          }}
        >
          {satView.title}
        </Typography>

        <Box sx={{ overflowX: 'auto' }}>
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: 'minmax(64px, 72px) minmax(170px, 2fr) minmax(70px, 90px) minmax(110px, 1fr) minmax(110px, 1.2fr) minmax(130px, 1.6fr) minmax(120px, 1fr)',
              gap: 1,
              alignItems: 'stretch',
              minWidth: 900,
            }}
          >
            <Typography variant="subtitle2" color={palette.header} sx={{ fontWeight: 'bold' }}>Step</Typography>
            <Typography variant="subtitle2" color={palette.header} sx={{ fontWeight: 'bold' }}>Event</Typography>
            <Typography variant="subtitle2" color={palette.header} sx={{ fontWeight: 'bold' }}>Depth</Typography>
            <Typography variant="subtitle2" color={palette.header} sx={{ fontWeight: 'bold' }}>Branch</Typography>
            <Typography variant="subtitle2" color={palette.header} sx={{ fontWeight: 'bold' }}>Current Literal</Typography>
            <Typography variant="subtitle2" color={palette.header} sx={{ fontWeight: 'bold' }}>Assignment</Typography>
            <Typography variant="subtitle2" color={palette.header} sx={{ fontWeight: 'bold' }}>Clauses / Status</Typography>

            {satView.rows.map((row, index) => {
              const isActive = index === satView.activeRowIndex;
              return (
                <React.Fragment key={`dpll-row-${row.stepIndex}`}>
                  <Box sx={{ px: 1, py: 0.75, borderRadius: 1, bgcolor: isActive ? palette.activeBg : 'rgba(255,255,255,0.02)', border: isActive ? `1px solid ${palette.activeBorder}` : `1px solid ${palette.border}` }}>
                    <Typography sx={{ color: palette.text, fontSize: '12px', fontWeight: 'bold' }}>{row.stepIndex + 1}</Typography>
                  </Box>
                  <Box sx={{ px: 1, py: 0.75, borderRadius: 1, bgcolor: isActive ? palette.activeBg : 'rgba(255,255,255,0.02)', border: isActive ? `1px solid ${palette.activeBorder}` : `1px solid ${palette.border}` }}>
                    <Typography sx={{ color: palette.text, fontSize: '12px' }}>{row.action}</Typography>
                  </Box>
                  <Box sx={{ px: 1, py: 0.75, borderRadius: 1, textAlign: 'center', bgcolor: isActive ? palette.activeBg : 'rgba(255,255,255,0.02)', border: isActive ? `1px solid ${palette.activeBorder}` : `1px solid ${palette.border}` }}>
                    <Typography sx={{ color: palette.text, fontSize: '12px', fontWeight: 'bold' }}>{row.depth === null ? '—' : row.depth}</Typography>
                  </Box>
                  <Box sx={{ px: 1, py: 0.75, borderRadius: 1, bgcolor: isActive ? palette.activeBg : 'rgba(255,255,255,0.02)', border: isActive ? `1px solid ${palette.activeBorder}` : `1px solid ${palette.border}` }}>
                    <Typography sx={{ color: palette.text, fontSize: '12px' }}>{row.branch || '—'}</Typography>
                  </Box>
                  <Box sx={{ px: 1, py: 0.75, borderRadius: 1, bgcolor: isActive ? palette.activeBg : 'rgba(255,255,255,0.02)', border: isActive ? `1px solid ${palette.activeBorder}` : `1px solid ${palette.border}` }}>
                    <Typography sx={{ color: palette.text, fontSize: '12px' }}>{row.currentLiteral || '—'}</Typography>
                  </Box>
                  <Box sx={{ px: 1, py: 0.75, borderRadius: 1, bgcolor: isActive ? palette.activeBg : 'rgba(255,255,255,0.02)', border: isActive ? `1px solid ${palette.activeBorder}` : `1px solid ${palette.border}` }}>
                    <Typography sx={{ color: palette.text, fontSize: '12px' }}>{row.assignmentSummary}</Typography>
                  </Box>
                  <Box sx={{ px: 1, py: 0.75, borderRadius: 1, bgcolor: isActive ? palette.activeBg : 'rgba(255,255,255,0.02)', border: isActive ? `1px solid ${palette.activeBorder}` : `1px solid ${palette.border}` }}>
                    <Typography sx={{ color: palette.header, fontSize: '12px', fontWeight: 'bold' }}>{row.clauseSummary}</Typography>
                    <Typography sx={{ color: row.status === 'SAT' ? palette.satText : row.status === 'UNSAT' ? palette.unsatText : palette.header, fontSize: '12px', fontWeight: 'bold' }}>{row.status}</Typography>
                  </Box>
                </React.Fragment>
              );
            })}
          </Box>
        </Box>
      </Box>
    );
  }

  return (
    <Box
      component={Paper}
      sx={{
        width,
        height,
        overflow: 'auto',
        padding: 2,
        backgroundColor: '#0a0e27',
        borderRadius: '8px',
        fontFamily: 'monospace',
      }}
    >
      <Typography
        variant="h6"
        sx={{
          color: '#4caf50',
          marginBottom: 1,
          fontWeight: 'bold',
          fontSize: '14px',
        }}
      >
        {content.title}
      </Typography>

      {content.lines.map((line, idx) => (
        <Typography
          key={idx}
          sx={{
            color: '#e5e7eb',
            fontSize: '12px',
            lineHeight: 1.6,
            fontFamily: 'monospace',
            whiteSpace: 'pre-wrap',
            wordBreak: 'break-word',
          }}
        >
          {line}
        </Typography>
      ))}

      {content.lines.length === 0 && (
        <Typography sx={{ color: '#6b7280', fontSize: '12px', fontStyle: 'italic' }}>
          No output to display
        </Typography>
      )}
    </Box>
  );
};

import React, { useMemo, useState } from 'react';
import { Box, Button, Checkbox, FormControlLabel, Paper, TextField, Typography } from '@mui/material';
import { Grid } from './problemShared';

type Clause = {
  literals: string[];
};

type CliqueVertex = {
  id: string;
  clauseIndex: number;
  literal: string;
  x: number;
  y: number;
};

type CliqueReduction = {
  canReduce: boolean;
  message: string;
  vertices: CliqueVertex[];
  edges: Array<{ source: string; target: string }>;
  requiredCliqueSize: number;
};

const parseVariables = (value: string) => value.split(',').map(part => part.trim()).filter(Boolean);

const parseClauses = (value: string) => value.split('\n').map(line => line.trim()).filter(Boolean).map(line => {
  const cleaned = line.replace(/[()]/g, '').replace(/\bOR\b/gi, '|').replace(/∨/g, '|').replace(/\|\|/g, '|');
  const literals = cleaned.split(/[;,|]/).map(part => part.trim()).filter(Boolean);
  return { literals };
}).filter(clause => clause.literals.length > 0);

const normalizeLiteral = (literal: string) => {
  const trimmed = literal.trim();
  if (!trimmed) return '';
  return trimmed.replace(/^¬/, '!').replace(/^~/, '!').replace(/^not\s+/i, '!').replace(/^!/g, '!');
};

const literalDescriptor = (literal: string) => {
  const normalized = normalizeLiteral(literal);
  const negated = normalized.startsWith('!');
  return {
    variable: negated ? normalized.slice(1) : normalized,
    negated,
  };
};

const literalsAreCompatible = (left: string, right: string) => {
  const a = literalDescriptor(left);
  const b = literalDescriptor(right);
  return a.variable !== b.variable || a.negated === b.negated;
};

const evaluateLiteral = (literal: string, assignment: Record<string, boolean>) => {
  const normalized = normalizeLiteral(literal);
  if (!normalized) return false;
  const negated = normalized.startsWith('!');
  const variable = negated ? normalized.slice(1) : normalized;
  const value = assignment[variable];
  return negated ? !value : value;
};

const buildRandomSatExample = () => {
  const variableCount = 4 + Math.floor(Math.random() * 3);
  const variables = Array.from({ length: variableCount }, (_, index) => `x${index + 1}`);
  const clauseCount = 3 + Math.floor(Math.random() * 3);

  const clauses = Array.from({ length: clauseCount }, () => {
    const literalCount = 2 + Math.floor(Math.random() * 2);
    const literals = Array.from({ length: literalCount }, () => {
      const variable = variables[Math.floor(Math.random() * variables.length)];
      return Math.random() > 0.5 ? variable : `!${variable}`;
    });
    return `(${literals.join(', ')})`;
  });

  return {
    variablesText: variables.join(', '),
    clausesText: clauses.join('\n'),
  };
};

const SATSolver = () => {
  const [variablesText, setVariablesText] = useState('x1, x2, x3, x4');
  const [clausesText, setClausesText] = useState('(x1, !x2, x3)\n(!x1, x2, x4)\n(x1, x2, !x3)');
  const [showCliqueReduction, setShowCliqueReduction] = useState(false);

  const handleRandomExample = () => {
    const example = buildRandomSatExample();
    setVariablesText(example.variablesText);
    setClausesText(example.clausesText);
  };

  const result = useMemo(() => {
    const variables = parseVariables(variablesText);
    const clauses = parseClauses(clausesText);
    const cliqueViewSize = 760;
    const cliqueCenter = cliqueViewSize / 2;
    const cliqueRadius = Math.max(250, Math.min(290, 180 + clauses.length * 12));

    if (variables.length === 0) {
      return { error: 'Provide at least one variable.', variables: [], clauses: [], satisfyingAssignments: [], truthRows: [] as Array<Record<string, boolean | string>>, witness: null as Record<string, boolean> | null };
    }

    const seen = new Set<string>();
    const uniqueVariables = variables.filter(variable => {
      if (seen.has(variable)) return false;
      seen.add(variable);
      return true;
    });

    const assignments: Record<string, boolean>[] = [];
    const totalRows = Math.pow(2, uniqueVariables.length);
    for (let mask = 0; mask < totalRows; mask += 1) {
      const assignment: Record<string, boolean> = {};
      uniqueVariables.forEach((variable, index) => {
        assignment[variable] = Boolean(mask & (1 << index));
      });
      assignments.push(assignment);
    }

    const truthRows = assignments.map(assignment => {
      const clauseResults = clauses.map(clause => clause.literals.some(literal => evaluateLiteral(literal, assignment)));
      const sat = clauseResults.every(Boolean);
      return { ...assignment, sat: sat ? 'SAT' : 'UNSAT', clauseResults };
    });

    const cliqueReduction = (() => {
      if (clauses.length === 0) {
        return {
          canReduce: false,
          message: 'Reduction cannot be made given this instance because there are no clauses.',
          vertices: [],
          edges: [],
          requiredCliqueSize: 0,
        } satisfies CliqueReduction;
      }

      if (clauses.some(clause => clause.literals.length === 0)) {
        return {
          canReduce: false,
          message: 'Reduction cannot be made given this instance because one or more clauses are empty.',
          vertices: [],
          edges: [],
          requiredCliqueSize: clauses.length,
        } satisfies CliqueReduction;
      }

      const vertices: CliqueVertex[] = clauses.flatMap((clause, clauseIndex) => {
        const angle = (clauseIndex / Math.max(1, clauses.length)) * Math.PI * 2 - Math.PI / 2;
        const baseX = cliqueCenter + cliqueRadius * Math.cos(angle);
        const baseY = cliqueCenter + cliqueRadius * Math.sin(angle);
        const tangentX = -Math.sin(angle);
        const tangentY = Math.cos(angle);
        const literalSpacing = Math.max(28, 16 + clause.literals.length * 6);

        return clause.literals.map((literal, literalIndex) => {
          const offset = (literalIndex - (clause.literals.length - 1) / 2) * literalSpacing;
          return {
            id: `c${clauseIndex}l${literalIndex}`,
            clauseIndex,
            literal,
            x: baseX + tangentX * offset,
            y: baseY + tangentY * offset,
          };
        });
      });

      const edges = vertices.flatMap(left => vertices.map(right => {
        if (left.id >= right.id || left.clauseIndex === right.clauseIndex) return null;
        return literalsAreCompatible(left.literal, right.literal) ? { source: left.id, target: right.id } : null;
      }).filter(Boolean) as Array<{ source: string; target: string }>);

      return {
        canReduce: true,
        message: `The formula is satisfiable if and only if this graph has a clique of size ${clauses.length}.`,
        vertices,
        edges,
        requiredCliqueSize: clauses.length,
      } satisfies CliqueReduction;
    })();

    const satisfyingAssignments = truthRows.filter(row => row.sat === 'SAT').map(row => {
      const assignment: Record<string, boolean> = {};
      uniqueVariables.forEach(variable => {
        assignment[variable] = Boolean(row[variable]);
      });
      return assignment;
    });

    return {
      error: null as string | null,
      variables: uniqueVariables,
      clauses,
      satisfyingAssignments,
      truthRows,
      witness: satisfyingAssignments[0] ?? null,
      cliqueReduction,
    };
  }, [variablesText, clausesText]);

  return (
    <Grid container spacing={3}>
      <Grid xs={12} md={5}>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <Paper elevation={0} sx={{ p: 2, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
            <Typography variant="h6" gutterBottom color="primary.main">Variables</Typography>
            <TextField fullWidth size="small" value={variablesText} onChange={(e) => setVariablesText(e.target.value)} helperText="Comma-separated variables, e.g. x1, x2, x3" />
          </Paper>
          <Paper elevation={0} sx={{ p: 2, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
            <Typography variant="h6" gutterBottom color="primary.main">CNF Clauses</Typography>
            <TextField fullWidth multiline rows={9} size="small" value={clausesText} onChange={(e) => setClausesText(e.target.value)} helperText="One clause per line. Separate literals with commas, |, or ∨. Use !x1 for negation." />
          </Paper>
          <Button variant="contained" onClick={handleRandomExample} sx={{ alignSelf: 'flex-start', fontWeight: 'bold' }}>
            Random Example
          </Button>
        </Box>
      </Grid>
      <Grid xs={12} md={7}>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3, height: '100%' }}>
          <Paper elevation={0} sx={{ p: 3, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
            <Typography variant="h5" color="primary.main" gutterBottom sx={{ fontWeight: 'bold' }}>SAT Summary</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
              This page brute-forces the truth table, highlights a satisfying witness if one exists, and lists how many assignments make the formula true.
            </Typography>
            <Grid container spacing={2}>
              <Grid xs={6} sm={3}><Paper sx={{ p: 2, bgcolor: 'grey.900' }}><Typography variant="caption" color="text.secondary">Variables</Typography><Typography variant="h6" color="primary.main">{result.variables.length}</Typography></Paper></Grid>
              <Grid xs={6} sm={3}><Paper sx={{ p: 2, bgcolor: 'grey.900' }}><Typography variant="caption" color="text.secondary">Clauses</Typography><Typography variant="h6" color="#42a5f5">{result.clauses.length}</Typography></Paper></Grid>
              <Grid xs={6} sm={3}><Paper sx={{ p: 2, bgcolor: 'grey.900' }}><Typography variant="caption" color="text.secondary">Witnesses</Typography><Typography variant="h6" color="#4caf50">{result.satisfyingAssignments.length}</Typography></Paper></Grid>
              <Grid xs={6} sm={3}><Paper sx={{ p: 2, bgcolor: 'grey.900' }}><Typography variant="caption" color="text.secondary">Status</Typography><Typography variant="h6" color={result.satisfyingAssignments.length > 0 ? '#4caf50' : '#f44336'}>{result.satisfyingAssignments.length > 0 ? 'SAT' : 'UNSAT'}</Typography></Paper></Grid>
            </Grid>
          </Paper>

          <Paper elevation={0} sx={{ flexGrow: 1, p: 3, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper', display: 'flex', flexDirection: 'column', minHeight: 0 }}>
            <Typography variant="h5" color="primary.main" gutterBottom sx={{ fontWeight: 'bold' }}>Truth Table</Typography>
            <Box sx={{ overflow: 'auto', minHeight: 0, border: '2px dashed', borderColor: 'divider', borderRadius: 2, bgcolor: 'grey.900', p: 2 }}>
              <Box sx={{ display: 'grid', gridTemplateColumns: `repeat(${result.variables.length + 2}, minmax(80px, 1fr))`, gap: 1, alignItems: 'center' }}>
                {result.variables.map(variable => <Typography key={variable} variant="subtitle2" color="text.secondary">{variable}</Typography>)}
                <Typography variant="subtitle2" color="text.secondary">Clauses</Typography>
                <Typography variant="subtitle2" color="text.secondary">Status</Typography>

                {result.truthRows.map((row, index) => (
                  <React.Fragment key={index}>
                    {result.variables.map(variable => (
                      <Typography key={`${index}-${variable}`} variant="body2" sx={{ color: '#fff' }}>{String(Boolean(row[variable]) ? 'T' : 'F')}</Typography>
                    ))}
                    <Typography variant="body2" sx={{ color: '#d1d5db' }}>
                      {(row as any).clauseResults.map((value: boolean) => (value ? 'T' : 'F')).join(' · ')}
                    </Typography>
                    <Typography variant="body2" sx={{ color: row.sat === 'SAT' ? '#4caf50' : '#f44336', fontWeight: 'bold' }}>{row.sat as string}</Typography>
                  </React.Fragment>
                ))}
              </Box>
            </Box>
            <Box sx={{ mt: 2, display: 'grid', gap: 1.25 }}>
              <Paper sx={{ p: 1.5, bgcolor: 'action.hover', border: '1px solid', borderColor: 'divider' }}>
                <Typography variant="subtitle2" color="text.secondary">Satisfying assignments</Typography>
                <Typography variant="body2" color="text.primary">
                  {result.satisfyingAssignments.length > 0 ? result.satisfyingAssignments.map(assignment => result.variables.map(variable => `${variable}=${assignment[variable] ? 'T' : 'F'}`).join(', ')).join(' | ') : 'None'}
                </Typography>
              </Paper>
              <Paper sx={{ p: 1.5, bgcolor: 'action.hover', border: '1px solid', borderColor: 'divider' }}>
                <Typography variant="subtitle2" color="text.secondary">Witness assignment</Typography>
                <Typography variant="body2" color="text.primary">
                  {result.witness ? result.variables.map(variable => `${variable}=${result.witness?.[variable] ? 'T' : 'F'}`).join(', ') : 'No satisfying assignment found'}
                </Typography>
              </Paper>
            </Box>

            <Paper sx={{ mt: 2, p: 2, borderRadius: 2, border: '1px solid', borderColor: 'divider', bgcolor: 'action.hover' }}>
              <Box sx={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 2, flexWrap: 'wrap' }}>
                <Box>
                  <Typography variant="subtitle1" sx={{ fontWeight: 'bold' }}>SAT to Clique Reduction</Typography>
                  <Typography variant="body2" color="text.secondary">
                    {result.cliqueReduction.message}
                  </Typography>
                </Box>
                <FormControlLabel
                  control={<Checkbox checked={showCliqueReduction} onChange={(e) => setShowCliqueReduction(e.target.checked)} />}
                  label="Show Clique reduction"
                />
              </Box>

              {showCliqueReduction && (
                <Box sx={{ mt: 2 }}>
                  {!result.cliqueReduction.canReduce ? (
                    <Paper sx={{ p: 2, bgcolor: 'rgba(244,67,54,0.1)', border: '1px solid', borderColor: 'error.main' }}>
                      <Typography variant="body2" color="error" sx={{ fontWeight: 'bold' }}>
                        {result.cliqueReduction.message}
                      </Typography>
                    </Paper>
                  ) : (
                    <>
                      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                        Each clause becomes a group of vertices. Pick one literal from each clause to form a clique.
                      </Typography>
                      <Box sx={{ overflow: 'auto', border: '2px dashed', borderColor: 'divider', borderRadius: 2, bgcolor: 'grey.900', p: 2 }}>
                        <svg viewBox="0 0 860 860" width="100%" height="500" preserveAspectRatio="xMidYMid meet">
                          <rect x="0" y="0" width="860" height="860" fill="#0b1220" />
                          {result.cliqueReduction.edges.map((edge, index) => {
                            const source = result.cliqueReduction.vertices.find(vertex => vertex.id === edge.source);
                            const target = result.cliqueReduction.vertices.find(vertex => vertex.id === edge.target);
                            if (!source || !target) return null;
                            return <line key={`${edge.source}-${edge.target}-${index}`} x1={source.x} y1={source.y} x2={target.x} y2={target.y} stroke="#64748b" strokeWidth="1.5" opacity="0.35" />;
                          })}
                          {result.cliqueReduction.vertices.map(vertex => (
                            <g key={vertex.id}>
                              <circle cx={vertex.x} cy={vertex.y} r="48" fill="#111827" stroke="#fdd835" strokeWidth="5" />
                              <text x={vertex.x} y={vertex.y - 60} textAnchor="middle" fontSize="14" fill="#cbd5e1">C{vertex.clauseIndex + 1}</text>
                              <text x={vertex.x} y={vertex.y} textAnchor="middle" fontSize="18" fill="#ffffff" fontWeight="bold" dominantBaseline="middle">{vertex.literal}</text>
                            </g>
                          ))}
                        </svg>
                      </Box>
                      <Box sx={{ mt: 2, display: 'grid', gap: 1.25 }}>
                        <Paper sx={{ p: 1.5, bgcolor: 'background.paper', border: '1px solid', borderColor: 'divider' }}>
                          <Typography variant="subtitle2" color="text.secondary">Required clique size</Typography>
                          <Typography variant="body2" color="text.primary">{result.cliqueReduction.requiredCliqueSize}</Typography>
                        </Paper>
                        <Paper sx={{ p: 1.5, bgcolor: 'background.paper', border: '1px solid', borderColor: 'divider' }}>
                          <Typography variant="subtitle2" color="text.secondary">Interpretation</Typography>
                          <Typography variant="body2" color="text.primary">The CNF is satisfiable exactly when the graph contains a clique with one vertex from each clause.</Typography>
                        </Paper>
                      </Box>
                    </>
                  )}
                </Box>
              )}
            </Paper>
          </Paper>
        </Box>
      </Grid>
    </Grid>
  );
};

export default SATSolver;
import React, { useState } from 'react';
import { Box, Button, Paper, Slider, CircularProgress, Typography } from '@mui/material';
import { Link } from 'react-router-dom';
import K12ProblemLayout from '../components/K12ProblemLayout';

const COLOR = '#c084fc';

const FactCard = ({ title, body }: { title: string; body: string }) => (
  <Box sx={{ p: 2, borderRadius: 2, bgcolor: `${COLOR}10`, border: `1px solid ${COLOR}40` }}>
    <Typography variant="subtitle2" sx={{ fontWeight: 'bold', color: COLOR }}>{title}</Typography>
    <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>{body}</Typography>
  </Box>
);

const definitionContent = (
  <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
    <Typography variant="body1">
      <strong>Algorithmic Decomposition</strong> is the insight that most real-world problems are actually several sub-problems tangled together. Instead of trying to solve physics, economics, scheduling, and game theory all at once — which creates an intractable mess — you decompose them into a pipeline of specialized algorithms.
    </Typography>
    <Typography variant="body1">
      Each stage uses the algorithm that's best suited to its sub-problem. The output of one stage becomes the input constraint for the next. This transforms an impossible combined problem into a chain of tractable ones.
    </Typography>
    <Box sx={{ p: 2, borderRadius: 2, bgcolor: 'rgba(255,255,255,0.05)', border: '1px dashed', borderColor: 'divider' }}>
      <Typography variant="body2" sx={{ fontStyle: 'italic', color: 'text.secondary' }}>
        Trying to solve a Mixed-Integer Non-Linear Problem (MINLP) combining all four complexity classes simultaneously would take longer than the age of the universe even for small inputs. Decomposition is the only way out.
      </Typography>
    </Box>
  </Box>
);

const realWorldContent = (
  <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
    <Typography variant="body1">
      Algorithmic pipelines are how modern civilization actually runs — hidden inside the software that manages cities, supply chains, financial markets, and the internet.
    </Typography>
    <FactCard title="Smart Water Grids" body="Singapore's national water authority (PUB) uses a multi-algorithm pipeline to manage the entire island's water supply in real time. It chains hydraulic simulation → allocation optimization → scheduling → pricing." />
    <FactCard title="Global Logistics" body="FedEx and UPS route millions of packages daily using pipelines: route optimization → load planning → vehicle scheduling → driver assignment. No single algorithm handles all of it." />
    <FactCard title="Financial Trading" body="Investment banks chain: risk models → portfolio optimizers → execution algorithms. The output of each stage constrains the search space for the next, making the overall problem solvable." />
    <FactCard title="Climate & Energy Policy" body="National energy labs use pipelines of physical simulations → economic models → policy optimization to model how different energy investments will play out over decades." />
    <FactCard title="Netflix & Streaming" body="Your recommendations come from a pipeline: collaborative filtering (who watches what you watch) → deep learning (content analysis) → A/B testing (what actually gets you to click)." />
  </Box>
);

const algorithmsContent = (
  <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
    <Typography variant="body1">
      The pipeline in this simulation chains four algorithms from four different complexity classes — a rare example of all four major complexity tiers appearing in one real-world system.
    </Typography>
    <Box sx={{ p: 2, borderRadius: 2, bgcolor: 'rgba(129, 199, 132, 0.1)', border: '1px solid #4caf5040' }}>
      <Typography variant="subtitle2" sx={{ fontWeight: 'bold', color: '#81c784' }}>Stage 1 — Max-Flow Min-Cut (Class P)</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>Polynomial time. Always fast. Finds the physical capacity ceiling of the aquifer pipe network — the absolute maximum that can be pumped without bursting pipes. Output: a capacity constraint passed to Stage 2.</Typography>
    </Box>
    <Box sx={{ p: 2, borderRadius: 2, bgcolor: 'rgba(255, 183, 77, 0.1)', border: '1px solid #ffb74d40' }}>
      <Typography variant="subtitle2" sx={{ fontWeight: 'bold', color: '#ffb74d' }}>Stage 2 — 0/1 Knapsack (Class NP-Complete)</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>Exponential worst case, but DP makes it tractable. Under the capacity constraint from Stage 1, selects the subset of farms that maximizes total crop value. Output: a list of approved farms passed to Stage 3.</Typography>
    </Box>
    <Box sx={{ p: 2, borderRadius: 2, bgcolor: 'rgba(192, 132, 252, 0.1)', border: '1px solid #c084fc40' }}>
      <Typography variant="subtitle2" sx={{ fontWeight: 'bold', color: '#c084fc' }}>Stage 3 — Graph Coloring (Class NP-Hard)</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>Exponential worst case, but approximations work well. Among the approved farms, assigns non-overlapping watering time slots so neighboring farms don't drain each other's wells simultaneously. Output: a schedule passed to Stage 4.</Typography>
    </Box>
    <Box sx={{ p: 2, borderRadius: 2, bgcolor: 'rgba(100, 181, 246, 0.1)', border: '1px solid #64b5f640' }}>
      <Typography variant="subtitle2" sx={{ fontWeight: 'bold', color: '#64b5f6' }}>Stage 4 — Nash Equilibrium (Class PPAD)</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>A fourth complexity class — proven to always have a solution but hard to compute exactly. Calculates the exact tax (tariff) for each farm that removes any financial incentive to cheat by overusing their allocation. Output: a stable, self-enforcing price schedule.</Typography>
    </Box>
  </Box>
);

const farms = [
  { id: 1, angle: 0, isSelected: true, color: '#ef4444' },
  { id: 2, angle: 60, isSelected: false, color: '#6b7280' },
  { id: 3, angle: 120, isSelected: true, color: '#3b82f6' },
  { id: 4, angle: 180, isSelected: true, color: '#10b981' },
  { id: 5, angle: 240, isSelected: false, color: '#6b7280' },
  { id: 6, angle: 300, isSelected: true, color: '#8b5cf6' },
];

const cx = 300;
const cy = 200;
const radius = 140;

export default function K12MasterClass() {
  const [pipelineStep, setPipelineStep] = useState(0);
  const [isSolving, setIsSolving] = useState(false);

  const [citySize, setCitySize] = useState(100);
  const [isScaling, setIsScaling] = useState(false);
  const [scaleTime, setScaleTime] = useState<number | null>(null);

  const handleSolve = () => {
    if (isSolving) return;
    setIsSolving(true);
    setPipelineStep(1);
    setTimeout(() => setPipelineStep(2), 2500);
    setTimeout(() => setPipelineStep(3), 5000);
    setTimeout(() => setPipelineStep(4), 7500);
    setTimeout(() => { setPipelineStep(5); setIsSolving(false); }, 10000);
  };

  const handleScaleSolve = () => {
    setIsScaling(true);
    setScaleTime(null);
    setTimeout(() => {
      setIsScaling(false);
      setScaleTime(300 + (citySize / 10000) * 1400);
    }, 1500);
  };

  const gameContent = (
    <Paper sx={{ p: 4, borderRadius: 3, bgcolor: 'rgba(255,255,255,0.03)', border: '1px solid', borderColor: 'divider' }}>
      <Typography variant="body1" sx={{ mb: 4 }}>
        Real-world resource management is messy. Instead of solving physics, scheduling, and economics all at once, modern computational solvers chain multiple specialized algorithms together — the output of one algorithm becomes the input constraint for the next. Click the button to watch the pipeline run!
      </Typography>

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, gap: 4 }}>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
          <Paper sx={{ p: 3, borderRadius: 3, bgcolor: '#1e1e1e', border: '1px solid', borderColor: 'divider' }}>
            <Typography variant="h6" sx={{ fontWeight: 'bold', color: 'text.secondary', mb: 2 }}>Aquifer Network</Typography>
            <Box sx={{ position: 'relative', width: '100%', height: 400, bgcolor: '#121212', borderRadius: 2, border: '2px dashed #424242', overflow: 'hidden' }}>
              <svg width="100%" height="100%" viewBox="0 0 600 400" preserveAspectRatio="xMidYMid meet">
                <defs>
                  <linearGradient id="water-flow" x1="0" y1="0" x2="600" y2="0" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stopColor="#4fc3f7" />
                    <stop offset="100%" stopColor="#0288d1" />
                  </linearGradient>
                  <style>{`@keyframes flowLoop { to { stroke-dashoffset: -24; } } .flowing-water { animation: flowLoop 0.4s linear infinite; }`}</style>
                </defs>

                {farms.map(farm => {
                  const rad = farm.angle * (Math.PI / 180);
                  const fx = cx + radius * Math.cos(rad);
                  const fy = cy + radius * Math.sin(rad);
                  const isPipeActive = pipelineStep >= 1 && (pipelineStep < 2 || farm.isSelected);
                  return (
                    <g key={`pipe-${farm.id}`}>
                      <line x1={cx} y1={cy} x2={fx} y2={fy} stroke={isPipeActive ? 'url(#water-flow)' : '#424242'} strokeWidth="4" />
                      {isPipeActive && <line className="flowing-water" x1={cx} y1={cy} x2={fx} y2={fy} stroke="rgba(255,255,255,0.5)" strokeWidth="2" strokeDasharray="12 12" />}
                      {pipelineStep >= 4 && farm.isSelected && (
                        <g transform={`translate(${(cx + fx) / 2}, ${(cy + fy) / 2})`}>
                          <circle r="14" fill="#ffb74d" stroke="#f57c00" strokeWidth="2" />
                          <text x="0" y="4" textAnchor="middle" fontSize="12" fontWeight="bold" fill="#121212">$</text>
                        </g>
                      )}
                    </g>
                  );
                })}

                <circle cx={cx} cy={cy} r="40" fill="#1565c0" stroke="#60a5fa" strokeWidth="4" />
                <text x={cx} y={cy + 5} textAnchor="middle" fill="#fff" fontSize="14" fontWeight="bold">Aquifer</text>

                {farms.map(farm => {
                  const rad = farm.angle * (Math.PI / 180);
                  const fx = cx + radius * Math.cos(rad);
                  const fy = cy + radius * Math.sin(rad);
                  let nodeColor = '#374151';
                  let strokeColor = '#64748b';
                  if (pipelineStep >= 2 && farm.isSelected) strokeColor = '#4caf50';
                  if (pipelineStep >= 3 && farm.isSelected) nodeColor = farm.color;
                  if (pipelineStep >= 2 && !farm.isSelected) { nodeColor = '#1e1e1e'; strokeColor = '#333'; }
                  return (
                    <g key={`farm-${farm.id}`}>
                      <circle cx={fx} cy={fy} r="25" fill={nodeColor} stroke={strokeColor} strokeWidth={pipelineStep >= 2 && farm.isSelected ? '4' : '2'} />
                      <text x={fx} y={fy + 5} textAnchor="middle" fill="#fff" fontSize="12" fontWeight="bold">F{farm.id}</text>
                    </g>
                  );
                })}
              </svg>
            </Box>
          </Paper>

          <Button variant="contained" onClick={handleSolve} disabled={isSolving || pipelineStep === 5} sx={{ py: 2, fontSize: '1.2rem', fontWeight: 'bold', bgcolor: '#c084fc', '&:hover': { bgcolor: '#a855f7' } }}>
            {isSolving ? 'Supercomputer Running Pipeline...' : (pipelineStep === 5 ? 'Pipeline Complete!' : 'Run Supercomputer Pipeline')}
          </Button>
        </Box>

        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          {[
            { step: 1, color: '#81c784', label: 'Step 1: The Physical Limit (Class P)', body: 'Using Max-Flow Min-Cut to find the absolute maximum capacity the aquifer pipes can safely handle without bursting.', caption: 'Capacity locked at 2,000 M-Gal!' },
            { step: 2, color: '#ffb74d', label: 'Step 2: Economic Allocation (Class NP-Complete)', body: 'Using 0/1 Knapsack to search subsets of farms, approving only the combination that maximizes total crop value under the capacity limit.', caption: 'Farms 1, 3, 4, 6 approved!' },
            { step: 3, color: '#c084fc', label: 'Step 3: Safe Scheduling (Class NP-Hard)', body: 'Using Graph Coloring to assign non-overlapping watering days so neighbors don\'t dry out each other\'s wells.', caption: 'Rotational colored time-slots assigned!' },
            { step: 4, color: '#64b5f6', label: 'Step 4: Game Theory Reality (Class PPAD)', body: 'Using Nash Equilibrium equations to calculate the exact tax (Tariff) needed to remove the financial incentive for farmers to cheat.', caption: 'Tax applied! System is stable.' },
          ].map(({ step, color, label, body, caption }) => (
            <Paper key={step} sx={{ p: 3, borderRadius: 3, bgcolor: pipelineStep >= step ? `rgba(${color === '#81c784' ? '129, 199, 132' : color === '#ffb74d' ? '255, 183, 77' : color === '#c084fc' ? '192, 132, 252' : '100, 181, 246'}, 0.1)` : '#1e1e1e', border: '2px solid', borderColor: pipelineStep >= step ? color : '#424242', transition: 'all 0.5s' }}>
              <Typography variant="h6" sx={{ color: pipelineStep >= step ? color : 'text.disabled', fontWeight: 'bold' }}>{label}</Typography>
              <Typography variant="body2" sx={{ color: pipelineStep >= step ? 'text.primary' : 'text.disabled', mt: 1 }}>{body}</Typography>
              {pipelineStep === step && <Typography variant="caption" sx={{ color, fontWeight: 'bold', display: 'block', mt: 1 }}>{caption}</Typography>}
              {pipelineStep > step && <Typography variant="caption" sx={{ color, fontWeight: 'bold', display: 'block', mt: 1 }}>{caption}</Typography>}
            </Paper>
          ))}
        </Box>
      </Box>
    </Paper>
  );

  const howFastContent = (
    <Box>
      <Box sx={{ mb: 4, textAlign: 'center' }}>
        <Typography variant="body1" sx={{ maxWidth: 800, mx: 'auto', mb: 3 }}>
          What if we tried to solve the physics, scheduling, economics, and game theory all at the exact same time? It creates an impossible math equation called a <strong>Mixed-Integer Non-Linear Problem (MINLP)</strong>. Watch why pipelining is the only way to save a massive city!
        </Typography>

        <Box sx={{ maxWidth: 600, mx: 'auto', p: 3, bgcolor: '#1e1e1e', borderRadius: 3, border: '1px solid #424242' }}>
          <Typography variant="h6" sx={{ fontWeight: 'bold', mb: 2 }}>Grow the City</Typography>
          <Slider
            value={citySize}
            onChange={(_, val) => { setCitySize(val as number); setScaleTime(null); }}
            min={100} max={10000} step={100}
            sx={{ color: '#c084fc' }}
          />
          <Typography variant="h5" sx={{ mt: 1, fontWeight: 'bold', color: 'text.primary' }}>
            {citySize.toLocaleString()} Farms
          </Typography>
        </Box>
      </Box>

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, gap: 4 }}>
        <Paper sx={{ p: 4, borderRadius: 3, bgcolor: 'rgba(229, 115, 115, 0.1)', border: '2px solid #ef5350' }}>
          <Typography variant="h5" sx={{ fontWeight: 'bold', color: '#ef5350', mb: 1 }}>Approach A: Monolithic MINLP</Typography>
          <Typography variant="body1" sx={{ mb: 3 }}>Try to solve all four complexity layers at the exact same time without breaking them apart.</Typography>
          <Typography variant="body2" sx={{ fontWeight: 'bold', color: '#ef5350', mb: 1 }}>Supercomputer Execution Time:</Typography>
          <Typography variant="h4" sx={{ fontWeight: 'bold', color: '#ef5350' }}>
            {citySize > 10 ? 'Trillions of Years 🌌' : 'Centuries'}
          </Typography>
          <Typography variant="body2" sx={{ color: '#ef5350', fontWeight: 'bold', mt: 3 }}>
            Error: A single non-linear variable change invalidates the entire continuous physics state. The search space is infinitely vast.
          </Typography>
        </Paper>

        <Paper sx={{ p: 4, borderRadius: 3, bgcolor: 'rgba(192, 132, 252, 0.1)', border: '2px solid #c084fc' }}>
          <Typography variant="h5" sx={{ fontWeight: 'bold', color: '#c084fc', mb: 1 }}>Approach B: The Pipeline</Typography>
          <Typography variant="body1" sx={{ mb: 3 }}>Slice the problem into P → NP-C → NP-H → PPAD, passing constraints sequentially.</Typography>
          <Button
            variant="contained"
            onClick={handleScaleSolve}
            disabled={isScaling}
            sx={{ py: 1.5, px: 3, fontSize: '1.1rem', fontWeight: 'bold', bgcolor: '#c084fc', '&:hover': { bgcolor: '#a855f7' }, color: 'white', width: '100%', mb: 2 }}
          >
            {isScaling ? 'Chaining Algorithms...' : 'Run Pipeline Execution'}
          </Button>
          <Box sx={{ height: 80, display: 'flex', alignItems: 'center', justifyContent: 'center', bgcolor: '#1e1e1e', borderRadius: 2, border: '1px solid #424242' }}>
            {isScaling ? (
              <CircularProgress sx={{ color: '#c084fc' }} />
            ) : (
              <Typography variant="h3" sx={{ fontWeight: 'bold', color: scaleTime ? '#c084fc' : 'text.disabled' }}>
                {scaleTime ? `${(scaleTime / 1000).toFixed(3)} sec` : '0.000 sec'}
              </Typography>
            )}
          </Box>
          {scaleTime && (
            <Typography variant="body2" sx={{ color: '#c084fc', fontWeight: 'bold', mt: 1, textAlign: 'center' }}>
              Solved! By letting each algorithm do what it does best, the massive city is saved in seconds!
            </Typography>
          )}
          {scaleTime && (
            <Box sx={{ mt: 3, textAlign: 'center' }}>
              <Button
                component={Link}
                to="/problems/pump-scheduling"
                variant="outlined"
                sx={{ color: '#c084fc', borderColor: '#c084fc', '&:hover': { bgcolor: 'rgba(192, 132, 252, 0.1)', borderColor: '#a855f7' }, fontWeight: 'bold' }}
              >
                Explore the Professional DP Solver
              </Button>
            </Box>
          )}
        </Paper>
      </Box>
    </Box>
  );

  return (
    <K12ProblemLayout
      bannerTitle="Level 4: The Master Class"
      title="The Integration Pipeline"
      accentColor={COLOR}
      scenarioText="Managing an entire aquifer district is too complex for any single algorithm. Watch how a supercomputer chains together four different algorithms — each solving what it's best at — to handle a problem no single approach could touch."
      game={gameContent}
      definition={definitionContent}
      realWorld={realWorldContent}
      algorithms={algorithmsContent}
      howFast={howFastContent}
    />
  );
}

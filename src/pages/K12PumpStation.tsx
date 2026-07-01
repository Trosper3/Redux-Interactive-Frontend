import React, { useState } from 'react';
import { Box, Button, Paper, Slider, CircularProgress, Switch, Typography } from '@mui/material';
import PowerIcon from '@mui/icons-material/Power';
import K12ProblemLayout from '../components/K12ProblemLayout';

const COLOR = '#ef5350';

const FactCard = ({ title, body }: { title: string; body: string }) => (
  <Box sx={{ p: 2, borderRadius: 2, bgcolor: `${COLOR}10`, border: `1px solid ${COLOR}40` }}>
    <Typography variant="subtitle2" sx={{ fontWeight: 'bold', color: COLOR }}>{title}</Typography>
    <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>{body}</Typography>
  </Box>
);

const definitionContent = (
  <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
    <Typography variant="body1">
      The <strong>Optimal Pump Scheduling</strong> problem asks: which pumps should be ON and which should be OFF during each hour of a 24-hour day, to meet the city's water demand while spending as little on electricity as possible?
    </Typography>
    <Typography variant="body1">
      This is <strong>NP-Hard</strong>: a 24-hour schedule with <em>n</em> pumps has 2^(n × 24) possible combinations — a number that becomes astronomically large very quickly. But Dynamic Programming on the time axis makes it tractable by solving one hour at a time.
    </Typography>
    <Box sx={{ p: 2, borderRadius: 2, bgcolor: 'rgba(255,255,255,0.05)', border: '1px dashed', borderColor: 'divider' }}>
      <Typography variant="body2" sx={{ fontStyle: 'italic', color: 'text.secondary' }}>
        NP-Hard means "at least as hard as the hardest problems in NP." Unlike NP-Complete, an NP-Hard problem doesn't even have to be easy to check — the solution verification itself can be hard.
      </Typography>
    </Box>
  </Box>
);

const realWorldContent = (
  <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
    <Typography variant="body1">
      Pump scheduling is one of the most economically important optimization problems in civil infrastructure. Real cities run software like this every night.
    </Typography>
    <FactCard title="Municipal Water Utilities" body="The City of Austin, TX saved $4.7 million per year by optimizing their pump schedules. Most large water utilities now run automated scheduling software to minimize electricity costs." />
    <FactCard title="Power Grids — Unit Commitment" body="Power companies face the same problem: which generators to run each hour to meet demand at minimum fuel cost. This 'Unit Commitment' problem is one of the most studied in operations research." />
    <FactCard title="Building HVAC Systems" body="Skyscrapers schedule their cooling chillers to run heavily at night (when electricity is cheap) and store 'cold' in ice banks, releasing it during expensive daytime peak hours." />
    <FactCard title="Data Centers" body="Tech companies like Google and Microsoft schedule computation-intensive jobs to run during off-peak hours when electricity costs less and the grid uses more renewable energy." />
    <FactCard title="Industrial Manufacturing" body="Factories with energy-intensive processes (smelting, chemical processing) schedule operations to avoid peak demand charges, which can add 30–40% to energy bills." />
  </Box>
);

const algorithmsContent = (
  <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
    <Typography variant="body1">
      Because this is NP-Hard, the full brute-force approach is hopeless at any real scale. Researchers have developed several algorithmic strategies to make it tractable.
    </Typography>
    <FactCard
      title="Brute Force — Hopeless Beyond Small Inputs"
      body="Check all 2^(pumps × 24) combinations. With just 10 pumps, that's 2^240 combinations — more than the number of atoms in the observable universe. A supercomputer would need longer than the age of the universe."
    />
    <FactCard
      title="Dynamic Programming (DP) — The Practical Shortcut"
      body="Solve the problem one hour at a time. At each hour, only keep track of the cheapest way to reach each possible 'water tank level' state. The key insight: you never need to look more than one hour ahead. Complexity: O(24 × tank_states × pump_combos)."
    />
    <FactCard
      title="Mixed-Integer Linear Programming (MILP)"
      body="Industry-standard solvers like Gurobi and CPLEX use branch-and-bound search with linear relaxations. They can solve pump scheduling for real utility networks with hundreds of pumps to provable optimality."
    />
    <FactCard
      title="Metaheuristics — Intelligent Guessing"
      body="Genetic algorithms, simulated annealing, and particle swarm optimization find excellent (not always perfect) solutions very quickly by 'learning' which combinations tend to be good and exploring from there."
    />
    <Box sx={{ p: 2, borderRadius: 2, bgcolor: `${COLOR}10`, border: `1px solid ${COLOR}40` }}>
      <Typography variant="subtitle2" sx={{ fontWeight: 'bold', color: COLOR }}>The DP Key Insight</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
        DP works here because the problem has "optimal substructure" — the cheapest 24-hour schedule always contains the cheapest 23-hour prefix. This lets us build the solution incrementally without ever checking the full combination space.
      </Typography>
    </Box>
  </Box>
);

const formatBruteForceTime = (combinations: number) => {
  const checksPerSecond = 1_000_000_000;
  const seconds = combinations / checksPerSecond;
  if (seconds < 1) return `${(seconds * 1000).toFixed(1)} milliseconds`;
  if (seconds < 60) return `${seconds.toFixed(1)} seconds`;
  if (seconds < 3600) return `${(seconds / 60).toFixed(1)} minutes`;
  if (seconds < 86400) return `${(seconds / 3600).toFixed(1)} hours`;
  const years = seconds / 31536000;
  if (years < 1) return `${(seconds / 86400).toFixed(1)} days`;
  if (years < 1000) return `${years.toFixed(0)} Years`;
  if (years < 1_000_000) return `${(years / 1000).toFixed(1)} Thousand Years`;
  if (years < 1_000_000_000) return `${(years / 1_000_000).toFixed(1)} Million Years`;
  if (years < 1_000_000_000_000) return `${(years / 1_000_000_000).toFixed(1)} Billion Years`;
  if (years < 1_000_000_000_000_000) return `${(years / 1_000_000_000_000).toFixed(1)} Trillion Years`;
  return 'Longer than the age of the Universe! 🌌';
};

export default function K12PumpStation() {
  const [pumpA, setPumpA] = useState(false);
  const [pumpB, setPumpB] = useState(false);
  const [pumpC, setPumpC] = useState(false);
  const [pumpD, setPumpD] = useState(false);
  const [pumpE, setPumpE] = useState(false);

  const demand = 12000;
  const flowA = 8000; const costA = 15;
  const flowB = 5000; const costB = 8;
  const flowC = 4000; const costC = 6;
  const flowD = 3000; const costD = 5;
  const flowE = 2000; const costE = 4;

  const currentFlow = (pumpA ? flowA : 0) + (pumpB ? flowB : 0) + (pumpC ? flowC : 0) + (pumpD ? flowD : 0) + (pumpE ? flowE : 0);
  const currentCost = (pumpA ? costA : 0) + (pumpB ? costB : 0) + (pumpC ? costC : 0) + (pumpD ? costD : 0) + (pumpE ? costE : 0);
  const isMeetingDemand = currentFlow >= demand;
  const isCheapest = !pumpA && pumpB && pumpC && pumpD && !pumpE;

  const [pumpCount, setPumpCount] = useState(3);
  const [isSolving, setIsSolving] = useState(false);
  const [solveTime, setSolveTime] = useState<number | null>(null);

  const combinationsPerHour = Math.pow(2, pumpCount);
  const totalCombinations = Math.pow(combinationsPerHour, 24);
  const dpOperations = 24 * 100 * combinationsPerHour;

  const handleSolve = () => {
    setIsSolving(true);
    setSolveTime(null);
    const thinkTime = 200 * Math.pow(1.19, pumpCount - 3);
    setTimeout(() => { setIsSolving(false); setSolveTime(thinkTime); }, thinkTime);
  };

  const gameContent = (
    <Paper sx={{ p: 4, borderRadius: 3, bgcolor: 'rgba(255,255,255,0.03)', border: '1px solid', borderColor: 'divider' }}>
      <Typography variant="body1" sx={{ mb: 4 }}>
        <strong>How to play:</strong> Toggle the pumps ON or OFF. The city needs exactly <strong>{demand.toLocaleString()} GPM</strong> right now. Can you find the cheapest combination of pumps that meets the demand?
      </Typography>

      <Box sx={{ position: 'relative', width: '100%', minHeight: 350, bgcolor: '#121212', borderRadius: 2, border: '2px dashed #424242', display: 'flex', flexWrap: 'wrap', p: 4, gap: 4, justifyContent: 'center', alignItems: 'center' }}>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          {[
            { name: 'Pump A', flow: flowA, cost: costA, state: pumpA, setter: setPumpA },
            { name: 'Pump B', flow: flowB, cost: costB, state: pumpB, setter: setPumpB },
            { name: 'Pump C', flow: flowC, cost: costC, state: pumpC, setter: setPumpC },
            { name: 'Pump D', flow: flowD, cost: costD, state: pumpD, setter: setPumpD },
            { name: 'Pump E', flow: flowE, cost: costE, state: pumpE, setter: setPumpE },
          ].map((p, i) => (
            <Paper key={i} sx={{ p: 2, display: 'flex', alignItems: 'center', gap: 2, border: '2px solid', borderColor: p.state ? '#4caf50' : '#424242', bgcolor: p.state ? 'rgba(76, 175, 80, 0.1)' : '#1e1e1e', minWidth: 300 }}>
              <Box sx={{ bgcolor: p.state ? '#4caf50' : '#424242', color: '#fff', p: 1, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <PowerIcon />
              </Box>
              <Box sx={{ flexGrow: 1 }}>
                <Typography variant="subtitle1" sx={{ fontWeight: 'bold' }}>{p.name}</Typography>
                <Typography variant="body2" color="text.secondary">Flow: {p.flow.toLocaleString()} GPM | Cost: ${p.cost}</Typography>
              </Box>
              <Switch color="success" checked={p.state} onChange={(e) => p.setter(e.target.checked)} />
            </Paper>
          ))}
        </Box>

        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
          <Paper sx={{ p: 3, borderRadius: 3, textAlign: 'center', border: '2px solid', borderColor: isMeetingDemand ? '#81c784' : '#e57373', bgcolor: isMeetingDemand ? 'rgba(129, 199, 132, 0.1)' : 'rgba(229, 115, 115, 0.1)', width: 220 }}>
            <Typography variant="subtitle2" sx={{ fontWeight: 'bold', color: isMeetingDemand ? '#81c784' : '#e57373' }}>
              {isMeetingDemand ? 'Demand Met!' : 'Not Enough Water!'}
            </Typography>
            <Typography variant="h3" sx={{ fontWeight: 'bold', color: isMeetingDemand ? '#a5d6a7' : '#ef5350', mt: 1 }}>
              {currentFlow.toLocaleString()}
            </Typography>
            <Typography variant="body2" color="text.secondary">GPM Flowing</Typography>
          </Paper>

          <Paper sx={{ p: 3, borderRadius: 3, textAlign: 'center', border: '2px solid', borderColor: (isMeetingDemand && isCheapest) ? '#ffb74d' : '#424242', bgcolor: (isMeetingDemand && isCheapest) ? 'rgba(255, 183, 77, 0.1)' : '#1e1e1e', width: 220 }}>
            <Typography variant="subtitle2" sx={{ fontWeight: 'bold', color: (isMeetingDemand && isCheapest) ? '#ffb74d' : 'text.secondary' }}>
              {(isMeetingDemand && isCheapest) ? 'Cheapest Setup!' : 'Current Cost'}
            </Typography>
            <Typography variant="h3" sx={{ fontWeight: 'bold', color: (isMeetingDemand && isCheapest) ? '#ffcc80' : 'text.primary', mt: 1 }}>
              ${currentCost}
            </Typography>
            <Typography variant="body2" color="text.secondary">Per Hour</Typography>
          </Paper>
        </Box>
      </Box>
    </Paper>
  );

  const howFastContent = (
    <Box>
      <Box sx={{ mb: 4, textAlign: 'center' }}>
        <Typography variant="body1" sx={{ maxWidth: 800, mx: 'auto', mb: 3 }}>
          Finding the cheapest schedule for a full <strong>24-hour cycle</strong> causes a Combinatorial Explosion. Watch what happens to the math when you add more pumps!
        </Typography>

        <Box sx={{ maxWidth: 600, mx: 'auto', p: 3, bgcolor: '#1e1e1e', borderRadius: 3, border: '1px solid #424242' }}>
          <Typography variant="h6" sx={{ fontWeight: 'bold', mb: 2 }}>Build More Pumps</Typography>
          <Slider
            value={pumpCount}
            onChange={(_, val) => { setPumpCount(val as number); setSolveTime(null); }}
            min={1} max={25} step={1}
            sx={{ color: '#29b6f6' }}
          />
          <Typography variant="h5" sx={{ mt: 1, fontWeight: 'bold', color: 'text.primary' }}>
            {pumpCount} Pumps Active
          </Typography>
        </Box>
      </Box>

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, gap: 4 }}>
        <Paper sx={{ p: 4, borderRadius: 3, bgcolor: 'rgba(229, 115, 115, 0.1)', border: '2px solid #ef5350' }}>
          <Typography variant="h5" sx={{ fontWeight: 'bold', color: '#ef5350', mb: 1 }}>Approach A: Brute Force</Typography>
          <Typography variant="body1" sx={{ mb: 3 }}>Check every possible 24-hour combination from start to finish. (Pure guessing).</Typography>
          <Box sx={{ p: 2, bgcolor: 'rgba(0,0,0,0.3)', borderRadius: 2, border: '1px dashed #ef5350', mb: 3 }}>
            <Typography variant="body2" color="text.secondary">Total Combinations to Check:</Typography>
            <Typography variant="h5" sx={{ fontWeight: 'bold', color: '#e57373' }}>
              {totalCombinations > 1e6 ? totalCombinations.toExponential(2) : totalCombinations.toLocaleString()}
            </Typography>
          </Box>
          <Typography variant="body2" sx={{ fontWeight: 'bold', color: '#ef5350', mb: 1 }}>
            Supercomputer Time (1 Billion checks/sec):
          </Typography>
          <Typography variant="h4" sx={{ fontWeight: 'bold', color: '#ef5350' }}>
            {formatBruteForceTime(totalCombinations)}
          </Typography>
        </Paper>

        <Paper sx={{ p: 4, borderRadius: 3, bgcolor: 'rgba(129, 199, 132, 0.1)', border: '2px solid #4caf50' }}>
          <Typography variant="h5" sx={{ fontWeight: 'bold', color: '#81c784', mb: 1 }}>Approach B: Dynamic Programming</Typography>
          <Typography variant="body1" sx={{ mb: 3 }}>Take a shortcut: only look 1 hour ahead and save the cheapest paths!</Typography>
          <Box sx={{ p: 2, bgcolor: 'rgba(0,0,0,0.3)', borderRadius: 2, border: '1px dashed #4caf50', mb: 3 }}>
            <Typography variant="body2" color="text.secondary">DP Operations to Check:</Typography>
            <Typography variant="h5" sx={{ fontWeight: 'bold', color: '#a5d6a7' }}>
              {dpOperations > 1e6 ? dpOperations.toExponential(2) : dpOperations.toLocaleString()}
            </Typography>
          </Box>
          <Button
            variant="contained"
            onClick={handleSolve}
            disabled={isSolving}
            sx={{ py: 1.5, px: 3, fontSize: '1.1rem', fontWeight: 'bold', bgcolor: '#4caf50', '&:hover': { bgcolor: '#388e3c' }, color: 'white', width: '100%', mb: 2 }}
          >
            {isSolving ? 'Supercomputer Thinking...' : 'Auto-Solve using DP Shortcut'}
          </Button>
          <Box sx={{ height: 80, display: 'flex', alignItems: 'center', justifyContent: 'center', bgcolor: '#1e1e1e', borderRadius: 2, border: '1px solid #424242' }}>
            {isSolving ? (
              <CircularProgress color="success" />
            ) : (
              <Typography variant="h3" sx={{ fontWeight: 'bold', color: solveTime ? (solveTime > 5000 ? '#ffb74d' : '#81c784') : 'text.disabled' }}>
                {solveTime ? `${(solveTime / 1000).toFixed(3)} sec` : '0.000 sec'}
              </Typography>
            )}
          </Box>
          {solveTime && (
            <Typography variant="body2" sx={{ color: solveTime > 5000 ? '#ffb74d' : '#81c784', fontWeight: 'bold', mt: 1, textAlign: 'center' }}>
              {solveTime > 5000 ? 'Solved! But notice how even DP is starting to struggle — the shortcut has its limits too.' : 'Solved! The DP shortcut successfully bypassed the Brute Force limits.'}
            </Typography>
          )}
        </Paper>
      </Box>
    </Box>
  );

  return (
    <K12ProblemLayout
      bannerTitle="Level 3: The 24-Hour Pump Station"
      title="The 24-Hour Pump Station"
      accentColor={COLOR}
      scenarioText="Running water pumps takes enormous electricity. Electricity costs more during the day than at night. Your job: find the cheapest combination of pumps to run right now that still meets the city's water demand."
      game={gameContent}
      definition={definitionContent}
      realWorld={realWorldContent}
      algorithms={algorithmsContent}
      howFast={howFastContent}
    />
  );
}

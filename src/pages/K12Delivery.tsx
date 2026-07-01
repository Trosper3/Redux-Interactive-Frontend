import React, { useState } from 'react';
import { Box, Button, Paper, Slider, CircularProgress, Typography } from '@mui/material';
import LocalShippingIcon from '@mui/icons-material/LocalShipping';
import K12ProblemLayout from '../components/K12ProblemLayout';

const COLOR = '#ffb74d';

const FactCard = ({ title, body }: { title: string; body: string }) => (
  <Box sx={{ p: 2, borderRadius: 2, bgcolor: `${COLOR}10`, border: `1px solid ${COLOR}40` }}>
    <Typography variant="subtitle2" sx={{ fontWeight: 'bold', color: COLOR }}>{title}</Typography>
    <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>{body}</Typography>
  </Box>
);

const definitionContent = (
  <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
    <Typography variant="body1">
      The <strong>Subset Sum</strong> problem asks: given a collection of numbers, can you find a subset that adds up to <em>exactly</em> a target value? It seems simple — just try combinations! — but the number of combinations to check doubles with every item you add.
    </Typography>
    <Typography variant="body1">
      This is one of the 21 original <strong>NP-Complete</strong> problems identified by Richard Karp in 1972. NP-Complete has a strange property: checking a solution is instant (just add the numbers), but <em>finding</em> a solution is believed to be fundamentally hard.
    </Typography>
    <Box sx={{ p: 2, borderRadius: 2, bgcolor: 'rgba(255,255,255,0.05)', border: '1px dashed', borderColor: 'divider' }}>
      <Typography variant="body2" sx={{ fontStyle: 'italic', color: 'text.secondary' }}>
        If you could prove a fast algorithm exists for Subset Sum, you would simultaneously prove fast algorithms exist for hundreds of other NP-Complete problems — and win a $1,000,000 Millennium Prize.
      </Typography>
    </Box>
  </Box>
);

const realWorldContent = (
  <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
    <Typography variant="body1">
      Any time someone needs to select items from a list to hit an exact total, they're solving Subset Sum. It shows up constantly in logistics, finance, and science.
    </Typography>
    <FactCard title="Cargo Loading" body="Shipping companies need to fill containers and ships to their exact weight capacity limit. Too little and they're leaving money behind; too much and they violate regulations." />
    <FactCard title="Financial Reconciliation" body="Accountants use Subset Sum when matching transaction amounts — finding which set of charges adds up to a discrepancy in the books." />
    <FactCard title="Medicine & Drug Dosing" body="Pharmacists sometimes need to combine available pill sizes to hit an exact therapeutic dose for a patient with a specific weight or condition." />
    <FactCard title="Cybersecurity (History)" body="The 'Knapsack cryptosystem' was one of the first public-key encryption systems. It was based on the difficulty of Subset Sum — though it was eventually broken." />
    <FactCard title="Cutting Stock Problems" body="Factories cutting materials (metal sheets, fabric, lumber) use Subset Sum variants to minimize waste when filling orders of specific lengths." />
  </Box>
);

const algorithmsContent = (
  <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
    <Typography variant="body1">
      Because Subset Sum is NP-Complete, no one has found a fast algorithm that works for all cases. Computer scientists have developed several clever approaches for different situations.
    </Typography>
    <FactCard
      title="Brute Force — Try Everything"
      body="Check every possible subset. There are 2ⁿ subsets for n items — with 30 trucks that's over a billion combinations. Doubles with every item added. Only practical for tiny inputs."
    />
    <FactCard
      title="Dynamic Programming — The Smart Table"
      body="Build a table bottom-up: for each item, update which target sums are reachable. Complexity: O(n × target) — called 'pseudo-polynomial' because it depends on the target value. Very fast when the target is small."
    />
    <FactCard
      title="Meet-in-the-Middle — Split and Search"
      body="Split the items into two halves, enumerate all subset sums of each half, then look for pairs that combine to the target. Cuts 2ⁿ down to 2^(n/2) — turning billions into thousands."
    />
    <FactCard
      title="Approximation Algorithms — Close Enough"
      body="FPTAS (Fully Polynomial-Time Approximation Scheme) finds a solution within any desired percentage of optimal in polynomial time. If exact is too hard, 'within 1%' often works just as well in practice."
    />
    <Box sx={{ p: 2, borderRadius: 2, bgcolor: `${COLOR}10`, border: `1px solid ${COLOR}40` }}>
      <Typography variant="subtitle2" sx={{ fontWeight: 'bold', color: COLOR }}>The Key Insight</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
        Verification is easy, finding is hard. You can check a solution in milliseconds. Finding the solution from scratch might take years. This easy-to-check, hard-to-find property is the signature of NP-Complete problems.
      </Typography>
    </Box>
  </Box>
);

export default function K12Delivery() {
  const [trucks] = useState([5000, 10000, 15000, 7500, 12500, 20000]);
  const [selectedTrucks, setSelectedTrucks] = useState<number[]>([]);
  const targetVolume = 30000;
  const currentVolume = selectedTrucks.reduce((sum, index) => sum + trucks[index], 0);

  const [drivingTruck, setDrivingTruck] = useState<number | null>(null);
  const [splash, setSplash] = useState(false);

  const toggleTruck = (index: number) => {
    if (drivingTruck !== null) return;
    if (selectedTrucks.includes(index)) {
      setSelectedTrucks(selectedTrucks.filter(i => i !== index));
    } else {
      setDrivingTruck(index);
      setTimeout(() => {
        setSelectedTrucks(prev => [...prev, index]);
        setDrivingTruck(null);
        setSplash(true);
        setTimeout(() => setSplash(false), 300);
      }, 400);
    }
  };

  const [fleetSize, setFleetSize] = useState(20);
  const [isSolving, setIsSolving] = useState(false);
  const [solveTime, setSolveTime] = useState<number | null>(null);

  const handleSolve = () => {
    setIsSolving(true);
    setSolveTime(null);
    const baseDelay = 200;
    const exponentialFactor = Math.pow(1.12, fleetSize - 10);
    const thinkTime = Math.min(6000, baseDelay * exponentialFactor);
    setTimeout(() => { setIsSolving(false); setSolveTime(thinkTime); }, thinkTime);
  };

  const gameContent = (
    <Paper sx={{ p: 4, borderRadius: 3, bgcolor: 'rgba(255,255,255,0.03)', border: '1px solid', borderColor: 'divider' }}>
      <Typography variant="body1" sx={{ mb: 4 }}>
        <strong>How to play:</strong> Click the water trucks below to send them to the lab. Try to hit exactly <strong>{targetVolume.toLocaleString()} gallons</strong>. Too little and the experiments fail. Too much and the lab floods!
      </Typography>

      <Box sx={{ position: 'relative', width: '100%', minHeight: 350, bgcolor: '#121212', borderRadius: 2, border: '2px dashed #424242', display: 'flex', flexWrap: 'wrap', p: 4, gap: 4, justifyContent: 'center', alignItems: 'center' }}>
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2, maxWidth: 400, justifyContent: 'center' }}>
          {trucks.map((vol, i) => {
            const isSelected = selectedTrucks.includes(i);
            const isDriving = drivingTruck === i;
            return (
              <Paper
                key={i}
                onClick={() => toggleTruck(i)}
                sx={{
                  p: 2, borderRadius: 2,
                  cursor: isDriving ? 'default' : 'pointer',
                  bgcolor: (isSelected || isDriving) ? '#ffb74d' : '#1e1e1e',
                  color: (isSelected || isDriving) ? '#121212' : 'text.primary',
                  border: '2px solid',
                  borderColor: (isSelected || isDriving) ? '#f57c00' : '#424242',
                  textAlign: 'center',
                  transition: isDriving ? 'transform 0.4s ease-in, opacity 0.4s ease-in' : 'all 0.2s',
                  transform: isDriving ? 'translateX(120px) scale(0.8)' : (isSelected ? 'scale(0.95)' : 'scale(1)'),
                  opacity: isDriving ? 0 : 1,
                  width: 100,
                  position: 'relative',
                  zIndex: isDriving ? 10 : 1,
                }}
              >
                <LocalShippingIcon sx={{ fontSize: 40 }} />
                <Typography variant="subtitle2" sx={{ fontWeight: 'bold' }}>{vol.toLocaleString()} gal</Typography>
              </Paper>
            );
          })}
        </Box>

        <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2 }}>
          <Paper
            sx={{
              p: 2, borderRadius: 2, textAlign: 'center', width: 220,
              bgcolor: currentVolume === targetVolume ? 'rgba(129, 199, 132, 0.1)' : (currentVolume > targetVolume ? 'rgba(229, 115, 115, 0.1)' : '#1e1e1e'),
              border: '2px solid',
              borderColor: currentVolume === targetVolume ? '#81c784' : (currentVolume > targetVolume ? '#e57373' : '#424242'),
              transform: splash ? 'scale(1.05)' : 'scale(1)',
              transition: 'transform 0.15s ease-out',
            }}
          >
            <Typography variant="subtitle2" color={currentVolume === targetVolume ? '#81c784' : (currentVolume > targetVolume ? '#e57373' : 'text.secondary')} sx={{ fontWeight: 'bold' }}>
              {currentVolume === targetVolume ? 'Perfect Match!' : (currentVolume > targetVolume ? 'Overflow!' : 'Current Volume')}
            </Typography>
            <Typography variant="h4" color={currentVolume === targetVolume ? '#81c784' : (currentVolume > targetVolume ? '#ef5350' : 'text.primary')} sx={{ fontWeight: 'bold' }}>
              {currentVolume.toLocaleString()} gal
            </Typography>
          </Paper>

          <Box sx={{ width: 140, height: 250, border: '6px solid #374151', borderRadius: '12px 12px 24px 24px', position: 'relative', overflow: 'hidden', bgcolor: '#121212' }}>
            <Box
              sx={{
                position: 'absolute', bottom: 0, left: 0, right: 0,
                height: `${Math.min(100, (currentVolume / targetVolume) * 100)}%`,
                bgcolor: currentVolume > targetVolume ? '#ef5350' : '#29b6f6',
                transition: 'height 0.5s ease-in-out, background-color 0.5s',
                borderTop: '4px solid rgba(255,255,255,0.5)',
              }}
            />
            <Box sx={{ position: 'absolute', top: 0, left: 0, right: 0, height: '100%', borderTop: '4px dashed #ff9800', opacity: 0.8, pointerEvents: 'none' }} />
          </Box>
        </Box>
      </Box>
    </Paper>
  );

  const howFastContent = (
    <Box>
      <Box sx={{ mb: 4, textAlign: 'center' }}>
        <Typography variant="body1" sx={{ maxWidth: 800, mx: 'auto', mb: 3 }}>
          Did you notice how <strong>easy it is to check</strong> if you reached the target? You just add the numbers together!<br /><br />
          But <strong>finding</strong> the exact combination is much harder. As the fleet grows, the computer has to search through an exponentially exploding set of subsets. This is the signature of <strong>NP-Complete</strong>!
        </Typography>

        <Box sx={{ maxWidth: 600, mx: 'auto', p: 3, bgcolor: '#1e1e1e', borderRadius: 3, border: '1px solid #424242' }}>
          <Typography variant="h6" sx={{ fontWeight: 'bold', mb: 2 }}>Grow the Truck Fleet</Typography>
          <Slider
            value={fleetSize}
            onChange={(_, val) => { setFleetSize(val as number); setSolveTime(null); }}
            min={10} max={100} step={10}
            sx={{ color: '#ffb74d' }}
          />
          <Typography variant="h5" sx={{ mt: 1, fontWeight: 'bold', color: 'text.primary' }}>
            {fleetSize} Trucks in Fleet
          </Typography>
        </Box>
      </Box>

      <Box sx={{ maxWidth: 600, mx: 'auto' }}>
        <Paper sx={{ p: 4, borderRadius: 3, bgcolor: 'rgba(255, 183, 77, 0.1)', border: '2px solid #ffb74d' }}>
          <Typography variant="h5" sx={{ fontWeight: 'bold', color: '#ffb74d', mb: 1 }}>Combinatorial Search</Typography>
          <Typography variant="body1" sx={{ mb: 3 }}>The computer must systematically check combinations of trucks.</Typography>
          <Button
            variant="contained"
            onClick={handleSolve}
            disabled={isSolving}
            sx={{ py: 1.5, px: 3, fontSize: '1.1rem', fontWeight: 'bold', bgcolor: '#ffb74d', '&:hover': { bgcolor: '#f57c00' }, color: 'white', width: '100%', mb: 2 }}
          >
            {isSolving ? 'Checking Combinations...' : 'Auto-Find Exact Delivery'}
          </Button>
          <Box sx={{ height: 80, display: 'flex', alignItems: 'center', justifyContent: 'center', bgcolor: '#1e1e1e', borderRadius: 2, border: '1px solid #424242' }}>
            {isSolving ? (
              <CircularProgress color="warning" />
            ) : (
              <Typography variant="h3" sx={{ fontWeight: 'bold', color: solveTime ? (solveTime > 3000 ? '#e57373' : '#ffb74d') : 'text.disabled' }}>
                {solveTime ? `${(solveTime / 1000).toFixed(3)} sec` : '0.000 sec'}
              </Typography>
            )}
          </Box>
          {solveTime && (
            <Typography variant="body2" sx={{ color: solveTime > 3000 ? '#e57373' : '#ffb74d', fontWeight: 'bold', mt: 1, textAlign: 'center' }}>
              {solveTime > 3000 ? 'Wow, the computer is struggling to check all those combinations!' : 'Solved! Found the perfect subset.'}
            </Typography>
          )}
        </Paper>
      </Box>
    </Box>
  );

  return (
    <K12ProblemLayout
      bannerTitle="Level 2: The Exact Delivery"
      title="The Exact Delivery"
      accentColor={COLOR}
      scenarioText="A research lab needs a water delivery — but they need exactly the right amount. Too little and experiments fail. Too much and the lab floods. You have a yard full of trucks in different sizes. Can you pick the right combination?"
      game={gameContent}
      definition={definitionContent}
      realWorld={realWorldContent}
      algorithms={algorithmsContent}
      howFast={howFastContent}
    />
  );
}

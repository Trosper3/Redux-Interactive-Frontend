import React, { useState, useMemo } from 'react';
import { Box, Button, FormControlLabel, Paper, Slider, CircularProgress, Switch, Typography } from '@mui/material';
import K12ProblemLayout from '../components/K12ProblemLayout';

const calculateMaxFlow = (edgesConfig: { id: string, u: string, v: string, cap: number }[]) => {
  const nodes = ['S', 'A', 'B', 'C', 'D', 'E', 'T'];
  const cap: Record<string, Record<string, number>> = {};
  nodes.forEach(n => { cap[n] = {}; nodes.forEach(m => cap[n][m] = 0); });
  edgesConfig.forEach(e => { cap[e.u][e.v] += e.cap; });

  let flow = 0;
  const parent: Record<string, string | null> = {};

  const bfs = () => {
    nodes.forEach(n => parent[n] = null);
    parent['S'] = 'S';
    const q = ['S'];
    while (q.length > 0) {
      const u = q.shift()!;
      for (const v of nodes) {
        if (!parent[v] && cap[u][v] > 0) {
          parent[v] = u;
          if (v === 'T') return true;
          q.push(v);
        }
      }
    }
    return false;
  };

  while (bfs()) {
    let pathFlow = Infinity;
    for (let v = 'T'; v !== 'S'; v = parent[v]!) {
      const u = parent[v]!;
      pathFlow = Math.min(pathFlow, cap[u][v]);
    }
    for (let v = 'T'; v !== 'S'; v = parent[v]!) {
      const u = parent[v]!;
      cap[u][v] -= pathFlow;
      cap[v][u] += pathFlow;
    }
    flow += pathFlow;
  }

  // BFS from S in residual → R_s (nodes reachable from S)
  const visitedS = new Set<string>();
  const qs = ['S'];
  visitedS.add('S');
  while (qs.length > 0) {
    const u = qs.shift()!;
    for (const v of nodes) {
      if (!visitedS.has(v) && cap[u][v] > 0) {
        visitedS.add(v);
        qs.push(v);
      }
    }
  }

  // BFS from T backward in residual → R_t (nodes that can reach T)
  const visitedT = new Set<string>();
  const qt = ['T'];
  visitedT.add('T');
  while (qt.length > 0) {
    const v = qt.shift()!;
    for (const u of nodes) {
      if (!visitedT.has(u) && cap[u][v] > 0) {
        visitedT.add(u);
        qt.push(u);
      }
    }
  }

  // Standard cut: edges from R_s to complement of R_s
  const bottleneckEdges = edgesConfig.filter(e => visitedS.has(e.u) && !visitedS.has(e.v));
  // Optimal cut: edges where source ∈ R_s AND target ∈ R_t — guaranteed to be in every min-cut
  const optimalBottleneckEdges = edgesConfig.filter(e => visitedS.has(e.u) && visitedT.has(e.v));

  return {
    flow,
    bottleneckIds: new Set(bottleneckEdges.map(e => e.id)),
    optimalBottleneckIds: new Set(optimalBottleneckEdges.map(e => e.id)),
  };
};

const COLOR = '#81c784';

const FactCard = ({ title, body }: { title: string; body: string }) => (
  <Box sx={{ p: 2, borderRadius: 2, bgcolor: `${COLOR}10`, border: `1px solid ${COLOR}40` }}>
    <Typography variant="subtitle2" sx={{ fontWeight: 'bold', color: COLOR }}>{title}</Typography>
    <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>{body}</Typography>
  </Box>
);

const definitionContent = (
  <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
    <Typography variant="body1">
      The <strong>Maximum Flow / Minimum Cut</strong> problem asks: what is the greatest amount of "stuff" — water, internet traffic, electricity, cars — that can travel from a <em>source</em> to a <em>destination</em> through a network where every connection has a capacity limit?
    </Typography>
    <Typography variant="body1">
      The surprising answer is the <strong>Max-Flow Min-Cut Theorem</strong>: the maximum flow through any network is always exactly equal to the capacity of the smallest "cut" — the bottleneck set of edges that, if removed, would disconnect the source from the destination. Finding the bottleneck IS finding the answer.
    </Typography>
    <Box sx={{ p: 2, borderRadius: 2, bgcolor: 'rgba(255,255,255,0.05)', border: '1px dashed', borderColor: 'divider' }}>
      <Typography variant="body2" sx={{ fontStyle: 'italic', color: 'text.secondary' }}>
        This was independently proven in 1956 by Ford & Fulkerson, and separately by Elias, Feinstein & Shannon — one of the most elegant theorems in all of computer science.
      </Typography>
    </Box>
  </Box>
);

const realWorldContent = (
  <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
    <Typography variant="body1">
      Max-Flow is everywhere. Whenever something flows through a network with limits, someone is running a variation of this algorithm.
    </Typography>
    <FactCard title="City Water Systems" body="Every major city's water authority models their pipe network as a flow graph. Engineers use Max-Flow to find which pipes to upgrade and prevent shortages before they happen." />
    <FactCard title="The Internet" body="When you watch a YouTube video, it travels through dozens of routers. Each router uses flow algorithms to decide the fastest path, avoiding congestion — millions of times per second." />
    <FactCard title="Airlines & Transit" body="Airlines use flow algorithms to route passengers through connecting flights and maximize seats filled. Transit planners use it to optimize how many buses or trains to run on each line." />
    <FactCard title="Blood Supply Networks" body="The Red Cross uses flow optimization to route blood donations from collection centers to hospitals, making sure every drop goes where it's needed most." />
    <FactCard title="Computer Chip Design" body="VLSI circuit designers use Max-Flow to route wires on computer chips without crossings — the reason modern chips can have billions of transistors." />
  </Box>
);

const algorithmsContent = (
  <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
    <Typography variant="body1">
      All Max-Flow algorithms work by finding paths from the source to the destination and pushing flow along them until no more paths exist. They differ in <em>which path</em> they pick each round.
    </Typography>
    <FactCard
      title="Ford-Fulkerson (1956) — The Original"
      body="Find ANY path from source to sink with remaining capacity, push as much flow as possible, repeat. Simple and correct, but can be slow if it picks bad paths. Complexity: O(E × max_flow)."
    />
    <FactCard
      title="Edmonds-Karp (1972) — The Smart Version"
      body="Same idea as Ford-Fulkerson, but always picks the SHORTEST path first using BFS. This simple change guarantees fast performance on any graph. Complexity: O(VE²) — fully polynomial."
    />
    <FactCard
      title="Dinic's Algorithm (1970) — The Fast One"
      body="Groups all paths by their length into 'blocking flows' and processes them simultaneously. Much faster in practice. Complexity: O(V²E), and even better on special graph types."
    />
    <Box sx={{ p: 2, borderRadius: 2, bgcolor: 'rgba(244, 67, 54, 0.08)', border: `1px solid rgba(244, 67, 54, 0.4)` }}>
      <Typography variant="subtitle2" sx={{ fontWeight: 'bold', color: '#ef9a9a', mb: 0.5 }}>
        Optimal Bottleneck Identification — The Two-BFS Extension
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
        A single min-cut can be misleading: there are often multiple cuts with the same minimum capacity, and a pipe that appears in one cut may not appear in all of them. Upgrading such a pipe won't increase flow because another equally small cut still exists.
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
        The fix adds just two BFS passes after the max flow is computed:
      </Typography>
      <Box component="ul" sx={{ m: 0, pl: 2.5 }}>
        <Typography component="li" variant="body2" color="text.secondary">
          <strong style={{ color: '#ef9a9a' }}>BFS from S</strong> in the residual graph → finds <em>R_s</em>, the set of nodes still reachable from the source.
        </Typography>
        <Typography component="li" variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
          <strong style={{ color: '#ef9a9a' }}>BFS from T backward</strong> in the residual graph → finds <em>R_t</em>, the set of nodes that can still reach the destination.
        </Typography>
      </Box>
      <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
        An edge belongs to <strong>every</strong> minimum cut if and only if its source is in R_s <em>and</em> its target is in R_t. Only these edges are guaranteed to increase flow when upgraded — any other "bottleneck" pipe may be a red herring left over from one particular cut that doesn't represent the full picture.
      </Typography>
      <Typography variant="body2" sx={{ mt: 1, color: '#ef9a9a', fontWeight: 'bold' }}>
        Still firmly in Class P: the two extra BFS passes each cost only O(V + E), adding essentially nothing to the O(VE²) total of Edmonds-Karp.
      </Typography>
    </Box>
    <Box sx={{ p: 2, borderRadius: 2, bgcolor: `${COLOR}10`, border: `1px solid ${COLOR}40` }}>
      <Typography variant="subtitle2" sx={{ fontWeight: 'bold', color: COLOR }}>Why this is in Class P</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
        All these algorithms run in polynomial time — meaning as the network doubles in size, the time grows by a manageable, predictable amount. There's no combinatorial explosion. This puts Max-Flow firmly in the "easy" category of computer science.
      </Typography>
    </Box>
  </Box>
);

const INITIAL_CAPS: Record<string, number> = {
  e1: 60, e2: 60, e3: 60,
  e4: 20, e5: 20, e6: 20, e7: 20,
  e8: 80, e9: 80,
};
const TARGET_FLOW = 120;
const BUDGET_CLICKS = 4;

type GameState = 'playing' | 'failed' | 'success' | 'help';

const graphNodes = [
  { id: 'S', x: 50, y: 150, label: 'Lake' },
  { id: 'A', x: 180, y: 50, label: '' },
  { id: 'B', x: 180, y: 150, label: '' },
  { id: 'C', x: 180, y: 250, label: '' },
  { id: 'D', x: 420, y: 100, label: '' },
  { id: 'E', x: 420, y: 200, label: '' },
  { id: 'T', x: 550, y: 150, label: 'City' },
];

const buildEdges = (caps: Record<string, number>) => [
  { id: 'e1', u: 'S', v: 'A', cap: caps.e1 }, { id: 'e2', u: 'S', v: 'B', cap: caps.e2 }, { id: 'e3', u: 'S', v: 'C', cap: caps.e3 },
  { id: 'e4', u: 'A', v: 'D', cap: caps.e4 }, { id: 'e5', u: 'B', v: 'D', cap: caps.e5 }, { id: 'e6', u: 'B', v: 'E', cap: caps.e6 }, { id: 'e7', u: 'C', v: 'E', cap: caps.e7 },
  { id: 'e8', u: 'D', v: 'T', cap: caps.e8 }, { id: 'e9', u: 'E', v: 'T', cap: caps.e9 },
];

export default function K12Aqueduct() {
  const [caps, setCaps] = useState<Record<string, number>>({ ...INITIAL_CAPS });
  const [clicksLeft, setClicksLeft] = useState(BUDGET_CLICKS);
  const [gameState, setGameState] = useState<GameState>('playing');
  const [useOptimalBottleneck, setUseOptimalBottleneck] = useState(false);

  const [networkSize, setNetworkSize] = useState(100);
  const [isSolving, setIsSolving] = useState(false);
  const [solveTime, setSolveTime] = useState<number | null>(null);

  const handleSolve = () => {
    setIsSolving(true);
    setSolveTime(null);
    const thinkTime = Math.min(450, 100 + (networkSize / 1000));
    setTimeout(() => { setIsSolving(false); setSolveTime(thinkTime); }, thinkTime);
  };

  const graphEdges = useMemo(() => buildEdges(caps), [caps]);
  const { flow: currentFlow, bottleneckIds, optimalBottleneckIds } = useMemo(
    () => calculateMaxFlow(graphEdges),
    [graphEdges]
  );

  const showBottlenecks = gameState === 'help';
  const activeBottleneckIds = showBottlenecks
    ? (useOptimalBottleneck ? optimalBottleneckIds : bottleneckIds)
    : new Set<string>();
  const isInteractive = (gameState === 'playing' || gameState === 'help') && clicksLeft > 0;

  const handleEdgeClick = (id: string) => {
    if (!isInteractive) return;
    const newCaps = { ...caps, [id]: caps[id] + 10 };
    const newEdges = buildEdges(newCaps);
    const { flow: newFlow } = calculateMaxFlow(newEdges);
    const newClicksLeft = clicksLeft - 1;
    setCaps(newCaps);
    setClicksLeft(newClicksLeft);
    if (newFlow >= TARGET_FLOW) {
      setGameState('success');
    } else if (newClicksLeft === 0) {
      setGameState('failed');
    }
  };

  // In help mode, reset stays in help mode so red pipes remain visible.
  const handleReset = () => {
    setCaps({ ...INITIAL_CAPS });
    setClicksLeft(BUDGET_CLICKS);
    setGameState(gameState === 'help' ? 'help' : 'playing');
  };

  const handleTryWithHelp = () => {
    setCaps({ ...INITIAL_CAPS });
    setClicksLeft(BUDGET_CLICKS);
    setUseOptimalBottleneck(false);
    setGameState('help');
  };

  const gameContent = (
    <Paper sx={{ p: 4, borderRadius: 3, bgcolor: 'rgba(255,255,255,0.03)', border: '1px solid', borderColor: 'divider' }}>
      <Typography variant="body1" sx={{ mb: 3 }}>
        <strong>City Water Crisis:</strong> The city has only enough money to upgrade <strong>{BUDGET_CLICKS} pipes</strong> and needs to raise the flow rate from the lake to the city to at least <strong>{TARGET_FLOW} GPM</strong>. Can you click on the right pipes to upgrade them and solve this problem for the city?
      </Typography>

      {gameState === 'help' && (
        <>
          <Box sx={{ p: 2, mb: 1.5, borderRadius: 2, bgcolor: 'rgba(244, 67, 54, 0.12)', border: '2px solid #f44336' }}>
            <Typography variant="body2" sx={{ color: '#ef9a9a', fontWeight: 'bold' }}>
              {useOptimalBottleneck
                ? 'Optimal Mode: Red pipes are universal bottlenecks — upgrading any one of them is guaranteed to increase flow!'
                : 'Standard Mode: Red pipes form one minimum cut — but not all red pipes may be guaranteed to help. Try Optimal Mode for a more precise recommendation.'}
            </Typography>
          </Box>

          <Box sx={{
            display: 'flex', alignItems: 'center', mb: 2, px: 2, py: 1, borderRadius: 2,
            bgcolor: 'rgba(255,255,255,0.04)', border: '1px solid', borderColor: 'divider',
          }}>
            <FormControlLabel
              control={
                <Switch
                  checked={useOptimalBottleneck}
                  onChange={e => setUseOptimalBottleneck(e.target.checked)}
                  sx={{
                    '& .MuiSwitch-switchBase.Mui-checked': { color: '#f44336' },
                    '& .MuiSwitch-switchBase.Mui-checked + .MuiSwitch-track': { bgcolor: '#f44336' },
                  }}
                />
              }
              label={
                <Box>
                  <Typography variant="body2" sx={{ fontWeight: 'bold', color: useOptimalBottleneck ? '#ef9a9a' : 'text.secondary' }}>
                    {useOptimalBottleneck ? 'Optimal Bottlenecks (Two-BFS)' : 'Standard Min-Cut'}
                  </Typography>
                  <Typography variant="caption" color="text.disabled">
                    {useOptimalBottleneck
                      ? 'Showing only pipes in every minimum cut'
                      : 'Showing one minimum cut — may include non-universal pipes'}
                  </Typography>
                </Box>
              }
            />
          </Box>
        </>
      )}

      <Box sx={{ display: 'flex', gap: 2, mb: 3, flexWrap: 'wrap' }}>
        <Paper sx={{
          p: 2, flex: 1, minWidth: 140, borderRadius: 2,
          bgcolor: 'rgba(41, 182, 246, 0.08)',
          border: `2px solid ${clicksLeft > 0 ? '#29b6f6' : '#616161'}`,
        }}>
          <Typography variant="subtitle2" sx={{ fontWeight: 'bold', textAlign: 'center', color: '#29b6f6' }}>Budget Remaining</Typography>
          <Typography variant="h4" sx={{ fontWeight: 'bold', textAlign: 'center', color: clicksLeft > 0 ? '#4fc3f7' : '#616161' }}>
            {clicksLeft} / {BUDGET_CLICKS}
          </Typography>
          <Typography variant="caption" sx={{ display: 'block', textAlign: 'center', color: 'text.secondary' }}>upgrades left</Typography>
        </Paper>
        <Paper sx={{
          p: 2, flex: 1, minWidth: 140, borderRadius: 2,
          bgcolor: currentFlow >= TARGET_FLOW ? 'rgba(129, 199, 132, 0.12)' : 'rgba(255,255,255,0.03)',
          border: `2px solid ${currentFlow >= TARGET_FLOW ? '#81c784' : '#424242'}`,
        }}>
          <Typography variant="subtitle2" sx={{ fontWeight: 'bold', textAlign: 'center', color: '#81c784' }}>Current Flow</Typography>
          <Typography variant="h4" sx={{ fontWeight: 'bold', textAlign: 'center', color: currentFlow >= TARGET_FLOW ? '#a5d6a7' : '#b0bec5' }}>
            {currentFlow} GPM
          </Typography>
          <Typography variant="caption" sx={{ display: 'block', textAlign: 'center', color: 'text.secondary' }}>Target: {TARGET_FLOW} GPM</Typography>
        </Paper>
      </Box>

      <Box sx={{ position: 'relative', width: '100%', height: 350, bgcolor: '#121212', borderRadius: 2, border: '2px dashed #424242', overflow: 'hidden' }}>
        <svg width="100%" height="100%" viewBox="0 0 600 300" preserveAspectRatio="xMidYMid meet">
          <defs>
            <linearGradient id="water" x1="0" y1="0" x2="600" y2="0" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#4fc3f7" />
              <stop offset="100%" stopColor="#0288d1" />
            </linearGradient>
          </defs>
          <style>{`
            @keyframes flowLoop { to { stroke-dashoffset: -24; } }
            .flowing-water { animation: flowLoop 0.4s linear infinite; }
            .flowing-water-slow { animation: flowLoop 2s linear infinite; }
          `}</style>
          <clipPath id="lake-clip">
            <circle cx="50" cy="150" r="29" />
          </clipPath>
          <clipPath id="city-clip">
            <circle cx="550" cy="150" r="29" />
          </clipPath>

          {graphEdges.map(edge => {
            const uNode = graphNodes.find(n => n.id === edge.u)!;
            const vNode = graphNodes.find(n => n.id === edge.v)!;
            const isBottleneck = activeBottleneckIds.has(edge.id);
            const pathD = `M ${uNode.x} ${uNode.y} L ${vNode.x} ${vNode.y}`;
            const midX = (uNode.x + vNode.x) / 2;
            const midY = (uNode.y + vNode.y) / 2;
            const pipeWidth = Math.max(4, edge.cap / 3.5);
            return (
              <g key={edge.id}>
                {isBottleneck && (
                  <path d={pathD} fill="none" stroke="#f44336" strokeWidth={pipeWidth + 8} opacity="0.5" strokeLinecap="round" />
                )}
                <path d={pathD} fill="none" stroke="url(#water)" strokeWidth={pipeWidth} strokeLinecap="round" opacity={isBottleneck ? 1 : 0.5} />
                <path
                  className={isBottleneck ? 'flowing-water-slow' : 'flowing-water'}
                  d={pathD} fill="none" stroke="rgba(255,255,255,0.6)"
                  strokeWidth={Math.max(2, pipeWidth / 2)} strokeDasharray="12 12"
                />
                <g
                  transform={`translate(${midX}, ${midY})`}
                  style={{ cursor: isInteractive ? 'pointer' : 'default' }}
                  onClick={() => handleEdgeClick(edge.id)}
                >
                  <rect x="-24" y="-14" width="48" height="28" rx="6" fill="#1e1e1e" stroke={isBottleneck ? '#f44336' : '#29b6f6'} strokeWidth="2" />
                  <text x="-8" y="4" fontSize="12" fontWeight="bold" fill="#81d4fa" textAnchor="middle">{edge.cap}</text>
                  {isInteractive && (
                    <>
                      <circle cx="16" cy="0" r="10" fill={isBottleneck ? '#f44336' : '#29b6f6'} />
                      <text x="16" y="5" fontSize="15" fontWeight="bold" fill="#ffffff" textAnchor="middle">+</text>
                    </>
                  )}
                </g>
              </g>
            );
          })}

          {graphNodes.map(n => {
            if (n.id === 'S') {
              return (
                <g key={n.id}>
                  <circle cx={n.x} cy={n.y} r={30} fill="#0277bd" />
                  <g clipPath="url(#lake-clip)">
                    {/* Sky — fills top half */}
                    <rect x={n.x - 30} y={n.y - 30} width={60} height={35} fill="#4fc3f7" />
                    {/* Back hills — solid polygon spanning full width, no gaps */}
                    <path d={`M ${n.x-30} ${n.y+5} L ${n.x-30} ${n.y-18} Q ${n.x-20} ${n.y-30} ${n.x-10} ${n.y-22} Q ${n.x-2} ${n.y-28} ${n.x+6} ${n.y-20} Q ${n.x+16} ${n.y-28} ${n.x+24} ${n.y-16} L ${n.x+30} ${n.y-16} L ${n.x+30} ${n.y+5} Z`}
                      fill="#1b5e20" />
                    {/* Front hills — solid polygon spanning full width */}
                    <path d={`M ${n.x-30} ${n.y+5} L ${n.x-30} ${n.y-8} Q ${n.x-18} ${n.y-20} ${n.x-8} ${n.y-12} Q ${n.x} ${n.y-20} ${n.x+10} ${n.y-11} Q ${n.x+20} ${n.y-18} ${n.x+30} ${n.y-9} L ${n.x+30} ${n.y+5} Z`}
                      fill="#2e7d32" />
                    {/* Water — sits on top of hill bases */}
                    <rect x={n.x - 30} y={n.y + 5} width={60} height={25} fill="#0277bd" />
                    {/* Waves */}
                    <path d={`M ${n.x-26} ${n.y+11} Q ${n.x-16} ${n.y+7} ${n.x-6} ${n.y+11} Q ${n.x+4} ${n.y+15} ${n.x+14} ${n.y+11} Q ${n.x+22} ${n.y+7} ${n.x+26} ${n.y+11}`}
                      fill="none" stroke="rgba(255,255,255,0.55)" strokeWidth="1.5" strokeLinecap="round" />
                    <path d={`M ${n.x-26} ${n.y+20} Q ${n.x-16} ${n.y+16} ${n.x-6} ${n.y+20} Q ${n.x+4} ${n.y+24} ${n.x+14} ${n.y+20} Q ${n.x+22} ${n.y+16} ${n.x+26} ${n.y+20}`}
                      fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth="1.5" strokeLinecap="round" />
                  </g>
                  <circle cx={n.x} cy={n.y} r={30} fill="none" stroke="#4fc3f7" strokeWidth="2.5" />
                  <text x={n.x} y={n.y + 46} fill="#81d4fa" textAnchor="middle" fontSize="11" fontWeight="bold">Lake</text>
                </g>
              );
            } else if (n.id === 'T') {
              return (
                <g key={n.id}>
                  <circle cx={n.x} cy={n.y} r={30} fill="#263238" />
                  <g clipPath="url(#city-clip)">
                    {/* Night sky */}
                    <rect x={n.x - 30} y={n.y - 30} width={60} height={50} fill="#1a237e" />
                    {/* Buildings */}
                    <rect x={n.x - 26} y={n.y - 6} width={12} height={36} fill="#546e7a" />
                    <rect x={n.x - 11} y={n.y - 20} width={14} height={50} fill="#607d8b" />
                    <rect x={n.x + 6} y={n.y - 11} width={12} height={41} fill="#546e7a" />
                    <rect x={n.x + 20} y={n.y - 4} width={10} height={34} fill="#455a64" />
                    {/* Windows */}
                    <rect x={n.x - 24} y={n.y - 3} width={3} height={3} fill="#fff176" opacity="0.9" />
                    <rect x={n.x - 18} y={n.y - 3} width={3} height={3} fill="#fff176" opacity="0.9" />
                    <rect x={n.x - 9} y={n.y - 17} width={3} height={3} fill="#fff176" opacity="0.9" />
                    <rect x={n.x - 3} y={n.y - 17} width={3} height={3} fill="#fff176" opacity="0.9" />
                    <rect x={n.x - 9} y={n.y - 10} width={3} height={3} fill="#fff176" opacity="0.9" />
                    <rect x={n.x - 3} y={n.y - 10} width={3} height={3} fill="#fff176" opacity="0.9" />
                    <rect x={n.x + 8} y={n.y - 8} width={3} height={3} fill="#fff176" opacity="0.9" />
                    <rect x={n.x + 14} y={n.y - 8} width={3} height={3} fill="#fff176" opacity="0.9" />
                    <rect x={n.x + 22} y={n.y - 1} width={3} height={3} fill="#fff176" opacity="0.9" />
                    {/* Ground */}
                    <rect x={n.x - 30} y={n.y + 18} width={60} height={12} fill="#212121" />
                  </g>
                  <circle cx={n.x} cy={n.y} r={30} fill="none" stroke="#90a4ae" strokeWidth="2.5" />
                  <text x={n.x} y={n.y + 46} fill="#b0bec5" textAnchor="middle" fontSize="11" fontWeight="bold">City</text>
                </g>
              );
            } else {
              return (
                <g key={n.id}>
                  <circle cx={n.x} cy={n.y} r={16} fill="#374151" />
                </g>
              );
            }
          })}
        </svg>
      </Box>

      <Box sx={{ display: 'flex', justifyContent: 'center', mt: 2 }}>
        <Button
          variant="outlined"
          onClick={handleReset}
          sx={{ color: '#29b6f6', borderColor: '#29b6f6', '&:hover': { bgcolor: 'rgba(41, 182, 246, 0.08)' } }}
        >
          Reset
        </Button>
      </Box>

      {gameState === 'success' && (
        <Box sx={{ mt: 3, p: 3, borderRadius: 2, bgcolor: 'rgba(129, 199, 132, 0.12)', border: '2px solid #81c784', textAlign: 'center' }}>
          <Typography variant="h5" sx={{ fontWeight: 'bold', color: '#81c784', mb: 1 }}>
            You saved the city!
          </Typography>
          <Typography variant="body1" color="text.secondary">
            You upgraded the right pipes and raised the flow to <strong>{currentFlow} GPM</strong> — meeting the city's {TARGET_FLOW} GPM requirement within budget. Great work!
          </Typography>
          <Box sx={{ display: 'flex', gap: 2, justifyContent: 'center', mt: 2 }}>
            <Button
              variant="outlined"
              onClick={handleReset}
              sx={{ color: '#81c784', borderColor: '#81c784', '&:hover': { bgcolor: 'rgba(129, 199, 132, 0.08)' } }}
            >
              Try Again
            </Button>
            <Button
              variant="contained"
              onClick={handleTryWithHelp}
              sx={{ bgcolor: '#f44336', '&:hover': { bgcolor: '#c62828' }, color: 'white' }}
            >
              Try With Help
            </Button>
          </Box>
        </Box>
      )}

      {gameState === 'failed' && (
        <Box sx={{ mt: 3, p: 3, borderRadius: 2, bgcolor: 'rgba(244, 67, 54, 0.10)', border: '2px solid #f44336', textAlign: 'center' }}>
          <Typography variant="h5" sx={{ fontWeight: 'bold', color: '#f44336', mb: 1 }}>
            Over Budget!
          </Typography>
          <Typography variant="body1" color="text.secondary">
            You did not upgrade the right pipes. You would have to go over the city's budget to fix the problem. The flow only reached <strong>{currentFlow} GPM</strong> — short of the {TARGET_FLOW} GPM target.
          </Typography>
          <Box sx={{ display: 'flex', gap: 2, justifyContent: 'center', mt: 2 }}>
            <Button
              variant="outlined"
              onClick={handleReset}
              sx={{ color: '#29b6f6', borderColor: '#29b6f6', '&:hover': { bgcolor: 'rgba(41, 182, 246, 0.08)' } }}
            >
              Try Again
            </Button>
            <Button
              variant="contained"
              onClick={handleTryWithHelp}
              sx={{ bgcolor: '#f44336', '&:hover': { bgcolor: '#c62828' }, color: 'white' }}
            >
              Try With Help
            </Button>
          </Box>
        </Box>
      )}
    </Paper>
  );

  const howFastContent = (
    <Box>
      <Box sx={{ mb: 4, textAlign: 'center' }}>
        <Typography variant="body1" sx={{ maxWidth: 800, mx: 'auto', mb: 3 }}>
          Finding the bottleneck in 9 pipes is easy for humans. But what about <strong>{networkSize.toLocaleString()} pipes</strong>?<br /><br />
          Because Max-Flow Min-Cut is in the <strong>Polynomial (P)</strong> complexity class, the computer doesn't have to blindly guess — it traces paths mathematically and solves huge problems almost instantly!
        </Typography>

        <Box sx={{ maxWidth: 600, mx: 'auto', p: 3, bgcolor: '#1e1e1e', borderRadius: 3, border: '1px solid #424242' }}>
          <Typography variant="h6" sx={{ fontWeight: 'bold', mb: 2 }}>Grow the Network</Typography>
          <Slider
            value={networkSize}
            onChange={(_, val) => { setNetworkSize(val as number); setSolveTime(null); }}
            min={100} max={100000} step={100}
            sx={{ color: '#81c784' }}
          />
          <Typography variant="h5" sx={{ mt: 1, fontWeight: 'bold', color: 'text.primary' }}>
            {networkSize.toLocaleString()} Pipes
          </Typography>
        </Box>
      </Box>

      <Box sx={{ maxWidth: 600, mx: 'auto' }}>
        <Paper sx={{ p: 4, borderRadius: 3, bgcolor: 'rgba(129, 199, 132, 0.1)', border: '2px solid #81c784' }}>
          <Typography variant="h5" sx={{ fontWeight: 'bold', color: '#81c784', mb: 1 }}>Polynomial Time Algorithm</Typography>
          <Typography variant="body1" sx={{ mb: 3 }}>The computer mathematically traces paths from the source to the city.</Typography>
          <Button
            variant="contained"
            onClick={handleSolve}
            disabled={isSolving}
            sx={{ py: 1.5, px: 3, fontSize: '1.1rem', fontWeight: 'bold', bgcolor: '#4caf50', '&:hover': { bgcolor: '#388e3c' }, color: 'white', width: '100%', mb: 2 }}
          >
            {isSolving ? 'Tracing Water Paths...' : 'Auto-Find Bottlenecks'}
          </Button>
          <Box sx={{ height: 80, display: 'flex', alignItems: 'center', justifyContent: 'center', bgcolor: '#1e1e1e', borderRadius: 2, border: '1px solid #424242' }}>
            {isSolving ? (
              <CircularProgress color="success" />
            ) : (
              <Typography variant="h3" sx={{ fontWeight: 'bold', color: solveTime ? '#81c784' : 'text.disabled' }}>
                {solveTime ? `${(solveTime / 1000).toFixed(3)} sec` : '0.000 sec'}
              </Typography>
            )}
          </Box>
          {solveTime && (
            <Typography variant="body2" sx={{ color: '#4caf50', fontWeight: 'bold', mt: 1, textAlign: 'center' }}>
              Solved! The bottleneck was found instantly.
            </Typography>
          )}
        </Paper>
      </Box>
    </Box>
  );

  return (
    <K12ProblemLayout
      bannerTitle="Level 1: Water Pipe Simulation"
      title="Water Pipe Simulation"
      accentColor={COLOR}
      scenarioText="A city's water travels from a lake through a network of pipes. The city can only afford a limited number of pipe upgrades. Help the city reach its water flow target within budget by choosing the right pipes to upgrade!"
      game={gameContent}
      definition={definitionContent}
      realWorld={realWorldContent}
      algorithms={algorithmsContent}
      howFast={howFastContent}
    />
  );
}

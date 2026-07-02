# SARE 2026 — Frontend

Interactive algorithm visualization and educational workspace built with React, TypeScript, and Vite.

---

## Tech Stack

| Technology | Version | Role |
|---|---|---|
| React | 18.3.1 | UI framework |
| TypeScript | 5.5.3 | Type safety |
| Vite | 5.4.1 | Dev server & build tool |
| React Router | 7.15.1 | Client-side routing |
| Material-UI | latest | Component library & theming |

---

## Features

### Algorithm Workspaces

Each workspace provides step-by-step animated walkthroughs of an algorithm. Problems are color-coded by complexity class: **P** (blue), **NP-Complete** (purple), **NP-Hard** (red).

**Automata & Formal Languages**
- DFA simulation with state-transition animation
- NFA simulation with epsilon-closure visualization
- DPDA / NPDA pushdown automata
- NFA → DFA subset construction transformation
- Regex → Thompson NFA construction

**Computational Geometry**
- Convex hull (Graham scan & gift wrapping, side-by-side)
- Traveling Salesman Problem

**Dynamic Programming**
- 0/1 Knapsack with live DP table
- Subset-sum with grid visualization
- Edit distance (Levenshtein)

**Graph Algorithms**
- Strongly connected components (SCC)
- Maximum independent set
- Graph coloring (chromatic number)
- Maximum clique
- Vertex cover & dominating set

**Network Flow**
- Min-st-cut with max-flow/min-cut duality
- Min-st-cut dual (residual graph + cut visualization)
- Optimal pump scheduling

**NP-Complete / NP-Hard**
- 3-SAT solver
- Bin packing (FFD + exact B&B)

### Water Allocation Lab

A domain-specific, three-phase pipeline that reduces real-world water distribution to a chain of classical CS problems:

1. **Phase 1 — Network Analysis**: Model the pipe network as a max-flow graph. Identify bottleneck pipes and compute min-cut. Supports warm-start re-solve on pipe upgrades.
2. **Phase 2 — Farm Selection**: Given available flow, pick the most valuable subset of farms via Branch & Bound (with FPTAS fallback for large instances).
3. **Phase 3 — Scheduling**: Assign selected farms to delivery windows using one of four modes — conflict coloring, bin packing, job-shop, or maximum independent set dispatch.

Linked-view coupling means dragging a pipe capacity slider instantly re-runs all three phases and updates every view.

Features: drought presets, baseline scenario diffing, interactive what-if analysis, quality badges (heuristic / approximate / exact).

### K-12 Educational Modules

Simplified guided exercises for younger audiences:
- **K12 Water Lab** — 3 structured exercises with win conditions
- **K12 Aqueduct** — pipe network basics
- **K12 Pump Station** — pump scheduling tutorial
- **K12 Delivery** — route planning
- **K12 Master Class** — comprehensive walkthrough

---

## Project Structure

```
src/
├── pages/          # 27+ workspace pages (one per problem / domain)
├── components/     # Reusable UI (automaton canvas, graph canvas, water-specific views)
├── algorithms/     # TypeScript algorithm implementations (convex hull, TSP, water fast-loop)
├── hooks/          # useWaterPipeline (orchestrates phases 1–3), useWaterCoordination
├── types/          # TypeScript type definitions (Algorithm.ts, WaterNetwork.ts)
├── problemData/    # Problem specs and module definitions
├── registry/       # Dynamic problem registry
├── App.tsx         # Root router
└── main.tsx        # Entry point
```

---

## Rendering

- **SVG** for graphs and automata up to ~80 nodes.
- **HTML5 Canvas** with geometric hit-testing for larger networks (avoids SVG performance degradation).
- **Browser fast-loop**: a TypeScript implementation of Edmonds-Karp + greedy scheduling runs client-side for instant preview before the Python backend returns exact results.

---

## API Communication

Vite proxies all `/api/*` requests to the FastAPI backend at `http://localhost:8000` and `/csharp-api/*` to `http://localhost:27000` (legacy C# pump scheduling backend).

---

## Getting Started

```bash
npm install
npm run dev        # http://localhost:5173
```

Other scripts:

```bash
npm run build      # Production bundle (TypeScript → Vite)
npm run preview    # Serve the production build locally
npm run lint       # ESLint
```

---

## Visual Theme

Dark mode with an orange accent (`#ff9800`). Backgrounds: `#121212` (page) / `#1e1e1e` (surfaces).

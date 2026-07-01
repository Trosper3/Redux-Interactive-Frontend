import React from 'react';
import { BrowserRouter as Router, Route, Routes } from 'react-router-dom';
import { ThemeProvider, createTheme, CssBaseline } from '@mui/material';
import GenericProblemWorkspace from './components/GenericProblemWorkspace';
import DynamicProblemSolver from './pages/DynamicProblemSolver';
import HomePage from './pages/HomePage';
import K12LearningLab from './pages/K12LearningLab';
import K12PumpStation from './pages/K12PumpStation';
import K12Aqueduct from './pages/K12Aqueduct';
import K12Delivery from './pages/K12Delivery';
import K12MasterClass from './pages/K12MasterClass';
import DFAWorkspace from './pages/DFAWorkspace';
import NFAWorkspace from './pages/NFAWorkspace';
import REWorkspace from './pages/REWorkspace';
import PowerGridWorkspace from './pages/PowerGridWorkspace';
import PrimeFactorWorkspace from './pages/PrimeFactorWorkspace';
import EditDistanceWorkspace from './pages/EditDistanceWorkspace';
import SudokuWorkspace from './pages/SudokuWorkspace';
import ShortestPathWorkspace from './pages/ShortestPathWorkspace';
import MSTWorkspace from './pages/MSTWorkspace';
import VertexCoverWorkspace from './pages/VertexCoverWorkspace';
import DominatingSetWorkspace from './pages/DominatingSetWorkspace';
import SatThreeWorkspace from './pages/SatThreeWorkspace';
import SCCWorkspace from './pages/SCCWorkspace';
import MinSTCutWorkspace from './pages/MinSTCutWorkspace';
import MinSTCutDualWorkspace from './pages/MinSTCutDualWorkspace';
import WaterAllocationWorkspace from './pages/WaterAllocationWorkspace';
import K12WaterLab from './pages/K12WaterLab';

const appTheme = createTheme({
  palette: {
    mode: 'dark',
    primary: {
      main: '#ff9800',
      light: '#ffb74d',
      dark: '#f57c00',
      contrastText: '#ffffff',
    },
    background: {
      default: '#121212',
      paper: '#1e1e1e',
    },
    text: {
      primary: '#ffffff',
      secondary: '#cbd5e1',
    }
  },
});

function App() {
  return (
    <ThemeProvider theme={appTheme}>
      <CssBaseline />
      <Router>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/k12" element={<K12LearningLab />} />
          <Route path="/k12/aqueduct" element={<K12Aqueduct />} />
          <Route path="/k12/delivery" element={<K12Delivery />} />
          <Route path="/k12/pumps" element={<K12PumpStation />} />
          <Route path="/k12/masterclass" element={<K12MasterClass />} />
          <Route path="/k12/water-lab" element={<K12WaterLab />} />
          <Route path="/problems/dfa"              element={<DFAWorkspace />} />
          <Route path="/problems/nfa"              element={<NFAWorkspace />} />
          <Route path="/problems/regex"            element={<REWorkspace />} />
          <Route path="/problems/power-grid"       element={<PowerGridWorkspace />} />
          <Route path="/problems/prime-factor"     element={<PrimeFactorWorkspace />} />
          <Route path="/problems/edit-distance"    element={<EditDistanceWorkspace />} />
          <Route path="/problems/sudoku"           element={<SudokuWorkspace />} />
          <Route path="/problems/shortest-path"    element={<ShortestPathWorkspace />} />
          <Route path="/problems/mst"              element={<MSTWorkspace />} />
          <Route path="/problems/vertex-cover"     element={<VertexCoverWorkspace />} />
          <Route path="/problems/dominating-set"   element={<DominatingSetWorkspace />} />
          <Route path="/problems/sat3"             element={<SatThreeWorkspace />} />
          <Route path="/problems/scc"              element={<SCCWorkspace />} />
          <Route path="/problems/min-st-cut"      element={<MinSTCutWorkspace />} />
          <Route path="/problems/min-st-cut-dual"    element={<MinSTCutDualWorkspace />} />
          <Route path="/problems/water-allocation"  element={<WaterAllocationWorkspace />} />
          <Route path="/problems/:problemId/reduction" element={<DynamicProblemSolver />} />
          <Route path="/problems/:problemId" element={<GenericProblemWorkspace />} />
        </Routes>
      </Router>
    </ThemeProvider>
  );
}

export default App;
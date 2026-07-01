import React from 'react';
import { Link } from 'react-router-dom';
import { Box, Button, Container, Paper, Typography } from '@mui/material';
import TopBanner from '../components/TopBanner';

const levels = [
  {
    id: 'level1',
    title: 'Level 1: Water Pipe Simulation',
    subtitle: 'Efficiency & Speed (Class: P)',
    description: 'Watch how fast the computer finds the bottlenecks!',
    path: '/k12/aqueduct',
    icon: '⛰️ 🚰',
    color: '#81c784', // Green
  },
  {
    id: 'level2',
    title: 'Level 2: The Exact Delivery',
    subtitle: 'Checking is Easy, Finding is Hard (Class: NP-Complete)',
    description: 'The research lab needs EXACTLY 30,000 gallons. You have a yard full of water trucks. Which ones do you send?',
    path: '/k12/delivery',
    icon: '🚛 💧',
    color: '#ffb74d', // Orange
  },
  {
    id: 'level3',
    title: 'Level 3: The 24-Hour Pump Station',
    subtitle: 'The Combinatorial Explosion (Class: NP-Hard)',
    description: 'Run the pumps to keep the water tower full for 24 hours. Electricity costs more during the day. Can you find the cheapest schedule?',
    path: '/k12/pumps',
    icon: '⚙️ 🔋',
    color: '#e57373', // Red
  },
  {
    id: 'level4',
    title: 'Level 4: The Master Class',
    subtitle: 'The Full Pipeline (P → NP-C → NP-H → PPAD)',
    description: 'Real-world problems are messy. Watch the computer chain together four different algorithms to save the town\'s water supply!',
    path: '/k12/masterclass',
    icon: '🎓 🌍',
    color: '#c084fc', // Purple
  },
];

const K12LearningLab = () => {
  return (
    <Box sx={{ minHeight: '100vh', bgcolor: 'background.default' }}>
      <TopBanner title="City Water Works: Aqua Architect" />
      <Container maxWidth="lg" sx={{ py: 4 }}>
          <Paper
            elevation={0}
            sx={{ 
              p: 4, 
              borderRadius: 4, 
              bgcolor: 'background.paper',
              border: '1px solid',
              borderColor: 'divider',
              mt: 2
            }}
          >
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3, flexWrap: 'wrap', gap: 2 }}>
              <Box>
                <Typography variant="h3" sx={{ fontWeight: 'bold', color: 'text.primary' }}>
                  Aqua Architect
                </Typography>
                <Typography variant="h6" color="text.secondary">
                  You are the new Water Director! Keep the city happy as it grows.
                </Typography>
              </Box>
            </Box>

            <Typography variant="body1" sx={{ mb: 4, fontSize: '1.1rem' }}>
              As your town grows from a tiny village to a Megacity, you'll see how computers solve problems differently.
            </Typography>

            <Box sx={{ display: 'grid', gap: 4 }}>
              {levels.map((level, index) => (
                <Paper 
                  key={level.id}
                  sx={{ 
                    p: 3, 
                    borderRadius: 3, 
                    border: '2px solid',
                    borderColor: level.color,
                    display: 'flex',
                    flexDirection: { xs: 'column', md: 'row' },
                    gap: 3,
                    alignItems: { xs: 'flex-start', md: 'center' },
                    transition: 'transform 0.2s, box-shadow 0.2s',
                    '&:hover': {
                      transform: 'translateY(-4px)',
                      boxShadow: `0 8px 24px ${level.color}40`,
                    }
                  }}
                >
                  <Box sx={{ 
                    fontSize: '4rem', 
                    minWidth: 100, 
                    textAlign: 'center',
                    bgcolor: `${level.color}20`,
                    borderRadius: 3,
                    p: 2
                  }}>
                    {level.icon}
                  </Box>
                  <Box sx={{ flexGrow: 1 }}>
                  <Typography variant="h5" sx={{ fontWeight: 'bold', color: 'text.primary' }}>
                      {level.title}
                    </Typography>
                    <Typography variant="subtitle1" sx={{ fontWeight: 'bold', color: level.color, mb: 1 }}>
                      {level.subtitle}
                    </Typography>
                    <Typography variant="body1" color="text.secondary">
                      {level.description}
                    </Typography>
                  </Box>
                  <Button 
                    variant="contained" 
                    component={Link}
                    to={level.path}
                    sx={{ 
                    bgcolor: 'grey.800',
                      color: 'white',
                      fontWeight: 'bold',
                      py: 1.5,
                      px: 4,
                      borderRadius: 2,
                      whiteSpace: 'nowrap',
                    border: '1px solid',
                    borderColor: 'divider',
                      '&:hover': {
                      bgcolor: 'grey.700',
                      }
                    }}
                  >
                    Play Level {index + 1}
                  </Button>
                </Paper>
              ))}
            </Box>
          </Paper>
      </Container>
    </Box>
  );
};

export default K12LearningLab;
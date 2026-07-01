import React, { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Typography, Container, Card, CardContent, CardActionArea, Box, Paper, TextField, Button } from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import FilterListIcon from '@mui/icons-material/FilterList';
import ProblemIcon from '../components/ProblemIcon';
import { categories, categoryLabels, problems } from '../problemData/problemRegistry';
import TopBanner from '../components/TopBanner';

function HomePage() {
  const [searchQuery, setSearchQuery] = useState('');

  const bestFitId = useMemo(() => {
    if (!searchQuery.trim()) return null;
    const lowerQuery = searchQuery.toLowerCase();
    let bestMatch = null;
    let bestScore = Infinity;

    problems.forEach(p => {
      const index = p.name.toLowerCase().indexOf(lowerQuery);
      if (index !== -1 && index < bestScore) {
        bestScore = index;
        bestMatch = p.id;
      }
    });
    return bestMatch;
  }, [searchQuery]);

  return (
    <Box sx={{ flexGrow: 1, bgcolor: 'background.default', minHeight: '100vh' }}>
      <TopBanner title="Problem Browser" />
      <Container maxWidth={false} sx={{ p: 2, pt: 4 }}>
        <Box sx={{ display: 'flex', gap: 2, mb: 4, alignItems: 'center' }}>
          <Box sx={{ position: 'relative', flex: 1 }}>
            <SearchIcon sx={{ position: 'absolute', left: 16, top: '50%', transform: 'translateY(-50%)', color: 'text.secondary', pointerEvents: 'none' }} />
            <TextField
              variant="outlined"
              placeholder="Search problems..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              fullWidth
              sx={{ bgcolor: 'background.paper', borderRadius: 1, '& .MuiOutlinedInput-root': { pl: 4 } }}
            />
          </Box>
          <Button variant="contained" color="primary" startIcon={<FilterListIcon />} sx={{ height: '56px', whiteSpace: 'nowrap', px: 4, fontWeight: 'bold' }}>
            Filter
          </Button>
        </Box>
        <Box sx={{ display: 'flex', gap: 3, alignItems: 'flex-start' }}>
          {categories.map((category) => (
            <Paper key={category} elevation={0} sx={{ p: 2, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper', flex: '1 1 0', display: 'flex', flexDirection: 'column', minWidth: 280 }}>
              <Typography variant="h4" component="h2" gutterBottom sx={{ fontWeight: 'bold', color: 'primary.main', borderBottom: '2px solid', borderColor: 'primary.main', pb: 1, mb: 2 }}>
                {categoryLabels[category] ?? category}
              </Typography>
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, overflowY: 'auto', p: 2, flex: 1, '&::-webkit-scrollbar': { width: 8 }, '&::-webkit-scrollbar-track': { bgcolor: 'background.paper' }, '&::-webkit-scrollbar-thumb': { bgcolor: 'action.hover', borderRadius: 4 } }}>
              {problems
                .filter((problem) => problem.category === category)
                .sort((a, b) => {
                  if (!searchQuery.trim()) return 0;
                  const lowerQuery = searchQuery.toLowerCase();
                  const aScore = a.name.toLowerCase().indexOf(lowerQuery);
                  const bScore = b.name.toLowerCase().indexOf(lowerQuery);
                  const aVal = aScore === -1 ? Infinity : aScore;
                  const bVal = bScore === -1 ? Infinity : bScore;
                  return aVal - bVal;
                })
                .map((problem) => {
                  const isBestFit = problem.id === bestFitId;
                  return (
                    <Box key={problem.id} sx={{ width: '100%' }}>
                      <Card 
                        elevation={2}
                        sx={{
                          width: '100%',
                          height: 90,
                          display: 'flex',
                          flexDirection: 'column',
                          outline: isBestFit ? '2px solid' : 'none',
                          outlineColor: 'primary.main',
                          outlineOffset: '-2px',
                          '&:hover': {
                            transform: 'translateY(-4px)',
                            boxShadow: 8,
                          },
                          transition: 'transform 0.3s, box-shadow 0.3s, outline 0.3s',
                        }}
                      >
                        <CardActionArea component={Link} to={`/problems/${problem.id}`} sx={{ flexGrow: 1, textDecoration: 'none', color: 'inherit' }}>
                          <CardContent sx={{ display: 'flex', alignItems: 'center', p: 0, height: '100%' }}>
                            <Box sx={{ width: '30%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', bgcolor: 'grey.800', color: 'text.primary' }}>
                              <ProblemIcon icon={problem.icon} emoji={problem.emoji} />
                            </Box>
                            <Box sx={{ width: '70%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', p: 2 }}>
                              <Typography variant="h6" component="div" sx={{ fontWeight: '500', lineHeight: 1.2, textAlign: 'center' }}>
                                {problem.name}
                              </Typography>
                            </Box>
                          </CardContent>
                        </CardActionArea>
                      </Card>
                    </Box>
                  );
                })}
              </Box>
            </Paper>
          ))}
        </Box>
      </Container>
    </Box>
  );
}

export default HomePage;

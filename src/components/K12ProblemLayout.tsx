import React from 'react';
import { Accordion, AccordionDetails, AccordionSummary, Box, Button, Container, Paper, Typography } from '@mui/material';
import { Link } from 'react-router-dom';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import TopBanner from './TopBanner';

type Props = {
  bannerTitle: string;
  title: string;
  accentColor: string;
  backPath?: string;
  scenarioText: React.ReactNode;
  game: React.ReactNode;
  definition: React.ReactNode;
  realWorld: React.ReactNode;
  algorithms: React.ReactNode;
  howFast: React.ReactNode;
};

const SECTIONS = [
  { emoji: '📖', label: 'What is this problem?' },
  { emoji: '🌍', label: 'Who needs this solved in real life?' },
  { emoji: '🧠', label: 'How do computers solve it?' },
  { emoji: '⚡', label: 'How fast? Comparing the algorithms' },
];

export default function K12ProblemLayout({
  bannerTitle, title, accentColor, backPath = '/k12',
  scenarioText, game, definition, realWorld, algorithms, howFast,
}: Props) {
  const contents = [definition, realWorld, algorithms, howFast];

  return (
    <Box sx={{ minHeight: '100vh', bgcolor: 'background.default' }}>
      <TopBanner title={bannerTitle} />
      <Container maxWidth="lg" sx={{ py: 4 }}>
        <Button component={Link} to={backPath} startIcon={<ArrowBackIcon />} sx={{ mb: 2, fontWeight: 'bold' }}>
          Back to Map
        </Button>

        <Paper elevation={0} sx={{ p: 4, borderRadius: 4, bgcolor: 'background.paper', border: '2px solid', borderColor: accentColor }}>
          <Box sx={{ mb: 3 }}>
            <Typography variant="h3" sx={{ fontWeight: 'bold', color: 'text.primary' }}>
              {title}
            </Typography>
            <Typography variant="body1" sx={{ mt: 1.5, color: 'text.secondary', fontSize: '1.1rem' }}>
              {scenarioText}
            </Typography>
          </Box>

          <Box sx={{ mb: 4 }}>
            {game}
          </Box>

          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
            {SECTIONS.map(({ emoji, label }, i) => (
              <Accordion
                key={i}
                disableGutters
                sx={{
                  borderRadius: '12px !important',
                  border: '1px solid',
                  borderColor: 'divider',
                  bgcolor: 'rgba(255,255,255,0.03)',
                  '&:before': { display: 'none' },
                  overflow: 'hidden',
                }}
              >
                <AccordionSummary expandIcon={<ExpandMoreIcon />} sx={{ px: 3, py: 1.5 }}>
                  <Typography variant="h6" sx={{ fontWeight: 'bold' }}>
                    {emoji} {label}
                  </Typography>
                </AccordionSummary>
                <AccordionDetails sx={{ px: 3, pb: 3, pt: 0 }}>
                  {contents[i]}
                </AccordionDetails>
              </Accordion>
            ))}
          </Box>
        </Paper>
      </Container>
    </Box>
  );
}

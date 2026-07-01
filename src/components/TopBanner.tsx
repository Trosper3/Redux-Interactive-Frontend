import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { AppBar, Toolbar, Typography, Box, Button } from '@mui/material';

type TopBannerProps = {
  title: string;
};

const TopBanner = ({ title }: TopBannerProps) => {
  const location = useLocation();

  const isHome = location.pathname === '/';
  const isK12 = location.pathname.startsWith('/k12');

  return (
    <AppBar position="static">
      <Toolbar sx={{ minHeight: 64, display: 'flex', alignItems: 'center', gap: 2 }}>
        <Typography variant="h6" component="div" sx={{ fontWeight: 'bold', whiteSpace: 'nowrap' }}>
          REDUX
        </Typography>

        <Box sx={{ flex: 1, display: 'flex', justifyContent: 'center', px: 2 }}>
          <Typography
            variant="h6"
            component="div"
            sx={{ fontWeight: 'bold', whiteSpace: 'nowrap', textAlign: 'center' }}
          >
            {title}
          </Typography>
        </Box>

        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexShrink: 0 }}>
          <Button
            component={Link}
            to="/"
            color="inherit"
            variant={isHome ? 'contained' : 'text'}
            sx={{ fontWeight: 'bold', whiteSpace: 'nowrap' }}
          >
            Home
          </Button>
          <Button
            component={Link}
            to="/k12"
            color="inherit"
            variant={isK12 ? 'contained' : 'text'}
            sx={{ fontWeight: 'bold', whiteSpace: 'nowrap' }}
          >
            K-12
          </Button>
        </Box>
      </Toolbar>
    </AppBar>
  );
};

export default TopBanner;
const path = require('node:path');
const express = require('express');
const authRoutes = require('./routes/auth');
const campaignRoutes = require('./routes/campaigns');
const diceRoutes = require('./routes/dice');
const { requireUser } = require('./auth/require-user');
const { handleUnknownRoute, handleError } = require('./http/errors');
const { CAMPAIGN_FILE, CHARACTER_FILE } = require('./backup');

const CLIENT_DIST = path.join(__dirname, '..', '..', 'client', 'dist');
const DICE_MODELS = path.join(__dirname, '..', 'public', 'dice-models');

const app = express();

app.post('/api/campaigns/import', express.json({ limit: CAMPAIGN_FILE.uploadLimit }));
app.post('/api/campaigns/:id/characters/import', express.json({ limit: CHARACTER_FILE.uploadLimit }));
app.use(express.json());

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok' });
});

app.use('/api', authRoutes);
app.use('/api/campaigns', requireUser, campaignRoutes);
app.use('/api/dice', requireUser, diceRoutes);
app.use('/api', handleUnknownRoute);

app.use('/dice-models', express.static(DICE_MODELS), handleUnknownRoute);
app.use(express.static(CLIENT_DIST));
app.get('/{*page}', (req, res, next) => {
  res.sendFile(path.join(CLIENT_DIST, 'index.html'), (err) => {
    if (err) {
      next();
    }
  });
});

app.use(handleUnknownRoute);
app.use(handleError);

module.exports = app;

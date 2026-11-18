const express = require('express');
const authRoutes = require('./routes/auth');
const campaignRoutes = require('./routes/campaigns');
const { requireUser } = require('./auth/require-user');
const { handleUnknownRoute, handleError } = require('./http/errors');
const { CAMPAIGN_FILE, CHARACTER_FILE } = require('./backup');

const app = express();

app.post('/api/campaigns/import', express.json({ limit: CAMPAIGN_FILE.uploadLimit }));
app.post('/api/campaigns/:id/characters/import', express.json({ limit: CHARACTER_FILE.uploadLimit }));
app.use(express.json());

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok' });
});

app.use('/api', authRoutes);
app.use('/api/campaigns', requireUser, campaignRoutes);
app.use(handleUnknownRoute);
app.use(handleError);

module.exports = app;

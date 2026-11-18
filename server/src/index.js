const http = require('node:http');
const app = require('./app');
const { readJwtSecret } = require('./auth/tokens');
const { attachRealtime } = require('./realtime');

readJwtSecret();

const port = process.env.PORT || 3000;
const server = http.createServer(app);
attachRealtime(server);

server.listen(port, () => {
  console.log(`Campaign Keeper API listening on port ${port}`);
});

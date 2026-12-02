const http = require('node:http');
const os = require('node:os');
const app = require('./app');
const { readJwtSecret } = require('./auth/tokens');
const { attachRealtime } = require('./realtime');

readJwtSecret();

const port = Number(process.env.PORT) || 3000;
const server = http.createServer(app);
attachRealtime(server);

server.listen(port, () => {
  console.log(`Campaign Keeper running at http://localhost:${port}`);
  for (const addresses of Object.values(os.networkInterfaces())) {
    for (const address of addresses ?? []) {
      if (address.family === 'IPv4' && !address.internal) {
        console.log(`Local network: http://${address.address}:${port}`);
      }
    }
  }
});

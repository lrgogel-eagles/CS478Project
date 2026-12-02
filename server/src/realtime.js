const { Server } = require('socket.io');
const { readTokenUserId } = require('./auth/tokens');
const { findUserById } = require('./data/users');
const { findRole } = require('./data/campaigns');

let io;

function roomFor(campaignId) {
  return `campaign:${campaignId}`;
}

async function authenticate(socket, next) {
  const token = socket.handshake.auth?.token;
  const userId = typeof token === 'string' ? readTokenUserId(token) : undefined;
  const user = userId === undefined ? undefined : await findUserById(userId);
  if (!user) {
    next(new Error('You need to log in'));
    return;
  }
  socket.data.userId = user.id;
  next();
}

function watchCampaigns(socket) {
  socket.on('campaign:watch', async (campaignId, ack) => {
    const reply = typeof ack === 'function' ? ack : () => {};
    try {
      const role = Number.isInteger(campaignId) ? await findRole(campaignId, socket.data.userId) : undefined;
      if (!role) {
        reply({ ok: false, error: 'You are not in this campaign' });
        return;
      }
      await socket.join(roomFor(campaignId));
      reply({ ok: true });
    } catch (err) {
      console.error(`Watching campaign ${campaignId} failed:`, err.message);
      reply({ ok: false, error: 'Live updates are unavailable right now' });
    }
  });
  socket.on('campaign:unwatch', (campaignId) => {
    socket.leave(roomFor(campaignId));
  });
}

function attachRealtime(httpServer) {
  io = new Server(httpServer, { serveClient: false });
  io.use((socket, next) => {
    authenticate(socket, next).catch(next);
  });
  io.on('connection', watchCampaigns);
  return io;
}

function publish(campaignId, event, payload) {
  io?.to(roomFor(campaignId)).emit(event, payload);
}

async function dropFromCampaign(campaignId, userId) {
  if (!io) {
    return;
  }
  const sockets = await io.in(roomFor(campaignId)).fetchSockets();
  for (const socket of sockets.filter((each) => each.data.userId === userId)) {
    socket.emit('campaign:removed', { campaignId });
    socket.leave(roomFor(campaignId));
  }
}

async function closeRealtime() {
  if (io) {
    const closing = io;
    io = undefined;
    await closing.close();
  }
}

module.exports = { attachRealtime, publish, dropFromCampaign, closeRealtime };

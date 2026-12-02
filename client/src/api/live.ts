import { io } from 'socket.io-client';
import { getToken } from './client';

type Handlers = {
  onChange: () => void;
  onRemoved: () => void;
  onConnection: (connected: boolean) => void;
};

type CampaignEvent = { campaignId: number };

export function watchCampaign(campaignId: number, { onChange, onRemoved, onConnection }: Handlers) {
  const socket = io({ auth: { token: getToken() }, transports: ['websocket'] });
  let connectedBefore = false;
  socket.on('connect', () => {
    socket.emit('campaign:watch', campaignId, (reply: { ok: boolean }) => onConnection(reply.ok));
    if (connectedBefore) onChange();
    connectedBefore = true;
  });
  socket.on('disconnect', () => onConnection(false));
  socket.on('campaign:changed', (event: CampaignEvent) => {
    if (event.campaignId === campaignId) onChange();
  });
  socket.on('roll:new', (event: CampaignEvent) => {
    if (event.campaignId === campaignId) onChange();
  });
  socket.on('campaign:removed', (event: CampaignEvent) => {
    if (event.campaignId === campaignId) onRemoved();
  });
  return () => {
    socket.disconnect();
  };
}

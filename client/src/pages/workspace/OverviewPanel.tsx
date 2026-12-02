import { useState } from 'react';
import type { CampaignState, Member } from './types';

type Props = {
  campaign: CampaignState;
  userId?: number;
  act: (path: string, method?: string, body?: unknown) => Promise<boolean>;
};

function memberStatus(member: Member, campaign: CampaignState) {
  if (member.role === 'GM') return 'Game Master';
  if (campaign.sessionStatus === 'ACTIVE') return 'In Session';
  return member.isReady ? 'Ready' : 'Waiting';
}

export function OverviewPanel({ campaign, userId, act }: Props) {
  const [removing, setRemoving] = useState<number | null>(null);
  const gm = campaign.role === 'GM';
  const active = campaign.sessionStatus === 'ACTIVE';
  const currentMember = campaign.members.find((m) => m.userId === userId);
  const players = campaign.members.filter((m) => m.role === 'PLAYER');
  const readyCount = players.filter((m) => m.isReady).length;

  return (
    <>
      <div className="stat-grid">
        <div className="stat">
          <span>PARTY MEMBERS</span>
          <b>{campaign.members.length}</b>
        </div>
        <div className="stat">
          <span>CHARACTERS</span>
          <b>{campaign.characters.length}</b>
        </div>
        <div className="stat">
          <span>QUESTS</span>
          <b>{campaign.quests.length}</b>
        </div>
        <div className="stat">
          <span>SESSION</span>
          <b>{campaign.sessionNumber}</b>
        </div>
      </div>
      <div className="panel">
        <div className="section-title">
          <h3>Party and Session</h3>
        </div>
        <p>
          {active ? 'Session in progress' : campaign.sessionStatus === 'ENDED' ? 'Session ended' : 'Waiting for players'}
          {!active && players.length > 0 && ` · ${readyCount} of ${players.length} players ready`}
        </p>
        <div className="row g-2">
          {campaign.members.map((m) => (
            <div className="col-md-4" key={m.userId}>
              <div className="card p-3">
                <strong>
                  {m.displayName}
                  {m.userId === userId && ' (you)'}
                </strong>
                <span>{memberStatus(m, campaign)}</span>
                {gm && m.role !== 'GM' && (
                  <button
                    className="btn btn-sm btn-outline-danger mt-2"
                    onClick={() => (removing === m.userId ? act(`/members/${m.userId}`, 'DELETE') : setRemoving(m.userId))}
                    onBlur={() => setRemoving(null)}
                  >
                    {removing === m.userId ? `Remove ${m.displayName}?` : 'Remove player'}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
        {players.length === 0 && <p className="mt-2">No players yet. Share the invite code so your party can join.</p>}
        <div className="mt-3 d-flex gap-2">
          {!gm && !active && (
            <button className="btn btn-primary" onClick={() => act('/ready', 'PUT', { ready: !currentMember?.isReady })}>
              {currentMember?.isReady ? 'Cancel ready' : 'Ready up'}
            </button>
          )}
          {gm && !active && (
            <button className="btn btn-primary" onClick={() => act('/session', 'PUT', { status: 'ACTIVE' })}>
              Start session
            </button>
          )}
          {gm && active && (
            <button className="btn btn-primary" onClick={() => act('/session', 'PUT', { status: 'ENDED' })}>
              End session
            </button>
          )}
        </div>
        <h3 className="h5 mt-4">Recent activity</h3>
        {campaign.activity.length === 0 && <p>Nothing has happened yet.</p>}
        {campaign.activity.slice(0, 12).map((a) => (
          <p key={a.id} className="item d-flex justify-content-between gap-3">
            <span>{a.message}</span>
            <small className="text-nowrap">{new Date(a.createdAt).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</small>
          </p>
        ))}
      </div>
    </>
  );
}

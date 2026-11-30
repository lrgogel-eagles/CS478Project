import { ChangeEvent, useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { downloadFile, readJsonFile, request } from '../api/client';
import { campaignPath, loadCampaign } from '../api/campaign';
import { watchCampaign } from '../api/live';
import { useAuth } from '../auth';
import { sectionLabels, sections } from './workspace/types';
import type { CampaignRoll, CampaignState, Character, Section } from './workspace/types';
import { OverviewPanel } from './workspace/OverviewPanel';
import { ResourcePanel } from './workspace/ResourcePanel';
import { DicePanel } from './workspace/DicePanel';

const MAX_CHARACTER_BYTES = 2 * 1024 * 1024;

const statusText = { LOBBY: 'In the lobby', ACTIVE: 'Session in progress', ENDED: 'Session ended' };

export default function Workspace() {
  const { id = '' } = useParams();
  const campaignId = Number(id);
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [campaign, setCampaign] = useState<CampaignState | null>(null);
  const [loadError, setLoadError] = useState('');
  const [error, setError] = useState('');
  const [removed, setRemoved] = useState(false);
  const [live, setLive] = useState(true);
  const [copied, setCopied] = useState(false);
  const reloadTimer = useRef<number>();
  const hash = location.hash.slice(1) as Section;
  const section = sections.includes(hash) ? hash : 'overview';

  const refresh = useCallback(async () => {
    try {
      setCampaign(await loadCampaign(campaignId));
      setLoadError('');
    } catch (e) {
      setLoadError((e as Error).message);
    }
  }, [campaignId]);

  useEffect(() => {
    setCampaign(null);
    setRemoved(false);
    refresh();
    const stop = watchCampaign(campaignId, {
      onChange: () => {
        window.clearTimeout(reloadTimer.current);
        reloadTimer.current = window.setTimeout(refresh, 150);
      },
      onRemoved: () => setRemoved(true),
      onConnection: setLive,
    });
    return () => {
      window.clearTimeout(reloadTimer.current);
      stop();
    };
  }, [campaignId, refresh]);

  async function act(path: string, method = 'POST', body?: unknown) {
    setError('');
    try {
      await request(campaignPath(campaignId, path), { method, body: body instanceof Blob || body === undefined ? body : JSON.stringify(body) });
      await refresh();
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    }
  }

  async function roll(expression: string) {
    setError('');
    try {
      const result = await request<CampaignRoll>(campaignPath(campaignId, '/rolls'), { method: 'POST', body: JSON.stringify({ expression }) });
      await refresh();
      return result;
    } catch (e) {
      setError((e as Error).message);
      return null;
    }
  }

  async function download(path: string, fallbackName: string) {
    setError('');
    try {
      await downloadFile(campaignPath(campaignId, path), fallbackName);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function importCharacter(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      await act('/characters/import', 'POST', await readJsonFile(file, MAX_CHARACTER_BYTES));
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function copyCode(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setError(`Couldn't copy the code. It's ${code}.`);
    }
  }

  if (removed) {
    return (
      <div className="ck-original-screen">
        <div className="panel">
          <h3>You were removed from this campaign</h3>
          <p>The Game Master took you out of the party. Ask them for the invite code if that was a mistake.</p>
          <Link to="/campaigns">← Back to your campaigns</Link>
        </div>
      </div>
    );
  }

  if (!campaign) {
    return (
      <div className="ck-original-screen">
        <Link to="/campaigns">← Campaigns</Link>
        {loadError ? (
          <div role="alert" className="alert alert-warning mt-3">
            {loadError}{' '}
            <button className="btn btn-sm btn-outline-dark ms-2" onClick={refresh}>
              Try again
            </button>
          </div>
        ) : (
          <p className="mt-3">Loading campaign...</p>
        )}
      </div>
    );
  }

  const gm = campaign.role === 'GM';

  return (
    <div className="ck-original-screen">
      <div className="campaign-banner">
        <div>
          <div className="eyebrow">{(campaign.gameSystem || 'Tabletop RPG').toUpperCase()}</div>
          <h2>{campaign.name}</h2>
          <p>
            Session {campaign.sessionNumber} · {statusText[campaign.sessionStatus]}
          </p>
        </div>
        <div className="code-card">
          <span>INVITE CODE</span>
          <button onClick={() => copyCode(campaign.inviteCode)} title="Copy invite code">
            {campaign.inviteCode}
          </button>
          <small aria-live="polite">{copied ? 'Copied' : 'Click to copy'}</small>
        </div>
      </div>
      <div className="ck-backup-actions">
        <Link to="/campaigns">← Switch campaign</Link>
        {gm && (
          <button className="secondary small" onClick={() => download('/export', 'campaign.json')}>
            Export campaign
          </button>
        )}
      </div>
      {!live && (
        <div role="status" className="notice">
          Live updates paused. Trying to reconnect...
        </div>
      )}
      {error && (
        <div role="alert" className="alert alert-warning sticky-top">
          {error}
        </div>
      )}
      <div className="tabs">
        {sections.map((s) => (
          <button key={s} className={section === s ? 'active' : ''} aria-current={section === s ? 'page' : undefined} onClick={() => navigate({ hash: s })}>
            {sectionLabels[s]}
          </button>
        ))}
      </div>
      {section === 'overview' && <OverviewPanel campaign={campaign} userId={user?.id} act={act} />}
      {section === 'dice' && <DicePanel campaign={campaign} roll={roll} />}
      {section !== 'overview' && section !== 'dice' && (
        <ResourcePanel
          key={section}
          section={section}
          campaign={campaign}
          userId={user?.id}
          act={act}
          exportCharacter={(character: Character) => download(`/characters/${character.id}/export`, `${character.name}.character.json`)}
          importCharacter={importCharacter}
          showError={setError}
        />
      )}
    </div>
  );
}

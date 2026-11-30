import { CreateCampaignForm } from './campaigns/CreateCampaignForm';
import { JoinCampaignForm } from './campaigns/JoinCampaignForm';
import { ChangeEvent, FormEvent, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, readJsonFile, Campaign } from '../api/client';

const MAX_BACKUP_BYTES = 25 * 1024 * 1024;

export default function Campaigns() {
  const [campaigns, setCampaigns] = useState<Campaign[] | null>(null);
  const [name, setName] = useState('');
  const [system, setSystem] = useState('');
  const [description, setDescription] = useState('');
  const [code, setCode] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  function show(text: string, failed = false) {
    setMessage(failed ? '' : text);
    setError(failed ? text : '');
  }

  async function refresh() {
    try {
      setCampaigns(await api.campaigns());
    } catch (e) {
      setCampaigns((current) => current ?? []);
      show((e as Error).message, true);
    }
  }

  useEffect(() => {
    refresh();
  }, []);

  async function create(e: FormEvent) {
    e.preventDefault();
    try {
      const { campaign } = await api.createCampaign({ name, system, description });
      setName('');
      setSystem('');
      setDescription('');
      show(`Created ${campaign.name}. Invite code: ${campaign.inviteCode}`);
      await refresh();
    } catch (e) {
      show((e as Error).message, true);
    }
  }

  async function join(e: FormEvent) {
    e.preventDefault();
    try {
      const { campaign } = await api.joinCampaign(code.trim());
      setCode('');
      show(`Joined ${campaign.name}`);
      await refresh();
    } catch (e) {
      show((e as Error).message, true);
    }
  }

  async function importBackup(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const { campaign } = await api.importCampaign(await readJsonFile(file, MAX_BACKUP_BYTES));
      show(`Imported ${campaign.name}. Invite code: ${campaign.inviteCode}`);
      await refresh();
    } catch (error) {
      show((error as Error).message, true);
    }
  }

  return (
    <div className="ck-original-screen">
      <div className="hero">
        <div className="eyebrow">WELCOME TO CAMPAIGN KEEPER</div>
        <h2>
          Every legend begins
          <br />
          with a story.
        </h2>
        <p>Host your own campaign, gather your party, and keep your world organized in one place.</p>
      </div>
      {message && (
        <div role="status" className="notice">
          {message}
        </div>
      )}
      {error && (
        <div role="alert" className="notice">
          {error}
        </div>
      )}
      <section className="panel campaign-list-panel">
        <h3>Your campaigns</h3>
        {campaigns === null && <p>Loading campaigns...</p>}
        {campaigns?.length === 0 && <p>You aren't in any campaigns yet. Create one below or join with a code from your Game Master.</p>}
        {campaigns && campaigns.length > 0 && (
          <div className="welcome-grid">
            {campaigns.map((c) => (
              <div className="tile" key={c.id}>
                <h3>{c.name}</h3>
                <p>
                  {c.role === 'GM' ? 'Game Master' : 'Player'}
                  {c.gameSystem && ` · ${c.gameSystem}`} · Invite code: <strong>{c.inviteCode}</strong>
                </p>
                <Link className="primary" to={`/campaigns/${c.id}`}>
                  Open campaign →
                </Link>
              </div>
            ))}
          </div>
        )}
      </section>
      <div className="welcome-grid">
        <CreateCampaignForm create={create} name={name} system={system} description={description} setName={setName} setSystem={setSystem} setDescription={setDescription} />
        <JoinCampaignForm join={join} code={code} setCode={setCode} />
      </div>
      <div className="panel backup-panel">
        <h3>Restore a saved campaign</h3>
        <p>Game Masters can import a campaign backup file. It becomes a new campaign with a new invite code.</p>
        <input aria-label="Campaign backup JSON" type="file" accept=".json,application/json" onChange={importBackup} />
      </div>
    </div>
  );
}

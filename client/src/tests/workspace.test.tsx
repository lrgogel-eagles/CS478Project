import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '../auth';
import Workspace from '../pages/Workspace';
import { downloadFile, request, setToken, type User } from '../api/client';
import App from '../App';
import { loadCampaign } from '../api/campaign';
import { watchCampaign } from '../api/live';
import type { CampaignState, Character } from '../pages/workspace/types';

vi.mock('../api/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../api/client')>();
  return { ...actual, request: vi.fn(), downloadFile: vi.fn() };
});
vi.mock('../api/campaign', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../api/campaign')>();
  return { ...actual, loadCampaign: vi.fn() };
});
vi.mock('../api/live', () => ({ watchCampaign: vi.fn() }));
vi.mock('../dice/Die3D', () => ({ default: () => null }));

const gwen: User = { id: 1, email: 'gwen@example.com', displayName: 'Gwen' };
const milo: User = { id: 2, email: 'milo@example.com', displayName: 'Milo' };
const ana: User = { id: 3, email: 'ana@example.com', displayName: 'Ana' };

const seraphina: Character = {
  id: 5,
  ownerId: 3,
  name: 'Seraphina Vale',
  race: 'Half-elf',
  charClass: 'Wizard',
  level: 3,
  hitPoints: 14,
  maxHitPoints: 18,
  tempHitPoints: 0,
  armorClass: 12,
  speed: 30,
  gold: 25,
  abilityScores: { str: 8, dex: 14, con: 12, int: 17, wis: 13, cha: 10 },
  background: 'Sage',
  alignment: 'Neutral good',
  features: '',
  description: '',
  portraitUpdatedAt: null,
  items: [{ id: 1, name: 'Torch', quantity: 3, weight: 1 }],
};

const thorne = { id: 1, name: 'Archivist Thorne', description: 'An old scholar', location: 'Ruined observatory', gmNotes: 'Knows the way in' };

function crown(changes: Partial<CampaignState> = {}): CampaignState {
  return {
    id: 7,
    name: 'The Shattered Crown',
    description: '',
    gameSystem: 'D&D 5e',
    inviteCode: 'CROWN7',
    sessionStatus: 'LOBBY',
    sessionNumber: 3,
    role: 'GM',
    members: [
      { userId: 1, displayName: 'Gwen', role: 'GM', isReady: false },
      { userId: 2, displayName: 'Milo', role: 'PLAYER', isReady: true },
      { userId: 3, displayName: 'Ana', role: 'PLAYER', isReady: false },
    ],
    activity: [],
    characters: [],
    quests: [],
    npcs: [],
    notes: [],
    events: [],
    rolls: [],
    ...changes,
  };
}

async function open(campaign: CampaignState, user: User = gwen, hash = '') {
  sessionStorage.setItem('ck_user', JSON.stringify(user));
  vi.mocked(loadCampaign).mockResolvedValue(campaign);
  const view = render(
    <AuthProvider>
      <MemoryRouter initialEntries={[`/campaigns/7${hash}`]}>
        <Routes>
          <Route path="/campaigns/:id" element={<Workspace />} />
        </Routes>
      </MemoryRouter>
    </AuthProvider>
  );
  await screen.findByRole('heading', { name: campaign.name });
  return view;
}

function lastRequest() {
  const [path, options] = vi.mocked(request).mock.lastCall as [string, RequestInit];
  return { path, method: options.method, body: options.body ? JSON.parse(String(options.body)) : undefined };
}

function live() {
  return vi.mocked(watchCampaign).mock.calls[0][1];
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(request).mockResolvedValue(undefined);
  vi.mocked(watchCampaign).mockReturnValue(() => {});
});

describe('Workspace', () => {
  it('shows a loading message and then the campaign banner', async () => {
    sessionStorage.setItem('ck_user', JSON.stringify(gwen));
    vi.mocked(loadCampaign).mockResolvedValue(crown());
    render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/campaigns/7']}>
          <Routes>
            <Route path="/campaigns/:id" element={<Workspace />} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>
    );
    expect(screen.getByText('Loading campaign...')).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'The Shattered Crown' })).toBeInTheDocument();
    expect(loadCampaign).toHaveBeenCalledWith(7);
    expect(screen.getByText('D&D 5E')).toBeInTheDocument();
    expect(screen.getByText('Session 3 · In the lobby')).toBeInTheDocument();
  });

  it('shows the load error with a way to try again', async () => {
    sessionStorage.setItem('ck_user', JSON.stringify(gwen));
    vi.mocked(loadCampaign).mockRejectedValueOnce(new Error('Campaign not found')).mockResolvedValue(crown());
    render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/campaigns/7']}>
          <Routes>
            <Route path="/campaigns/:id" element={<Workspace />} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>
    );
    expect(await screen.findByRole('alert')).toHaveTextContent('Campaign not found');
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('heading', { name: 'The Shattered Crown' })).toBeInTheDocument();
  });

  it('copies the invite code', async () => {
    const user = userEvent.setup();
    await open(crown());
    await user.click(screen.getByRole('button', { name: 'CROWN7' }));
    expect(await screen.findByText('Copied')).toBeInTheDocument();
    expect(await navigator.clipboard.readText()).toBe('CROWN7');
  });

  it('the GM can export the campaign', async () => {
    await open(crown());
    await userEvent.click(screen.getByRole('button', { name: 'Export campaign' }));
    expect(downloadFile).toHaveBeenCalledWith('/api/campaigns/7/export', 'campaign.json');
  });

  it('hides campaign export from players', async () => {
    await open(crown({ role: 'PLAYER' }), milo);
    expect(screen.queryByRole('button', { name: 'Export campaign' })).not.toBeInTheDocument();
  });

  it('opens the tab from the address and switches tabs', async () => {
    await open(crown(), gwen, '#quests');
    expect(screen.getByRole('heading', { name: 'Add quest' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'NPCs' }));
    expect(screen.getByRole('heading', { name: 'Add NPC' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'NPCs' })).toHaveAttribute('aria-current', 'page');
  });

  it('shows request errors from the server', async () => {
    vi.mocked(request).mockRejectedValue(new Error('Only the GM can start a session'));
    await open(crown());
    await userEvent.click(screen.getByRole('button', { name: 'Start session' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Only the GM can start a session');
  });
});

describe('Overview tab', () => {
  it('shows the party and how many players are ready', async () => {
    await open(crown({ activity: [{ id: 1, displayName: 'Milo', kind: 'ready', message: 'Milo is ready', createdAt: '2026-11-29T18:00:00Z' }] }), ana);
    expect(screen.getByText('1 of 2 players ready', { exact: false })).toBeInTheDocument();
    expect(screen.getByText('Ana (you)')).toBeInTheDocument();
    expect(screen.getByText('Milo is ready')).toBeInTheDocument();
  });

  it('lets a player ready up', async () => {
    await open(crown({ role: 'PLAYER' }), ana);
    await userEvent.click(screen.getByRole('button', { name: 'Ready up' }));
    expect(lastRequest()).toEqual({ path: '/api/campaigns/7/ready', method: 'PUT', body: { ready: true } });
    await waitFor(() => expect(loadCampaign).toHaveBeenCalledTimes(2));
  });

  it('lets a ready player cancel', async () => {
    await open(crown({ role: 'PLAYER' }), milo);
    await userEvent.click(screen.getByRole('button', { name: 'Cancel ready' }));
    expect(lastRequest().body).toEqual({ ready: false });
  });

  it('lets the GM start and end the session', async () => {
    await open(crown());
    await userEvent.click(screen.getByRole('button', { name: 'Start session' }));
    expect(lastRequest()).toEqual({ path: '/api/campaigns/7/session', method: 'PUT', body: { status: 'ACTIVE' } });
    vi.mocked(loadCampaign).mockResolvedValue(crown({ sessionStatus: 'ACTIVE' }));
    await act(async () => live().onChange());
    await userEvent.click(await screen.findByRole('button', { name: 'End session' }));
    expect(lastRequest().body).toEqual({ status: 'ENDED' });
  });

  it('asks the GM to confirm before removing a player', async () => {
    await open(crown());
    await userEvent.click(screen.getAllByRole('button', { name: 'Remove player' })[0]);
    expect(request).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Remove Milo?' }));
    expect(lastRequest()).toEqual({ path: '/api/campaigns/7/members/2', method: 'DELETE', body: undefined });
  });

  it('does not let players remove anyone', async () => {
    await open(crown({ role: 'PLAYER' }), ana);
    expect(screen.queryByRole('button', { name: 'Remove player' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Start session' })).not.toBeInTheDocument();
  });
});

describe('Characters tab', () => {
  it('creates a character with ability scores in the shape the server expects', async () => {
    await open(crown({ role: 'PLAYER' }), ana, '#characters');
    expect(screen.getByText('No entries yet.')).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('Name'), 'Seraphina Vale');
    await userEvent.type(screen.getByLabelText('Class'), 'Wizard');
    fireEvent.change(screen.getByLabelText('INT'), { target: { value: '17' } });
    fireEvent.change(screen.getByLabelText('Level'), { target: { value: '3' } });
    await userEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect(lastRequest()).toEqual({
      path: '/api/campaigns/7/characters',
      method: 'POST',
      body: {
        name: 'Seraphina Vale',
        charClass: 'Wizard',
        level: 3,
        maxHitPoints: 10,
        hitPoints: 10,
        tempHitPoints: 0,
        armorClass: 10,
        speed: 30,
        gold: 0,
        race: '',
        background: '',
        alignment: '',
        features: '',
        description: '',
        abilityScores: { str: 10, dex: 10, con: 10, int: 17, wis: 10, cha: 10 },
      },
    });
    expect(screen.getByLabelText('Name')).toHaveValue('');
  });

  it('shows the character sheet and edits it', async () => {
    await open(crown({ role: 'PLAYER', characters: [seraphina] }), ana, '#characters');
    expect(screen.getByText('Wizard · Half-elf · Level 3 · HP 14/18 · Temporary HP 0')).toBeInTheDocument();
    expect(screen.getByText('INT: 17')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Edit' }));
    expect(screen.getByRole('heading', { name: 'Edit character' })).toBeInTheDocument();
    expect(screen.getByLabelText('DEX')).toHaveValue(14);
    await userEvent.clear(screen.getByLabelText('Race'));
    await userEvent.type(screen.getByLabelText('Race'), 'Elf');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(lastRequest().path).toBe('/api/campaigns/7/characters/5');
    expect(lastRequest().method).toBe('PATCH');
    expect(lastRequest().body).toMatchObject({ race: 'Elf', abilityScores: seraphina.abilityScores });
  });

  it('applies damage to your own character', async () => {
    await open(crown({ role: 'PLAYER', characters: [seraphina] }), ana, '#characters');
    fireEvent.change(screen.getByLabelText('HP amount'), { target: { value: '4' } });
    await userEvent.click(screen.getByRole('button', { name: 'damage' }));
    expect(lastRequest()).toEqual({ path: '/api/campaigns/7/characters/5/hit-points', method: 'POST', body: { action: 'damage', amount: 4 } });
  });

  it('adds and removes inventory items', async () => {
    await open(crown({ role: 'PLAYER', characters: [seraphina] }), ana, '#characters');
    expect(screen.getByText('Inventory · 3 lb carried')).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('Item name'), 'Rope');
    fireEvent.change(screen.getByLabelText('Quantity'), { target: { value: '2' } });
    fireEvent.change(screen.getByLabelText('Weight in pounds'), { target: { value: '10' } });
    await userEvent.click(screen.getByRole('button', { name: 'Add item' }));
    expect(lastRequest()).toEqual({ path: '/api/campaigns/7/characters/5/items', method: 'POST', body: { name: 'Rope', quantity: 2, weight: 10 } });
    await userEvent.click(screen.getByRole('button', { name: 'Remove Torch' }));
    expect(lastRequest()).toEqual({ path: '/api/campaigns/7/characters/5/items/1', method: 'DELETE', body: undefined });
  });

  it("a player can export but not edit someone else's character", async () => {
    await open(crown({ role: 'PLAYER', characters: [seraphina] }), milo, '#characters');
    expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'damage' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add item' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Export JSON' }));
    expect(downloadFile).toHaveBeenCalledWith('/api/campaigns/7/characters/5/export', 'Seraphina Vale.character.json');
  });

  it('turns down portraits that are not images', async () => {
    await open(crown({ role: 'PLAYER', characters: [seraphina] }), ana, '#characters');
    const input = screen.getByText('Portrait').querySelector('input') as HTMLInputElement;
    await userEvent.upload(input, new File(['hello'], 'notes.txt', { type: 'text/plain' }), { applyAccept: false });
    expect(await screen.findByRole('alert')).toHaveTextContent('Use a PNG, JPEG or WebP image smaller than 1 MB');
    expect(request).not.toHaveBeenCalled();
  });

  it('imports a character file', async () => {
    await open(crown({ role: 'PLAYER' }), ana, '#characters');
    const input = screen.getByText('Import character JSON').querySelector('input') as HTMLInputElement;
    await userEvent.upload(input, new File(['{"name":"Seraphina Vale"}'], 'seraphina.json', { type: 'application/json' }));
    await waitFor(() => expect(lastRequest()).toEqual({ path: '/api/campaigns/7/characters/import', method: 'POST', body: { name: 'Seraphina Vale' } }));
  });
});

describe('Quests and NPCs tabs', () => {
  const quest = { id: 4, title: 'The Missing Archivist', description: 'Find him', status: 'ACTIVE' as const, reward: '50 gp', isGmOnly: false, npcIds: [1] };

  it('shows quest status, reward and the people involved', async () => {
    await open(crown({ quests: [quest], npcs: [thorne] }), gwen, '#quests');
    expect(screen.getByText('Active', { selector: '.badge' })).toBeInTheDocument();
    expect(screen.getByText('Reward: 50 gp')).toBeInTheDocument();
    expect(screen.getByText('People: Archivist Thorne')).toBeInTheDocument();
  });

  it('lets the GM add a hidden quest linked to an NPC', async () => {
    await open(crown({ npcs: [thorne] }), gwen, '#quests');
    await userEvent.type(screen.getByLabelText('Title'), 'Clear the crypt');
    await userEvent.selectOptions(screen.getByLabelText('Status'), 'ACTIVE');
    await userEvent.click(screen.getByLabelText('Archivist Thorne'));
    await userEvent.click(screen.getByLabelText('GM only'));
    await userEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect(lastRequest()).toEqual({
      path: '/api/campaigns/7/quests',
      method: 'POST',
      body: { title: 'Clear the crypt', description: '', status: 'ACTIVE', reward: '', isGmOnly: true, npcIds: [1] },
    });
  });

  it('asks for a second click before deleting', async () => {
    await open(crown({ quests: [quest] }), gwen, '#quests');
    await userEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(request).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Confirm delete' }));
    expect(lastRequest()).toEqual({ path: '/api/campaigns/7/quests/4', method: 'DELETE', body: undefined });
  });

  it('shows players the quest list without a form', async () => {
    await open(crown({ role: 'PLAYER' }), milo, '#quests');
    expect(screen.getByText('No entries yet. The Game Master adds these.')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Add quest' })).not.toBeInTheDocument();
  });

  it('shows GM notes on NPCs to the GM only', async () => {
    await open(crown({ npcs: [thorne] }), gwen, '#npcs');
    expect(screen.getByText('Found at Ruined observatory')).toBeInTheDocument();
    expect(screen.getByText('GM notes: Knows the way in')).toBeInTheDocument();
    expect(screen.getByLabelText('GM notes (only you can see these)')).toBeInTheDocument();
  });

  it('shows players NPCs without a form', async () => {
    await open(crown({ role: 'PLAYER', npcs: [{ ...thorne, gmNotes: undefined }] }), milo, '#npcs');
    expect(screen.getByText('An old scholar')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Add NPC' })).not.toBeInTheDocument();
  });
});

describe('Notes and events tabs', () => {
  it("starts a new note on today's date", async () => {
    const now = new Date();
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    await open(crown(), gwen, '#notes');
    expect(screen.getByLabelText('Session date')).toHaveValue(today);
    await userEvent.type(screen.getByLabelText('Title'), 'Session 3');
    await userEvent.type(screen.getByLabelText('Notes'), 'We found the map');
    await userEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect(lastRequest()).toEqual({
      path: '/api/campaigns/7/notes',
      method: 'POST',
      body: { title: 'Session 3', body: 'We found the map', sessionDate: today, isGmOnly: false },
    });
  });

  it('sends event times as ISO strings', async () => {
    await open(crown(), gwen, '#events');
    await userEvent.type(screen.getByLabelText('Title'), 'Session 4');
    fireEvent.change(screen.getByLabelText('Starts'), { target: { value: '2026-12-02T10:00' } });
    fireEvent.change(screen.getByLabelText('Ends'), { target: { value: '2026-12-02T13:00' } });
    await userEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect(lastRequest().body).toEqual({
      title: 'Session 4',
      description: '',
      startsAt: new Date('2026-12-02T10:00').toISOString(),
      endsAt: new Date('2026-12-02T13:00').toISOString(),
      isGmOnly: false,
    });
  });

  it('fills the edit form with the event times in local time', async () => {
    const event = { id: 2, title: 'Session 4', description: '', startsAt: new Date('2026-12-02T10:00').toISOString(), endsAt: new Date('2026-12-02T13:00').toISOString(), isGmOnly: false };
    await open(crown({ events: [event] }), gwen, '#events');
    await userEvent.click(screen.getByRole('button', { name: 'Edit' }));
    expect(screen.getByLabelText('Starts')).toHaveValue('2026-12-02T10:00');
    expect(screen.getByLabelText('Ends')).toHaveValue('2026-12-02T13:00');
  });
});

describe('Live session tab', () => {
  it('rolls dice and shows the result and roll history', async () => {
    const rolls = [{ id: 9, userId: 2, displayName: 'Milo', expression: '1d20', results: [15], modifier: 0, total: 15, rolledAt: '2026-11-29T18:00:00Z' }];
    await open(crown({ rolls }), gwen, '#dice');
    expect(screen.getByText('Milo rolled 1d20: 15 = 15')).toBeInTheDocument();
    vi.mocked(request).mockResolvedValueOnce({ ...rolls[0], id: 10, userId: 1, displayName: 'Gwen', expression: '2d6+3', results: [4, 5], modifier: 3, total: 12 });
    fireEvent.change(screen.getByLabelText('Count'), { target: { value: '2' } });
    await userEvent.selectOptions(screen.getByLabelText('Die'), '6');
    fireEvent.change(screen.getByLabelText('Bonus'), { target: { value: '3' } });
    await userEvent.click(screen.getByRole('button', { name: 'Roll' }));
    expect(lastRequest()).toEqual({ path: '/api/campaigns/7/rolls', method: 'POST', body: { expression: '2d6+3' } });
    expect(await screen.findByText('Total: 12')).toBeInTheDocument();
    expect(screen.getByLabelText('Die 1: 4')).toBeInTheDocument();
    expect(screen.getByLabelText('Die 2: 5')).toBeInTheDocument();
  });

  it('writes a negative bonus into the expression', async () => {
    await open(crown(), gwen, '#dice');
    fireEvent.change(screen.getByLabelText('Bonus'), { target: { value: '-2' } });
    await userEvent.click(screen.getByRole('button', { name: 'Roll' }));
    expect(lastRequest().body).toEqual({ expression: '1d20-2' });
  });
});

describe('Live updates', () => {
  it('watches the campaign and reloads when something changes', async () => {
    await open(crown());
    expect(watchCampaign).toHaveBeenCalledWith(7, expect.any(Object));
    vi.mocked(loadCampaign).mockResolvedValue(crown({ name: 'The Mended Crown' }));
    act(() => live().onChange());
    expect(await screen.findByRole('heading', { name: 'The Mended Crown' })).toBeInTheDocument();
  });

  it('shows a notice while disconnected', async () => {
    await open(crown());
    act(() => live().onConnection(false));
    expect(screen.getByText('Live updates paused. Trying to reconnect...')).toBeInTheDocument();
    act(() => live().onConnection(true));
    expect(screen.queryByText('Live updates paused. Trying to reconnect...')).not.toBeInTheDocument();
  });

  it('tells a player when the GM removes them', async () => {
    await open(crown({ role: 'PLAYER' }), milo);
    act(() => live().onRemoved());
    expect(screen.getByRole('heading', { name: 'You were removed from this campaign' })).toBeInTheDocument();
  });

  it('stops watching when the page closes', async () => {
    const stop = vi.fn();
    vi.mocked(watchCampaign).mockReturnValue(stop);
    const { unmount } = await open(crown());
    unmount();
    expect(stop).toHaveBeenCalled();
  });
});

describe('Sidebar', () => {
  afterEach(() => {
    setToken(null);
    sessionStorage.removeItem('ck_user');
    window.history.pushState({}, '', '/');
  });

  it('Live session opens the overview with the session controls', async () => {
    setToken('token');
    sessionStorage.setItem('ck_user', JSON.stringify(gwen));
    vi.mocked(loadCampaign).mockResolvedValue(crown());
    window.history.pushState({}, '', '/campaigns/7#characters');
    render(<App />);
    await screen.findByRole('heading', { name: 'The Shattered Crown' });
    await userEvent.click(screen.getByRole('link', { name: /Live session/ }));
    expect(screen.getByRole('link', { name: /Live session/ })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('button', { name: 'Start session' })).toBeInTheDocument();
  });
});

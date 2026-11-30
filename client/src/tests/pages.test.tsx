import { beforeEach, describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../auth';
import Login from '../pages/Login';
import Campaigns from '../pages/Campaigns';
import Dice from '../pages/Dice';
import { api, type Campaign } from '../api/client';

vi.mock('../api/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../api/client')>();
  return { ...actual, api: { login: vi.fn(), signup: vi.fn(), campaigns: vi.fn(), createCampaign: vi.fn(), importCampaign: vi.fn(), joinCampaign: vi.fn(), roll: vi.fn() } };
});

const renderPage = (page: React.ReactNode) =>
  render(
    <AuthProvider>
      <MemoryRouter>{page}</MemoryRouter>
    </AuthProvider>
  );

const dragonQuest: Campaign = {
  id: 1,
  name: 'Dragon Quest',
  description: '',
  gameSystem: 'D&D 5e',
  inviteCode: 'DRAGON1',
  sessionStatus: 'LOBBY',
  sessionNumber: 1,
  role: 'GM',
};

beforeEach(() => {
  vi.resetAllMocks();
});

describe('Login', () => {
  it('switches between log in and sign up tabs', async () => {
    renderPage(<Login />);
    expect(screen.getByRole('button', { name: 'Log in' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('tab', { name: 'Sign up' }));
    expect(screen.getByLabelText('Name')).toBeInTheDocument();
  });

  it('shows login errors', async () => {
    vi.mocked(api.login).mockRejectedValue(new Error('Wrong password'));
    renderPage(<Login />);
    await userEvent.type(screen.getByLabelText('Email'), 'a@example.com');
    await userEvent.type(screen.getByLabelText('Password'), '123456');
    await userEvent.click(screen.getByRole('button', { name: 'Log in' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Wrong password');
  });

  it('signs up with a display name and saves the session', async () => {
    vi.mocked(api.signup).mockResolvedValue({ token: 'new-token', user: { id: 4, email: 'ava@example.com', displayName: 'Ava' } });
    renderPage(<Login />);
    await userEvent.click(screen.getByRole('tab', { name: 'Sign up' }));
    await userEvent.type(screen.getByLabelText('Name'), 'Ava');
    await userEvent.type(screen.getByLabelText('Email'), 'ava@example.com');
    await userEvent.type(screen.getByLabelText('Password'), 'secret1');
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }));
    expect(api.signup).toHaveBeenCalledWith('Ava', 'ava@example.com', 'secret1');
    expect(sessionStorage.getItem('ck_token')).toBe('new-token');
    expect(JSON.parse(sessionStorage.getItem('ck_user') ?? '{}').displayName).toBe('Ava');
  });
});

describe('Campaigns', () => {
  it('shows a loading message and then the campaigns with roles', async () => {
    vi.mocked(api.campaigns).mockResolvedValue([dragonQuest, { ...dragonQuest, id: 2, name: 'Night Market', gameSystem: '', role: 'PLAYER' }]);
    renderPage(<Campaigns />);
    expect(screen.getByText('Loading campaigns...')).toBeInTheDocument();
    expect(await screen.findByText('Dragon Quest')).toBeInTheDocument();
    expect(screen.getByText(/Game Master · D&D 5e/)).toBeInTheDocument();
    expect(screen.getByText(/^Player · Invite code/)).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: /Open campaign/ })[0]).toHaveAttribute('href', '/campaigns/1');
  });

  it('tells new users how to get started when they have no campaigns', async () => {
    vi.mocked(api.campaigns).mockResolvedValue([]);
    renderPage(<Campaigns />);
    expect(await screen.findByText(/aren't in any campaigns yet/)).toBeInTheDocument();
  });

  it('shows an error if the campaign list fails to load', async () => {
    vi.mocked(api.campaigns).mockRejectedValue(new Error("Couldn't reach the server. Check that it's running."));
    renderPage(<Campaigns />);
    expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't reach the server");
    expect(screen.queryByText('Loading campaigns...')).not.toBeInTheDocument();
  });

  it('creates a campaign and displays invite code', async () => {
    vi.mocked(api.campaigns).mockResolvedValue([]);
    vi.mocked(api.createCampaign).mockResolvedValue({ campaign: { ...dragonQuest, id: 2, name: 'New World', inviteCode: 'ABC123' }, role: 'GM' });
    renderPage(<Campaigns />);
    await screen.findByText('Create a new campaign');
    await userEvent.type(screen.getByLabelText('Campaign name'), 'New World');
    await userEvent.type(screen.getByLabelText('Tabletop game system'), 'Pathfinder');
    await userEvent.click(screen.getByRole('button', { name: /Create campaign/ }));
    expect(api.createCampaign).toHaveBeenCalledWith({ name: 'New World', system: 'Pathfinder', description: '' });
    expect(await screen.findByRole('status')).toHaveTextContent('Created New World. Invite code: ABC123');
  });

  it('shows invalid invite code error', async () => {
    vi.mocked(api.campaigns).mockResolvedValue([]);
    vi.mocked(api.joinCampaign).mockRejectedValue(new Error('Invalid invite code'));
    renderPage(<Campaigns />);
    await userEvent.type(screen.getByLabelText('Invite code'), ' BAD ');
    await userEvent.click(screen.getByRole('button', { name: /Join campaign/ }));
    expect(api.joinCampaign).toHaveBeenCalledWith('BAD');
    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid invite code');
  });

  it('refuses a backup file that is not JSON', async () => {
    vi.mocked(api.campaigns).mockResolvedValue([]);
    renderPage(<Campaigns />);
    await userEvent.upload(screen.getByLabelText('Campaign backup JSON'), new File(['not json'], 'backup.json', { type: 'application/json' }));
    expect(await screen.findByRole('alert')).toHaveTextContent("That file isn't valid JSON.");
    expect(api.importCampaign).not.toHaveBeenCalled();
  });
});

describe('Dice', () => {
  it('rejects invalid notation', async () => {
    renderPage(<Dice />);
    for (const notation of ['abc', '2d7', '101d6']) {
      await userEvent.clear(screen.getByLabelText('Dice notation'));
      await userEvent.type(screen.getByLabelText('Dice notation'), notation);
      await userEvent.click(screen.getByRole('button', { name: 'Roll Dice' }));
      expect(screen.getByRole('alert')).toHaveTextContent('Invalid dice notation');
    }
    expect(api.roll).not.toHaveBeenCalled();
  });

  it('shows each die and total', async () => {
    vi.mocked(api.roll).mockResolvedValue({ expression: '2d6+3', results: [4, 5], modifier: 3, total: 12 });
    renderPage(<Dice />);
    await userEvent.click(screen.getByRole('button', { name: 'Roll Dice' }));
    expect(api.roll).toHaveBeenCalledWith('2d6+3');
    expect(await screen.findByLabelText('Die 1: 4')).toBeInTheDocument();
    expect(screen.getByLabelText('Die 2: 5')).toBeInTheDocument();
    expect(screen.getByText('Modifier: +3')).toBeInTheDocument();
    expect(screen.getByText('12')).toBeInTheDocument();
  });
});

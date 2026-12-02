import { afterEach, describe, expect, it, vi } from 'vitest';
import { api, downloadFile, readJsonFile, request, setToken, whenLoggedOut } from '../api/client';

function respond(status: number, body?: unknown) {
  return vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(body === undefined ? null : JSON.stringify(body), { status }));
}

function sent(fetchMock: ReturnType<typeof respond>) {
  const [path, options] = fetchMock.mock.calls[0] as [string, RequestInit];
  return { path, options, headers: options.headers as Headers, body: typeof options.body === 'string' ? JSON.parse(options.body) : options.body };
}

afterEach(() => {
  setToken(null);
});

describe('api client', () => {
  it('sends the saved token as a Bearer header', async () => {
    setToken('abc123');
    const fetchMock = respond(200, []);
    await api.campaigns();
    const { path, headers } = sent(fetchMock);
    expect(path).toBe('/api/campaigns');
    expect(headers.get('Authorization')).toBe('Bearer abc123');
    expect(sessionStorage.getItem('ck_token')).toBe('abc123');
  });

  it('leaves out the Authorization header when logged out', async () => {
    const fetchMock = respond(200, { token: 't', user: { id: 1, email: 'a@example.com', displayName: 'A' } });
    await api.login('a@example.com', 'secret1');
    const { path, headers, body } = sent(fetchMock);
    expect(path).toBe('/api/auth/login');
    expect(headers.has('Authorization')).toBe(false);
    expect(body).toEqual({ email: 'a@example.com', password: 'secret1' });
  });

  it('signs up with the name as the display name', async () => {
    const fetchMock = respond(201, { token: 't', user: { id: 1, email: 'ava@example.com', displayName: 'Ava' } });
    await api.signup('Ava', 'ava@example.com', 'secret1');
    const { path, body } = sent(fetchMock);
    expect(path).toBe('/api/auth/register');
    expect(body).toEqual({ email: 'ava@example.com', password: 'secret1', displayName: 'Ava' });
  });

  it('sends the game system when creating a campaign', async () => {
    const fetchMock = respond(201, { campaign: { id: 1 }, role: 'GM' });
    await api.createCampaign({ name: 'Crown', system: 'D&D 5e', description: 'A broken kingdom' });
    expect(sent(fetchMock).body).toEqual({ name: 'Crown', gameSystem: 'D&D 5e', description: 'A broken kingdom' });
  });

  it('rolls dice through the dice route', async () => {
    const fetchMock = respond(200, { expression: '2d6+3', results: [1, 2], modifier: 3, total: 6 });
    const roll = await api.roll('2d6+3');
    expect(sent(fetchMock).path).toBe('/api/dice/roll');
    expect(sent(fetchMock).body).toEqual({ expression: '2d6+3' });
    expect(roll.total).toBe(6);
  });

  it('uses the error message from the server', async () => {
    respond(400, { error: 'Campaign name is required' });
    await expect(api.createCampaign({ name: '', system: '', description: '' })).rejects.toThrow('Campaign name is required');
  });

  it('falls back to the status code when the error has no message', async () => {
    respond(500);
    await expect(api.campaigns()).rejects.toThrow('Request failed (500)');
  });

  it('logs out when the server rejects the token', async () => {
    const loggedOut = vi.fn();
    whenLoggedOut(loggedOut);
    setToken('expired');
    respond(401, { error: 'Your session expired. Log in again.' });
    await expect(api.campaigns()).rejects.toThrow('Your session expired');
    expect(loggedOut).toHaveBeenCalled();
    expect(sessionStorage.getItem('ck_token')).toBeNull();
  });

  it('explains when the server cannot be reached', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('Failed to fetch'));
    await expect(api.campaigns()).rejects.toThrow("Couldn't reach the server. Check that it's running.");
  });

  it('returns nothing for a 204 response', async () => {
    respond(204);
    await expect(request('/api/campaigns/1/quests/2', { method: 'DELETE' })).resolves.toBeUndefined();
  });

  it('sends files as they are without a JSON content type', async () => {
    const fetchMock = respond(204);
    const image = new Blob(['png'], { type: 'image/png' });
    await request('/api/campaigns/1/characters/2/portrait', { method: 'PUT', body: image });
    const { options, headers } = sent(fetchMock);
    expect(options.body).toBe(image);
    expect(headers.has('Content-Type')).toBe(false);
  });
});

describe('downloadFile', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    Reflect.deleteProperty(URL, 'createObjectURL');
    Reflect.deleteProperty(URL, 'revokeObjectURL');
  });

  it('saves under the server file name and frees the link only after the click', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] });
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{}', { headers: { 'Content-Disposition': 'attachment; filename="crown.json"' } }));
    const revoke = vi.fn();
    Object.assign(URL, { createObjectURL: () => 'blob:crown', revokeObjectURL: revoke });
    const saved: string[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      saved.push(this.download);
    });
    await downloadFile('/api/campaigns/7/export', 'campaign.json');
    expect(saved).toEqual(['crown.json']);
    expect(revoke).not.toHaveBeenCalled();
    vi.runAllTimers();
    expect(revoke).toHaveBeenCalledWith('blob:crown');
  });
});

describe('readJsonFile', () => {
  it('reads a JSON file', async () => {
    await expect(readJsonFile(new File(['{"name":"Crown"}'], 'crown.json'), 1024)).resolves.toEqual({ name: 'Crown' });
  });

  it('rejects files over the limit or that are not JSON', async () => {
    await expect(readJsonFile(new File(['x'.repeat(2048)], 'big.json'), 1024)).rejects.toThrow('That file is too big');
    await expect(readJsonFile(new File(['{oops'], 'bad.json'), 1024)).rejects.toThrow("That file isn't valid JSON.");
  });
});

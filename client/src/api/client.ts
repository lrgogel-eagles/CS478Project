export const ROUTES = {
  login: '/api/auth/login',
  signup: '/api/auth/register',
  campaigns: '/api/campaigns',
  join: '/api/campaigns/join',
  importCampaign: '/api/campaigns/import',
  roll: '/api/dice/roll',
};

export type Role = 'GM' | 'PLAYER';

export type SessionStatus = 'LOBBY' | 'ACTIVE' | 'ENDED';

export type User = {
  id: number;
  email: string;
  displayName: string;
};

export type CampaignInfo = {
  id: number;
  name: string;
  description: string;
  gameSystem: string;
  inviteCode: string;
  sessionStatus: SessionStatus;
  sessionNumber: number;
};

export type Campaign = CampaignInfo & { role: Role };

export type Membership = {
  campaign: CampaignInfo;
  role: Role;
};

export type Roll = {
  expression: string;
  results: number[];
  modifier: number;
  total: number;
};

type Session = {
  token: string;
  user: User;
};

const TIMEOUT_MS = 15000;
const UPLOAD_TIMEOUT_MS = 60000;

let token = sessionStorage.getItem('ck_token');
let loggedOut: (() => void) | undefined;

export function setToken(value: string | null) {
  token = value;
  if (value) sessionStorage.setItem('ck_token', value);
  else sessionStorage.removeItem('ck_token');
}

export function getToken() {
  return token;
}

export function whenLoggedOut(handler: () => void) {
  loggedOut = handler;
}

async function send(path: string, options: RequestInit = {}) {
  const isFile = options.body instanceof Blob;
  const isUpload = isFile || path.endsWith('/import');
  const headers = new Headers(options.headers);
  if (options.body && !isFile) headers.set('Content-Type', 'application/json');
  if (token) headers.set('Authorization', `Bearer ${token}`);
  let response: Response;
  try {
    response = await fetch(path, { ...options, headers, signal: AbortSignal.timeout(isUpload ? UPLOAD_TIMEOUT_MS : TIMEOUT_MS) });
  } catch {
    throw new Error("Couldn't reach the server. Check that it's running.");
  }
  if (response.status === 401 && token) {
    setToken(null);
    loggedOut?.();
  }
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.error || `Request failed (${response.status})`);
  }
  return response;
}

export async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await send(path, options);
  if (response.status === 204) return undefined as T;
  return response.json();
}

export async function fetchImage(path: string) {
  return (await send(path)).blob();
}

export async function downloadFile(path: string, fallbackName: string) {
  const response = await send(path);
  const match = /filename="([^"]+)"/.exec(response.headers.get('Content-Disposition') ?? '');
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement('a');
  link.href = url;
  link.download = match?.[1] ?? fallbackName;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

export async function readJsonFile(file: File, maxBytes: number) {
  if (file.size > maxBytes) throw new Error(`That file is too big. The limit is ${Math.round(maxBytes / 1024 / 1024)} MB.`);
  try {
    return JSON.parse(await file.text());
  } catch {
    throw new Error("That file isn't valid JSON.");
  }
}

const post = <T>(url: string, data: unknown) => request<T>(url, { method: 'POST', body: JSON.stringify(data) });

export const api = {
  login: (email: string, password: string) => post<Session>(ROUTES.login, { email, password }),
  signup: (name: string, email: string, password: string) => post<Session>(ROUTES.signup, { email, password, displayName: name }),
  campaigns: () => request<Campaign[]>(ROUTES.campaigns),
  createCampaign: (data: { name: string; system: string; description: string }) =>
    post<Membership>(ROUTES.campaigns, { name: data.name, gameSystem: data.system, description: data.description }),
  importCampaign: (backup: unknown) => post<Membership>(ROUTES.importCampaign, backup),
  joinCampaign: (inviteCode: string) => post<Membership>(ROUTES.join, { inviteCode }),
  roll: (notation: string) => post<Roll>(ROUTES.roll, { expression: notation }),
};

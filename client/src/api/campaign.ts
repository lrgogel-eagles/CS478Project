import { request, type Membership } from './client';
import type { Activity, CalendarEvent, CampaignRoll, CampaignState, Character, InventoryItem, Member, Note, Npc, Quest } from '../pages/workspace/types';

export function campaignPath(id: number, path = '') {
  return `/api/campaigns/${id}${path}`;
}

export async function loadCampaign(id: number): Promise<CampaignState> {
  const get = <T>(path: string) => request<T>(campaignPath(id, path));
  const [membership, members, activity, characters, quests, npcs, notes, events, rolls] = await Promise.all([
    get<Membership>(''),
    get<Member[]>('/members'),
    get<Activity[]>('/activity?limit=30'),
    get<Omit<Character, 'items'>[]>('/characters'),
    get<Quest[]>('/quests'),
    get<Npc[]>('/npcs'),
    get<Note[]>('/notes'),
    get<CalendarEvent[]>('/events'),
    get<CampaignRoll[]>('/rolls?limit=20'),
  ]);
  const items = await Promise.all(characters.map((character) => get<InventoryItem[]>(`/characters/${character.id}/items`)));
  return {
    ...membership.campaign,
    role: membership.role,
    members,
    activity,
    characters: characters.map((character, index) => ({ ...character, items: items[index] })),
    quests,
    npcs,
    notes,
    events,
    rolls,
  };
}

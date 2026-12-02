import type { CampaignInfo, Role } from '../../api/client';

export type Member = {
  userId: number;
  displayName: string;
  role: Role;
  isReady: boolean;
};

export type AbilityScores = Record<'str' | 'dex' | 'con' | 'int' | 'wis' | 'cha', number>;

export type InventoryItem = {
  id: number;
  name: string;
  quantity: number;
  weight: number;
};

export type Character = {
  id: number;
  ownerId: number;
  name: string;
  race: string;
  charClass: string;
  level: number;
  hitPoints: number;
  maxHitPoints: number;
  tempHitPoints: number;
  armorClass: number;
  speed: number;
  gold: number;
  abilityScores: AbilityScores;
  background: string;
  alignment: string;
  features: string;
  description: string;
  portraitUpdatedAt: string | null;
  items: InventoryItem[];
};

export type QuestStatus = 'OPEN' | 'ACTIVE' | 'COMPLETED' | 'FAILED';

export type Quest = {
  id: number;
  title: string;
  description: string;
  status: QuestStatus;
  reward: string;
  isGmOnly: boolean;
  npcIds: number[];
};

export type Npc = {
  id: number;
  name: string;
  description: string;
  location: string;
  gmNotes?: string;
};

export type Note = {
  id: number;
  title: string;
  body: string;
  sessionDate: string;
  isGmOnly: boolean;
};

export type CalendarEvent = {
  id: number;
  title: string;
  description: string;
  startsAt: string;
  endsAt: string;
  isGmOnly: boolean;
};

export type Activity = {
  id: number;
  displayName: string | null;
  kind: string;
  message: string;
  createdAt: string;
};

export type CampaignRoll = {
  id: number;
  userId: number;
  displayName: string;
  expression: string;
  results: number[];
  modifier: number;
  total: number;
  rolledAt: string;
};

export type CampaignState = CampaignInfo & {
  role: Role;
  members: Member[];
  activity: Activity[];
  characters: Character[];
  quests: Quest[];
  npcs: Npc[];
  notes: Note[];
  events: CalendarEvent[];
  rolls: CampaignRoll[];
};

export type Item = Character | Quest | Npc | Note | CalendarEvent;

export type Section = 'overview' | 'characters' | 'quests' | 'npcs' | 'notes' | 'events' | 'dice';

export const sections: Section[] = ['overview', 'characters', 'quests', 'npcs', 'notes', 'events', 'dice'];

export const sectionLabels: Record<Section, string> = {
  overview: 'Overview',
  characters: 'Characters',
  quests: 'Quests',
  npcs: 'NPCs',
  notes: 'Notes',
  events: 'Events',
  dice: 'Live session',
};

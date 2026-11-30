import { ChangeEvent, FormEvent, useRef, useState } from 'react';
import { Portrait } from './Portrait';
import { Inventory } from './Inventory';
import type { CalendarEvent, CampaignState, Character, Item, Note, Npc, Quest } from './types';

type ResourceSection = 'characters' | 'quests' | 'npcs' | 'notes' | 'events';
type Draft = Record<string, string | number | boolean | number[]>;

type Props = {
  section: ResourceSection;
  campaign: CampaignState;
  userId?: number;
  act: (path: string, method?: string, body?: unknown) => Promise<boolean>;
  exportCharacter: (character: Character) => void;
  importCharacter: (event: ChangeEvent<HTMLInputElement>) => void;
  showError: (message: string) => void;
};

const ABILITIES = ['str', 'dex', 'con', 'int', 'wis', 'cha'] as const;
const QUEST_STATUSES = ['OPEN', 'ACTIVE', 'COMPLETED', 'FAILED'];
const PORTRAIT_TYPES = ['image/png', 'image/jpeg', 'image/webp'];

const characterNumbers: [string, string, number, number][] = [
  ['level', 'Level', 1, 20],
  ['maxHitPoints', 'Max HP', 0, 9999],
  ['hitPoints', 'Current HP', -999, 9999],
  ['tempHitPoints', 'Temp HP', 0, 9999],
  ['armorClass', 'Armor class', 0, 50],
  ['speed', 'Speed', 0, 200],
  ['gold', 'Gold', 0, 2147483647],
];

const characterText: [string, string, number][] = [
  ['race', 'Race', 40],
  ['background', 'Background', 60],
  ['alignment', 'Alignment', 30],
  ['features', 'Features and abilities', 5000],
  ['description', 'Description', 5000],
];

const fields: Record<ResourceSection, string[]> = {
  characters: ['name', 'charClass', ...characterNumbers.map(([key]) => key), ...characterText.map(([key]) => key)],
  quests: ['title', 'description', 'status', 'reward', 'isGmOnly', 'npcIds'],
  npcs: ['name', 'description', 'location', 'gmNotes'],
  notes: ['title', 'body', 'sessionDate', 'isGmOnly'],
  events: ['title', 'description', 'startsAt', 'endsAt', 'isGmOnly'],
};

const singular: Record<ResourceSection, string> = { characters: 'character', quests: 'quest', npcs: 'NPC', notes: 'note', events: 'event' };

function today() {
  return toLocalInput(new Date().toISOString()).slice(0, 10);
}

function toLocalInput(iso: string) {
  const date = new Date(iso);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

function formatWhen(iso: string) {
  return new Date(iso).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

function blankDraft(section: ResourceSection): Draft {
  if (section === 'characters') {
    return { name: '', charClass: '', level: 1, maxHitPoints: 10, hitPoints: 10, tempHitPoints: 0, armorClass: 10, speed: 30, gold: 0, race: '', background: '', alignment: '', features: '', description: '', str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 };
  }
  if (section === 'quests') return { title: '', description: '', status: 'OPEN', reward: '', isGmOnly: false, npcIds: [] };
  if (section === 'npcs') return { name: '', description: '', location: '', gmNotes: '' };
  if (section === 'notes') return { title: '', body: '', sessionDate: today(), isGmOnly: false };
  return { title: '', description: '', startsAt: '', endsAt: '', isGmOnly: false };
}

function draftFrom(section: ResourceSection, item: Item): Draft {
  const record = item as unknown as Draft;
  const draft = Object.fromEntries(fields[section].map((key) => [key, record[key] ?? ''])) as Draft;
  if (section === 'characters') Object.assign(draft, (item as Character).abilityScores);
  if (section === 'events') {
    draft.startsAt = toLocalInput((item as CalendarEvent).startsAt);
    draft.endsAt = toLocalInput((item as CalendarEvent).endsAt);
  }
  return draft;
}

function bodyFrom(section: ResourceSection, draft: Draft) {
  const body: Record<string, unknown> = Object.fromEntries(fields[section].map((key) => [key, draft[key]]));
  if (section === 'characters') body.abilityScores = Object.fromEntries(ABILITIES.map((ability) => [ability, draft[ability]]));
  if (section === 'events') {
    body.startsAt = new Date(String(draft.startsAt)).toISOString();
    body.endsAt = new Date(String(draft.endsAt)).toISOString();
  }
  return body;
}

function titleOf(item: Item) {
  return 'name' in item ? item.name : item.title;
}

function Details({ section, item, campaign }: { section: ResourceSection; item: Item; campaign: CampaignState }) {
  if (section === 'characters') {
    const c = item as Character;
    return (
      <>
        <p className="mb-1">
          {[c.charClass || 'Adventurer', c.race, `Level ${c.level}`, `HP ${c.hitPoints}/${c.maxHitPoints}`, `Temporary HP ${c.tempHitPoints}`].filter(Boolean).join(' · ')}
        </p>
        <p className="mb-1">
          AC {c.armorClass} · Speed {c.speed} · {c.gold} gp
          {c.background && ` · ${c.background}`}
          {c.alignment && ` · ${c.alignment}`}
        </p>
        <div className="small-muted mt-2">
          {ABILITIES.map((stat) => (
            <span key={stat} className="me-2">
              {stat.toUpperCase()}: {c.abilityScores[stat]}
            </span>
          ))}
        </div>
        {c.features && <p className="mt-2 mb-1">{c.features}</p>}
        {c.description && <p className="mb-1">{c.description}</p>}
      </>
    );
  }
  if (section === 'quests') {
    const q = item as Quest;
    const people = campaign.npcs.filter((npc) => q.npcIds.includes(npc.id)).map((npc) => npc.name);
    return (
      <>
        <p className="mb-1">
          <span className="badge bg-secondary me-2">{q.status[0] + q.status.slice(1).toLowerCase()}</span>
          {q.description}
        </p>
        {q.reward && <p className="mb-1">Reward: {q.reward}</p>}
        {people.length > 0 && <p className="mb-1">People: {people.join(', ')}</p>}
      </>
    );
  }
  if (section === 'npcs') {
    const n = item as Npc;
    return (
      <>
        {n.location && <p className="mb-1">Found at {n.location}</p>}
        {n.description && <p className="mb-1">{n.description}</p>}
        {n.gmNotes && <p className="mb-1">GM notes: {n.gmNotes}</p>}
      </>
    );
  }
  if (section === 'notes') {
    const n = item as Note;
    return (
      <>
        <p className="mb-1">{new Date(`${n.sessionDate}T12:00:00`).toLocaleDateString([], { month: 'long', day: 'numeric', year: 'numeric' })}</p>
        {n.body && <p className="mb-1">{n.body}</p>}
      </>
    );
  }
  const event = item as CalendarEvent;
  return (
    <>
      <p className="mb-1">
        {formatWhen(event.startsAt)} to {formatWhen(event.endsAt)}
      </p>
      {event.description && <p className="mb-1">{event.description}</p>}
    </>
  );
}

export function ResourcePanel({ section, campaign, userId, act, exportCharacter, importCharacter, showError }: Props) {
  const gm = campaign.role === 'GM';
  const [draft, setDraft] = useState<Draft>(() => blankDraft(section));
  const [editing, setEditing] = useState<Item | null>(null);
  const [confirming, setConfirming] = useState<number | null>(null);
  const [hpAmount, setHpAmount] = useState(1);
  const form = useRef<HTMLFormElement>(null);
  const items: Item[] = campaign[section];
  const canCreate = gm || section === 'characters';
  const canEdit = (item: Item) => gm || (section === 'characters' && (item as Character).ownerId === userId);
  const nameKey = fields[section][0];
  const detailKey = fields[section][1];

  const update = (key: string, value: Draft[string]) => setDraft((current) => ({ ...current, [key]: value }));

  function toggleNpc(npcId: number) {
    const ids = draft.npcIds as number[];
    update('npcIds', ids.includes(npcId) ? ids.filter((id) => id !== npcId) : [...ids, npcId]);
  }

  function reset() {
    setEditing(null);
    setDraft(blankDraft(section));
  }

  function edit(item: Item) {
    setEditing(item);
    setDraft(draftFrom(section, item));
    form.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    const path = editing ? `/${section}/${editing.id}` : `/${section}`;
    if (await act(path, editing ? 'PATCH' : 'POST', bodyFrom(section, draft))) reset();
  }

  async function remove(item: Item) {
    if (confirming !== item.id) {
      setConfirming(item.id);
      return;
    }
    setConfirming(null);
    if (await act(`/${section}/${item.id}`, 'DELETE') && editing?.id === item.id) reset();
  }

  function uploadPortrait(character: Character, file?: File) {
    if (!file) return;
    if (!PORTRAIT_TYPES.includes(file.type) || file.size > 1024 * 1024) {
      showError('Use a PNG, JPEG or WebP image smaller than 1 MB');
      return;
    }
    act(`/characters/${character.id}/portrait`, 'PUT', file);
  }

  return (
    <div className="panel">
      <div className="section-title">
        <h3>{section === 'npcs' ? 'NPCs' : section[0].toUpperCase() + section.slice(1)}</h3>
      </div>
      {items.map((item) => (
        <div className="item" key={item.id}>
          {section === 'characters' && <Portrait campaignId={campaign.id} character={item as Character} />}
          <div className="flex-grow-1">
            <strong>{titleOf(item)}</strong>
            {'isGmOnly' in item && item.isGmOnly && <span className="ms-2 badge bg-secondary">GM only</span>}
            <Details section={section} item={item} campaign={campaign} />
            {section === 'characters' && <Inventory character={item as Character} canEdit={canEdit(item)} act={act} />}
            <div className="d-flex gap-2 flex-wrap mt-2">
              {section === 'characters' && (
                <button className="btn btn-sm btn-outline-info" onClick={() => exportCharacter(item as Character)}>
                  Export JSON
                </button>
              )}
              {canEdit(item) && (
                <>
                  {section === 'characters' && (
                    <>
                      <label className="btn btn-sm btn-outline-light mb-0">
                        Portrait
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          hidden
                          onChange={(e) => {
                            uploadPortrait(item as Character, e.target.files?.[0]);
                            e.target.value = '';
                          }}
                        />
                      </label>
                      <input
                        className="form-control form-control-sm"
                        style={{ width: 80 }}
                        type="number"
                        min="0"
                        max="9999"
                        aria-label="HP amount"
                        value={hpAmount}
                        onChange={(e) => setHpAmount(Number(e.target.value))}
                      />
                      {(['damage', 'heal', 'temp'] as const).map((action) => (
                        <button
                          key={action}
                          className="btn btn-sm btn-outline-warning"
                          onClick={() => act(`/characters/${item.id}/hit-points`, 'POST', { action, amount: hpAmount })}
                        >
                          {action}
                        </button>
                      ))}
                    </>
                  )}
                  <button className="btn btn-sm btn-outline-light" onClick={() => edit(item)}>
                    Edit
                  </button>
                  <button className="btn btn-sm btn-outline-danger" onClick={() => remove(item)} onBlur={() => setConfirming(null)}>
                    {confirming === item.id ? 'Confirm delete' : 'Delete'}
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      ))}
      {!items.length && <p>{canCreate ? 'No entries yet.' : 'No entries yet. The Game Master adds these.'}</p>}
      {section === 'characters' && (
        <label className="btn btn-outline-info mt-3">
          Import character JSON
          <input type="file" accept=".json,application/json" hidden onChange={importCharacter} />
        </label>
      )}
      {canCreate && (
        <form className="mt-3" onSubmit={submit} ref={form}>
          <h3 className="h5">
            {editing ? 'Edit' : 'Add'} {singular[section]}
          </h3>
          <input
            className="form-control mb-2"
            placeholder={nameKey === 'name' ? `${singular[section][0].toUpperCase()}${singular[section].slice(1)} name` : 'Title'}
            aria-label={nameKey === 'name' ? 'Name' : 'Title'}
            value={String(draft[nameKey])}
            onChange={(e) => update(nameKey, e.target.value)}
            required
            maxLength={section === 'characters' ? 60 : section === 'npcs' ? 80 : 120}
          />
          {section === 'characters' ? (
            <input className="form-control mb-2" placeholder="Class" aria-label="Class" value={String(draft.charClass)} onChange={(e) => update('charClass', e.target.value)} maxLength={40} />
          ) : (
            <textarea
              className="form-control mb-2"
              placeholder={section === 'notes' ? 'What happened this session' : 'Description'}
              aria-label={section === 'notes' ? 'Notes' : 'Description'}
              value={String(draft[detailKey])}
              onChange={(e) => update(detailKey, e.target.value)}
              maxLength={section === 'notes' ? 20000 : section === 'events' ? 2000 : 5000}
            />
          )}
          {section === 'characters' && (
            <div className="row g-2 mb-3">
              {characterNumbers.map(([key, label, min, max]) => (
                <label key={key} className="col-6 col-md-3">
                  {label}
                  <input className="form-control" type="number" min={min} max={max} value={Number(draft[key])} onChange={(e) => update(key, Number(e.target.value))} />
                </label>
              ))}
              {ABILITIES.map((ability) => (
                <label key={ability} className="col-4 col-md-2">
                  {ability.toUpperCase()}
                  <input className="form-control" type="number" min="1" max="30" value={Number(draft[ability])} onChange={(e) => update(ability, Number(e.target.value))} />
                </label>
              ))}
              {characterText.map(([key, label, max]) => (
                <label key={key} className="col-md-6">
                  {label}
                  <input className="form-control" value={String(draft[key])} onChange={(e) => update(key, e.target.value)} maxLength={max} />
                </label>
              ))}
            </div>
          )}
          {section === 'quests' && (
            <div className="row g-2 mb-2">
              <label className="col-md-4">
                Status
                <select className="form-select" value={String(draft.status)} onChange={(e) => update('status', e.target.value)}>
                  {QUEST_STATUSES.map((status) => (
                    <option key={status} value={status}>
                      {status[0] + status.slice(1).toLowerCase()}
                    </option>
                  ))}
                </select>
              </label>
              <label className="col-md-8">
                Reward
                <input className="form-control" value={String(draft.reward)} onChange={(e) => update('reward', e.target.value)} maxLength={200} />
              </label>
            </div>
          )}
          {section === 'quests' && campaign.npcs.length > 0 && (
            <fieldset className="mb-2">
              <legend className="fs-6 mb-1">People involved</legend>
              {campaign.npcs.map((npc) => (
                <label key={npc.id} className="me-3">
                  <input type="checkbox" checked={(draft.npcIds as number[]).includes(npc.id)} onChange={() => toggleNpc(npc.id)} /> {npc.name}
                </label>
              ))}
            </fieldset>
          )}
          {section === 'npcs' && (
            <>
              <label className="d-block mb-2">
                Location
                <input className="form-control" value={String(draft.location)} onChange={(e) => update('location', e.target.value)} maxLength={120} />
              </label>
              <label className="d-block mb-2">
                GM notes (only you can see these)
                <textarea className="form-control" value={String(draft.gmNotes)} onChange={(e) => update('gmNotes', e.target.value)} maxLength={5000} />
              </label>
            </>
          )}
          {section === 'notes' && (
            <label className="d-block mb-2">
              Session date
              <input className="form-control" type="date" value={String(draft.sessionDate)} onChange={(e) => update('sessionDate', e.target.value)} required />
            </label>
          )}
          {section === 'events' && (
            <div className="row g-2 mb-2">
              <label className="col-md-6">
                Starts
                <input className="form-control" type="datetime-local" value={String(draft.startsAt)} onChange={(e) => update('startsAt', e.target.value)} required />
              </label>
              <label className="col-md-6">
                Ends
                <input className="form-control" type="datetime-local" value={String(draft.endsAt)} onChange={(e) => update('endsAt', e.target.value)} required />
              </label>
            </div>
          )}
          {gm && 'isGmOnly' in draft && (
            <label className="d-block mb-2">
              <input type="checkbox" checked={Boolean(draft.isGmOnly)} onChange={(e) => update('isGmOnly', e.target.checked)} /> GM only
            </label>
          )}
          <button className="btn btn-primary">{editing ? 'Save' : 'Add'}</button>
          {editing && (
            <button type="button" className="btn btn-outline-light ms-2" onClick={reset}>
              Cancel
            </button>
          )}
        </form>
      )}
    </div>
  );
}

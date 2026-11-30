import { FormEvent, useState } from 'react';
import Die3D from '../../dice/Die3D';
import type { CampaignRoll, CampaignState } from './types';

const MAX_3D_DICE = 8;

type Props = {
  campaign: CampaignState;
  roll: (expression: string) => Promise<CampaignRoll | null>;
};

function rollText(roll: CampaignRoll) {
  const modifier = roll.modifier === 0 ? '' : ` ${roll.modifier > 0 ? '+' : '-'} ${Math.abs(roll.modifier)}`;
  return `${roll.displayName} rolled ${roll.expression}: ${roll.results.join(', ')}${modifier} = ${roll.total}`;
}

export function DicePanel({ campaign, roll }: Props) {
  const [count, setCount] = useState(1);
  const [sides, setSides] = useState(20);
  const [bonus, setBonus] = useState(0);
  const [busy, setBusy] = useState(false);
  const [lastRoll, setLastRoll] = useState<(CampaignRoll & { sides: number }) | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    const expression = `${count}d${sides}${bonus === 0 ? '' : bonus > 0 ? `+${bonus}` : bonus}`;
    const result = await roll(expression);
    setBusy(false);
    if (result) setLastRoll({ ...result, sides });
  }

  const show3d = lastRoll !== null && lastRoll.results.length <= MAX_3D_DICE;

  return (
    <div className="panel">
      <div className="section-title">
        <h3>Dice Roller</h3>
      </div>
      <form onSubmit={submit} className="d-flex gap-2 flex-wrap align-items-end">
        <label>
          Count
          <input type="number" className="form-control" min="1" max="20" value={count} onChange={(e) => setCount(Number(e.target.value))} required />
        </label>
        <label>
          Die
          <select className="form-select" value={sides} onChange={(e) => setSides(Number(e.target.value))}>
            {[4, 6, 8, 10, 12, 20, 100].map((n) => (
              <option key={n} value={n}>
                d{n}
              </option>
            ))}
          </select>
        </label>
        <label>
          Bonus
          <input type="number" className="form-control" min="-100" max="100" value={bonus} onChange={(e) => setBonus(Number(e.target.value))} />
        </label>
        <button className="btn btn-primary" disabled={busy}>
          {busy ? 'Rolling...' : 'Roll'}
        </button>
      </form>
      {lastRoll && (
        <div className="dice-tray">
          <div className="dice-tray-heading">
            <span>{lastRoll.expression}</span>
            <strong className="dice-total">Total: {lastRoll.total}</strong>
          </div>
          <div className="dice-faces">
            {lastRoll.results.map((n, i) => (
              <div className={show3d ? 'die' : 'die flat'} key={`${lastRoll.id}-${i}`}>
                {show3d && <Die3D sides={lastRoll.sides} value={n} />}
                <strong aria-label={`Die ${i + 1}: ${n}`}>{n}</strong>
              </div>
            ))}
          </div>
        </div>
      )}
      <h3 className="h5 mt-4">Roll history</h3>
      {campaign.rolls.length === 0 && <p>No rolls yet. Everyone in the campaign sees rolls here as they happen.</p>}
      {campaign.rolls.map((r) => (
        <p className="item" key={r.id}>
          {rollText(r)}
        </p>
      ))}
    </div>
  );
}

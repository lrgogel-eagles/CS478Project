import { FormEvent, useState } from 'react';
import { api, Roll } from '../api/client';

const DIE_SIDES = [4, 6, 8, 10, 12, 20, 100];

export function validNotation(value: string) {
  const match = /^(\d*)d(\d+)([+-]\d+)?$/i.exec(value.trim());
  if (!match) return false;
  const count = Number(match[1] || 1);
  return count >= 1 && count <= 100 && DIE_SIDES.includes(Number(match[2])) && Math.abs(Number(match[3] ?? 0)) <= 10000;
}

export default function Dice() {
  const [notation, setNotation] = useState('2d6+3');
  const [result, setResult] = useState<Roll | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function roll(e: FormEvent) {
    e.preventDefault();
    setError('');
    setResult(null);
    if (!validNotation(notation)) {
      setError('Invalid dice notation. Use formats like d20, 2d6, or 2d6+3 with d4, d6, d8, d10, d12, d20 or d100.');
      return;
    }
    setBusy(true);
    try {
      setResult(await api.roll(notation.trim()));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card mx-auto shadow-sm" style={{ maxWidth: 650 }}>
      <div className="card-body">
        <h1 className="h3">Dice Roller</h1>
        <p className="text-muted">Enter dice notation such as 1d20, 2d6+3, or 4d8-1.</p>
        <form onSubmit={roll}>
          <label htmlFor="notation" className="form-label">
            Dice notation
          </label>
          <div className="input-group">
            <input id="notation" className="form-control" value={notation} onChange={(e) => setNotation(e.target.value)} maxLength={40} />
            <button disabled={busy} className="btn btn-primary">
              Roll Dice
            </button>
          </div>
        </form>
        {error && (
          <div role="alert" className="alert alert-danger mt-3">
            {error}
          </div>
        )}
        {result && (
          <div className="mt-4">
            <h2 className="h5">Individual dice</h2>
            <div className="d-flex gap-2 flex-wrap">
              {result.results.map((die, i) => (
                <span key={i} className="border rounded p-3 fs-4" aria-label={`Die ${i + 1}: ${die}`}>
                  {die}
                </span>
              ))}
            </div>
            {result.modifier !== 0 && <p className="mt-3">Modifier: {result.modifier > 0 ? `+${result.modifier}` : result.modifier}</p>}
            <p className="fs-3 mt-3">
              Total: <strong>{result.total}</strong>
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

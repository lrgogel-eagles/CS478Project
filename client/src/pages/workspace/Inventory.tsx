import { FormEvent, useState } from 'react';
import type { Character } from './types';

type Props = {
  character: Character;
  canEdit: boolean;
  act: (path: string, method?: string, body?: unknown) => Promise<boolean>;
};

export function Inventory({ character, canEdit, act }: Props) {
  const [name, setName] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [weight, setWeight] = useState(0);
  const path = `/characters/${character.id}/items`;
  const carried = character.items.reduce((sum, item) => sum + item.quantity * item.weight, 0);

  async function add(e: FormEvent) {
    e.preventDefault();
    if (await act(path, 'POST', { name, quantity, weight })) {
      setName('');
      setQuantity(1);
      setWeight(0);
    }
  }

  return (
    <div className="mt-2">
      <div className="small-muted">
        Inventory{character.items.length > 0 && ` · ${Math.round(carried * 10) / 10} lb carried`}
      </div>
      {character.items.length === 0 ? (
        <p className="mb-1">Nothing carried yet.</p>
      ) : (
        <ul className="list-unstyled mb-1">
          {character.items.map((item) => (
            <li key={item.id}>
              {item.name} ×{item.quantity}
              {item.weight > 0 && ` · ${item.weight} lb each`}
              {canEdit && (
                <button className="btn btn-sm btn-link text-danger py-0" onClick={() => act(`${path}/${item.id}`, 'DELETE')} aria-label={`Remove ${item.name}`}>
                  remove
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {canEdit && (
        <form className="d-flex gap-2 flex-wrap align-items-center" onSubmit={add}>
          <input className="form-control form-control-sm" style={{ maxWidth: 180 }} aria-label="Item name" placeholder="Add an item" value={name} onChange={(e) => setName(e.target.value)} required maxLength={80} />
          <input className="form-control form-control-sm" style={{ width: 80 }} type="number" min="0" max="999999" aria-label="Quantity" value={quantity} onChange={(e) => setQuantity(Number(e.target.value))} />
          <input className="form-control form-control-sm" style={{ width: 90 }} type="number" min="0" step="0.1" aria-label="Weight in pounds" value={weight} onChange={(e) => setWeight(Number(e.target.value))} />
          <button className="btn btn-sm btn-outline-light">Add item</button>
        </form>
      )}
    </div>
  );
}

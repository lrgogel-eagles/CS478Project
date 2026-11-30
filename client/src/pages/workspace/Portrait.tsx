import { useEffect, useState } from 'react';
import { fetchImage } from '../../api/client';
import { campaignPath } from '../../api/campaign';
import type { Character } from './types';

export function Portrait({ campaignId, character }: { campaignId: number; character: Character }) {
  const [url, setUrl] = useState('');

  useEffect(() => {
    setUrl('');
    if (!character.portraitUpdatedAt) return;
    let objectUrl = '';
    let active = true;
    fetchImage(campaignPath(campaignId, `/characters/${character.id}/portrait`))
      .then((blob) => {
        if (!active) return;
        objectUrl = URL.createObjectURL(blob);
        setUrl(objectUrl);
      })
      .catch(() => undefined);
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [campaignId, character.id, character.portraitUpdatedAt]);

  if (!url) return null;
  return <img src={url} alt={`${character.name} portrait`} style={{ width: 72, height: 72, objectFit: 'cover', borderRadius: 8, marginRight: 12 }} />;
}

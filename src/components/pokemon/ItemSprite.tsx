import React, { useEffect, useState } from 'react';
import { Backpack } from 'lucide-react';
import { getItemSpriteUrl } from '../../services/pokeapi/endpoints';

interface ItemSpriteProps {
  name: string;
  spriteUrl?: string | null;
  className: string;
  loading?: 'lazy' | 'eager';
}

export const ItemSprite: React.FC<ItemSpriteProps> = ({ name, spriteUrl, className, loading }) => {
  const src = spriteUrl ?? getItemSpriteUrl(name);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  return src && !failed ? (
    <img
      src={src}
      alt={name}
      className={className}
      loading={loading}
      onError={() => setFailed(true)}
    />
  ) : (
    <Backpack role="img" aria-label={`${name}: imagem indisponível`} className={className} />
  );
};

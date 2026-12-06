import React from 'react';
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
  return src ? (
    <img src={src} alt={name} className={className} loading={loading} />
  ) : (
    <Backpack role="img" aria-label={`${name}: imagem indisponível`} className={className} />
  );
};

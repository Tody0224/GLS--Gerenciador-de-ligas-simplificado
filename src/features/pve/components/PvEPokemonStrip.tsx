import React, { useState } from 'react';
import { PvEPokemonPreview } from '../../../domain/models/pve';
import { getPvESpriteUrl } from '../../../domain/pveRules';

interface PvEPokemonStripProps {
  pokemon: PvEPokemonPreview[];
  detailed?: boolean;
  columns?: 2 | 3;
  emptyLabel?: string;
}

export const PvEPokemonStrip: React.FC<PvEPokemonStripProps> = ({
  pokemon,
  detailed = false,
  columns,
  emptyLabel = 'Sem Pokémon configurados.',
}) => {
  const [failedSprites, setFailedSprites] = useState<Record<string, boolean>>({});

  if (!pokemon || pokemon.length === 0) {
    return <p className="text-xs text-[#8793A1]">{emptyLabel}</p>;
  }

  const gridClass = detailed
    ? 'grid grid-cols-1 sm:grid-cols-2 gap-2'
    : columns === 2 || pokemon.length <= 2
      ? 'grid grid-cols-2 gap-2'
      : 'grid grid-cols-2 sm:grid-cols-3 gap-2';

  return (
    <div className={gridClass}>
      {pokemon.map((mon, idx) => {
        const key = `${mon.speciesId}-${idx}`;
        const spriteUrl = failedSprites[key] ? null : getPvESpriteUrl(mon.dexNum);
        return (
          <div
            key={key}
            className="border border-[#28313C] bg-[#0B0E14] rounded px-2.5 py-2 flex items-center gap-2 min-w-0"
          >
            <div className="w-10 h-10 shrink-0 rounded bg-[#141A24] border border-[#222B36] flex items-center justify-center overflow-hidden">
              {spriteUrl ? (
                <img
                  src={spriteUrl}
                  alt={mon.species}
                  loading="lazy"
                  className="w-10 h-10 object-contain"
                  style={{ imageRendering: 'pixelated' }}
                  onError={() =>
                    setFailedSprites((prev) => ({
                      ...prev,
                      [key]: true,
                    }))
                  }
                />
              ) : (
                <span className="font-mono text-[11px] font-semibold text-[#8793A1]">
                  {mon.species.slice(0, 3).toUpperCase()}
                </span>
              )}
            </div>

            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold text-[#F0F2F5] truncate" title={mon.species}>
                {mon.species}
              </div>
              {detailed ? (
                <>
                  <div className="text-[11px] text-[#8793A1] truncate">
                    {mon.item || 'Sem item'}
                  </div>
                  {mon.moves.length > 0 && (
                    <div
                      className="text-[10px] font-mono text-[#6E7C8C] mt-1 space-y-0.5 leading-tight"
                      title={mon.moves.join(' / ')}
                    >
                      {mon.moves.map((mv) => (
                        <div key={mv} className="truncate">• {mv}</div>
                      ))}
                    </div>
                  )}
                </>
              ) : (
                <div className="text-[10px] font-mono text-[#8793A1] truncate">
                  {mon.types.join(' / ')}
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
};

import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { X } from 'lucide-react';
import { fetchPokemonDetail } from '../../services/pokeapi/endpoints';
import { TypeBadge } from './TypeBadge';
import { StatBar } from './StatBar';
import { STAT_SHORT_LABELS } from '../../domain/constants/natures';
import { useEscapeKey } from '../../hooks/useEscapeKey';

interface PokemonDetailModalProps {
  pokemonId: number | null;
  onClose: () => void;
}

export const PokemonDetailModal: React.FC<PokemonDetailModalProps> = ({
  pokemonId,
  onClose,
}) => {
  useEscapeKey(pokemonId !== null, onClose);
  const { data: selectedDetail, isLoading: isLoadingDetail } = useQuery({
    queryKey: ['pokemon-detail', pokemonId],
    queryFn: () => fetchPokemonDetail(pokemonId!),
    enabled: pokemonId !== null,
  });

  if (pokemonId === null) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl bg-slate-900 border border-slate-700 p-6 shadow-2xl space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between">
          <div>
            <span className="text-xs font-mono text-indigo-400">
              #{String(pokemonId).padStart(4, '0')}
            </span>
            <h3 className="text-xl font-bold capitalize text-white">
              {selectedDetail?.name.replace(/-/g, ' ') ?? 'Carregando...'}
            </h3>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {isLoadingDetail || !selectedDetail ? (
          <div className="h-56 flex items-center justify-center text-sm text-slate-400">
            Buscando estatísticas e habilidades...
          </div>
        ) : (
          <>
            <div className="flex flex-col sm:flex-row items-center gap-6">
              <img
                src={selectedDetail.artworkUrl}
                alt={selectedDetail.name}
                className="w-32 h-32 object-contain bg-slate-950/60 rounded-xl p-2 border border-slate-800"
              />
              <div className="space-y-3 flex-1 w-full">
                <div>
                  <p className="text-xs text-slate-400 mb-1">Tipos</p>
                  <div className="flex flex-wrap gap-2">
                    {selectedDetail.types.map((t) => (
                      <TypeBadge key={t} type={t} />
                    ))}
                  </div>
                </div>
                <div>
                  <p className="text-xs text-slate-400 mb-1">Habilidades</p>
                  <div className="flex flex-wrap gap-1.5">
                    {selectedDetail.abilities.map((ab) => (
                      <span
                        key={ab.name}
                        className={`text-xs px-2.5 py-1 rounded-md capitalize border ${
                          ab.isHidden
                            ? 'bg-amber-950/50 border-amber-700/60 text-amber-300'
                            : 'bg-slate-800 border-slate-700 text-slate-200'
                        }`}
                      >
                        {ab.name.replace(/-/g, ' ')} {ab.isHidden && '(Oculta)'}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <div className="space-y-2 pt-2 border-t border-slate-800">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Atributos Base (Total:{' '}
                {Object.values(selectedDetail.baseStats).reduce((a, b) => a + b, 0)})
              </p>
              <StatBar label={STAT_SHORT_LABELS.hp} value={selectedDetail.baseStats.hp} />
              <StatBar label={STAT_SHORT_LABELS.attack} value={selectedDetail.baseStats.attack} />
              <StatBar label={STAT_SHORT_LABELS.defense} value={selectedDetail.baseStats.defense} />
              <StatBar label={STAT_SHORT_LABELS.specialAttack} value={selectedDetail.baseStats.specialAttack} />
              <StatBar label={STAT_SHORT_LABELS.specialDefense} value={selectedDetail.baseStats.specialDefense} />
              <StatBar label={STAT_SHORT_LABELS.speed} value={selectedDetail.baseStats.speed} />
            </div>
          </>
        )}
      </div>
    </div>
  );
};

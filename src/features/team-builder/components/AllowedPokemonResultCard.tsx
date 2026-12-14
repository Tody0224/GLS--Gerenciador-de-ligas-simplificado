import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Plus, CheckCircle2, RefreshCw } from 'lucide-react';
import { PokemonDetail, PokemonIndexItem } from '../../../domain/models/pokemon';
import { fetchPokemonDetail } from '../../../services/pokeapi/endpoints';
import { getBaseSpeedTier } from '../../../domain/calculators/speedTier';
import { TypeBadge } from '../../../components/pokemon/TypeBadge';

interface AllowedPokemonResultCardProps {
  pokemon: PokemonIndexItem;
  isAlreadyInTeam: boolean;
  targetSlotLabel: string;
  onAddToTeam: (detail: PokemonDetail) => void;
  onOpenDetail?: (pokemonId: number) => void;
}

export const AllowedPokemonResultCard: React.FC<AllowedPokemonResultCardProps> = ({
  pokemon,
  isAlreadyInTeam,
  targetSlotLabel,
  onAddToTeam,
  onOpenDetail,
}) => {
  const { data: detail, isLoading } = useQuery({
    queryKey: ['pokemon-detail', pokemon.id],
    queryFn: () => fetchPokemonDetail(pokemon.id),
  });

  const bst = detail
    ? Object.values(detail.baseStats).reduce((acc, v) => acc + v, 0)
    : null;

  const speedTier = detail ? getBaseSpeedTier(detail.baseStats.speed) : null;

  return (
    <div className="w-full sm:w-[calc(50%-0.5rem)] lg:w-[calc(33.333%-0.75rem)] max-w-sm rounded-xl bg-slate-950/90 border border-slate-800 hover:border-indigo-500/70 p-4 flex flex-col items-center justify-between gap-3 text-center transition-all">
      <div className="w-full flex flex-col items-center gap-1.5">
        <div className="w-full flex items-center justify-between gap-1">
          <span className="text-[11px] font-mono text-slate-500">
            #{String(pokemon.id).padStart(4, '0')}
          </span>
          <div className="flex items-center gap-1">
            {speedTier && (
              <span
                title={speedTier.label}
                className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${speedTier.badgeClasses}`}
              >
                {speedTier.shortLabel}
              </span>
            )}
            <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-950/80 text-emerald-300 border border-emerald-700/60">
              <CheckCircle2 className="w-3 h-3" />
              Permitido
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onOpenDetail?.(pokemon.id)}
          title={`Ver detalhes de ${pokemon.name.replace(/-/g, ' ')}`}
          className="group/sprite relative cursor-pointer focus:outline-none focus:ring-2 focus:ring-indigo-500 rounded-lg transition-transform hover:scale-110"
          aria-label={`Ver detalhes de ${pokemon.name.replace(/-/g, ' ')}`}
        >
          <img
            src={detail?.spriteUrl ?? pokemon.spriteUrl}
            alt={pokemon.name}
            loading="lazy"
            className="w-16 h-16 object-contain bg-slate-900 rounded-lg p-1 border border-slate-800 group-hover/sprite:border-indigo-500/80 transition-all shadow-sm"
          />
        </button>

        <button
          type="button"
          onClick={() => onOpenDetail?.(pokemon.id)}
          title={`Ver detalhes de ${pokemon.name.replace(/-/g, ' ')}`}
          className="text-sm font-bold text-white hover:text-indigo-400 capitalize truncate max-w-full cursor-pointer transition-colors focus:outline-none focus:underline"
        >
          {pokemon.name.replace(/-/g, ' ')}
        </button>

        <div className="flex flex-wrap items-center justify-center gap-1 pt-0.5">
          {isLoading ? (
            <span className="text-[11px] text-slate-500">Carregando tipos...</span>
          ) : (
            detail?.types.map((t) => <TypeBadge key={t} type={t} size="sm" />)
          )}
        </div>
      </div>

      <div className="w-full space-y-1">
        <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
          Habilidades
        </p>
        {isLoading || !detail ? (
          <div className="h-5 bg-slate-900 rounded animate-pulse" />
        ) : (
          <div className="flex flex-wrap items-center justify-center gap-1">
            {detail.abilities.map((ab) => (
              <span
                key={`${ab.name}-${ab.slot}`}
                className={`text-[11px] px-2 py-0.5 rounded capitalize border ${
                  ab.isHidden
                    ? 'bg-amber-950/40 border-amber-700/50 text-amber-300'
                    : 'bg-slate-900 border-slate-800 text-slate-300'
                }`}
              >
                {ab.name.replace(/-/g, ' ')} {ab.isHidden && '(Oculta)'}
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="w-full space-y-1.5 pt-2 border-t border-slate-800/80">
        <div className="flex items-center justify-between text-[10px] text-slate-400">
          <span className="font-semibold uppercase tracking-wider">Atributos Base</span>
          {bst !== null && <span className="font-mono text-indigo-300">Total {bst}</span>}
        </div>
        {isLoading || !detail ? (
          <div className="h-8 bg-slate-900 rounded animate-pulse" />
        ) : (
          <div className="grid grid-cols-6 gap-1 text-center bg-slate-900/90 rounded-lg p-1.5 border border-slate-800/80">
            <div>
              <p className="text-[9px] text-slate-500">PS</p>
              <p className="text-xs font-mono font-bold text-slate-200">{detail.baseStats.hp}</p>
            </div>
            <div>
              <p className="text-[9px] text-slate-500">ATQ</p>
              <p className="text-xs font-mono font-bold text-slate-200">{detail.baseStats.attack}</p>
            </div>
            <div>
              <p className="text-[9px] text-slate-500">DEF</p>
              <p className="text-xs font-mono font-bold text-slate-200">{detail.baseStats.defense}</p>
            </div>
            <div>
              <p className="text-[9px] text-slate-500">ATQ.ESP</p>
              <p className="text-xs font-mono font-bold text-slate-200">
                {detail.baseStats.specialAttack}
              </p>
            </div>
            <div>
              <p className="text-[9px] text-slate-500">DEF.ESP</p>
              <p className="text-xs font-mono font-bold text-slate-200">
                {detail.baseStats.specialDefense}
              </p>
            </div>
            <div className="rounded bg-indigo-950/60 border border-indigo-800/50">
              <p className="text-[9px] text-indigo-300 font-semibold">VEL</p>
              <p className="text-xs font-mono font-extrabold text-indigo-200">
                {detail.baseStats.speed}
              </p>
            </div>
          </div>
        )}
      </div>

      <button
        type="button"
        disabled={!detail}
        onClick={() => detail && onAddToTeam(detail)}
        className="w-full py-2 px-3 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-xs font-semibold text-white flex items-center justify-center gap-1.5 transition-colors"
      >
        {isAlreadyInTeam ? (
          <>
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Adicionar novamente ({targetSlotLabel})</span>
          </>
        ) : (
          <>
            <Plus className="w-3.5 h-3.5" />
            <span>Adicionar ({targetSlotLabel})</span>
          </>
        )}
      </button>
    </div>
  );
};

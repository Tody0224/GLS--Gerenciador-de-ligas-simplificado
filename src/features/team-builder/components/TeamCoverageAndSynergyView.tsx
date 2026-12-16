import React, { useMemo, useState } from 'react';
import { useQueries } from '@tanstack/react-query';
import {
  Sparkles,
  AlertTriangle,
  ShieldAlert,
  Swords,
  ShieldCheck,
  LoaderCircle,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import { CompetitiveTeam, TeamMember } from '../../../domain/models/team';
import { Regulation } from '../../../domain/models/regulation';
import { MoveDetail, PokemonDetail } from '../../../domain/models/pokemon';
import { getPokemonTypeLabel } from '../../../domain/constants/types';
import {
  analyzeTeamCoverageAndSynergy,
  DefensiveTypeRow,
} from '../../../domain/calculators/teamSynergyAnalyzer';
import { formatPokeApiSlugToShowdown } from '../../../domain/serializers/pokepasteSerializer';
import {
  fetchMoveDetail,
  fetchPokemonDetail,
  getOfficialSpriteUrl,
} from '../../../services/pokeapi/endpoints';
import { TypeBadge } from '../../../components/pokemon/TypeBadge';

interface TeamCoverageAndSynergyViewProps {
  activeTeam: CompetitiveTeam;
  activeRegulation: Regulation | null;
}

function formatMultiplierBadge(multiplier: number): {
  label: string;
  className: string;
} {
  if (multiplier === 0) {
    return {
      label: '0x',
      className:
        'bg-sky-950/80 text-sky-300 border border-sky-700/60 font-bold',
    };
  }
  if (multiplier === 0.25) {
    return {
      label: '¼x',
      className:
        'bg-emerald-950/90 text-emerald-300 border border-emerald-700/60 font-bold',
    };
  }
  if (multiplier === 0.5) {
    return {
      label: '½x',
      className:
        'bg-emerald-950/50 text-emerald-400 border border-emerald-800/50 font-semibold',
    };
  }
  if (multiplier === 2) {
    return {
      label: '2x',
      className:
        'bg-amber-950/75 text-amber-300 border border-amber-700/60 font-bold',
    };
  }
  if (multiplier === 4) {
    return {
      label: '4x',
      className:
        'bg-rose-950/90 text-rose-300 border border-rose-700/70 font-extrabold',
    };
  }
  return {
    label: '1x',
    className: 'bg-[#080A0E] text-[#8793A1] border border-[#28313C]',
  };
}

export const TeamCoverageAndSynergyView: React.FC<
  TeamCoverageAndSynergyViewProps
> = ({ activeTeam, activeRegulation }) => {
  const [onlyCriticalDefense, setOnlyCriticalDefense] = useState(false);

  const activeMembers = useMemo(
    () =>
      activeTeam.members.filter(
        (member): member is TeamMember => member !== null
      ),
    [activeTeam.members]
  );

  const uniquePokemonIds = useMemo(
    () => Array.from(new Set(activeMembers.map((m) => m.pokemonId))),
    [activeMembers]
  );

  const uniqueMoveSlugs = useMemo(() => {
    const slugs = new Set<string>();
    for (const m of activeMembers) {
      for (const mv of m.moves) {
        if (mv && mv.trim()) {
          slugs.add(mv.trim().toLowerCase());
        }
      }
    }
    return Array.from(slugs);
  }, [activeMembers]);

  const pokemonQueries = useQueries({
    queries: uniquePokemonIds.map((id) => ({
      queryKey: ['pokemon-detail', id],
      queryFn: () => fetchPokemonDetail(id),
      staleTime: 1000 * 60 * 30,
    })),
  });

  const moveQueries = useQueries({
    queries: uniqueMoveSlugs.map((slug) => ({
      queryKey: ['move-detail', slug],
      queryFn: () => fetchMoveDetail(slug),
      staleTime: 1000 * 60 * 30,
    })),
  });

  const isLoadingData =
    pokemonQueries.some((q) => q.isLoading) ||
    moveQueries.some((q) => q.isLoading);

  const pokemonDetailsById = useMemo(() => {
    const map: Record<number, PokemonDetail | undefined> = {};
    uniquePokemonIds.forEach((id, idx) => {
      map[id] = pokemonQueries[idx]?.data;
    });
    return map;
  }, [uniquePokemonIds, pokemonQueries]);

  const moveDetailsByName = useMemo(() => {
    const map: Record<string, MoveDetail | undefined> = {};
    uniqueMoveSlugs.forEach((slug, idx) => {
      map[slug] = moveQueries[idx]?.data;
    });
    return map;
  }, [uniqueMoveSlugs, moveQueries]);

  const report = useMemo(
    () =>
      analyzeTeamCoverageAndSynergy({
        members: activeTeam.members,
        pokemonDetailsById,
        moveDetailsByName,
        regulation: activeRegulation,
      }),
    [
      activeTeam.members,
      pokemonDetailsById,
      moveDetailsByName,
      activeRegulation,
    ]
  );

  if (activeMembers.length === 0) {
    return (
      <div className="rounded-sm bg-[#11151B] border border-[#28313C] p-10 text-center space-y-2">
        <ShieldAlert className="w-10 h-10 text-[#38C8E8] mx-auto" />
        <h3 className="text-base font-bold text-[#F0F2F5]">
          Adicione Pokémon à equipe para analisar cobertura e sinergias
        </h3>
        <p className="text-xs text-[#8793A1] max-w-md mx-auto">
          Assim que você adicionar membros e configurar golpes ou habilidades na aba{' '}
          <strong className="text-[#F0F2F5]">Montar Equipe</strong>, o painel calculará automaticamente fraquezas coletivas,
          cobertura ofensiva e núcleos competitivos.
        </p>
      </div>
    );
  }

  const displayedDefensiveRows: DefensiveTypeRow[] = onlyCriticalDefense
    ? report.defensiveMatrix.filter((r) => r.isCriticalWeakness)
    : report.defensiveMatrix;

  const coveredCount = 18 - report.uncoveredOffensiveTypes.length;

  return (
    <div className="space-y-6">
      {isLoadingData && (
        <div className="flex items-center gap-2 px-4 py-2.5 rounded-sm bg-[#38C8E8]/10 border border-[#38C8E8]/40 text-xs font-mono text-[#38C8E8]">
          <LoaderCircle className="w-4 h-4 animate-spin text-[#38C8E8] shrink-0" />
          <span>
            Sincronizando tipagens e propriedades dos golpes equipados na PokéAPI...
          </span>
        </div>
      )}

      {/* KPIs Resumo */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-sm bg-[#11151B] border border-[#28313C] p-4">
          <p className="text-[11px] font-mono font-semibold uppercase tracking-[0.12em] text-[#8793A1]">
            Sinergias Ativas
          </p>
          <p className="text-2xl font-extrabold font-mono tabular-nums text-emerald-400 mt-1">
            {report.synergies.length}
          </p>
          <p className="text-[11px] text-[#8793A1]/80 mt-0.5">
            Núcleos de clima, terreno, velocidade e suporte
          </p>
        </div>

        <div className="rounded-sm bg-[#11151B] border border-[#28313C] p-4">
          <p className="text-[11px] font-mono font-semibold uppercase tracking-[0.12em] text-[#8793A1]">
            Alertas & Redundâncias
          </p>
          <p
            className={`text-2xl font-extrabold font-mono tabular-nums mt-1 ${
              report.warnings.length > 0 ? 'text-amber-400' : 'text-emerald-400'
            }`}
          >
            {report.warnings.length}
          </p>
          <p className="text-[11px] text-[#8793A1]/80 mt-0.5">
            Riscos defensivos, itens ou tipagem repetida
          </p>
        </div>

        <div className="rounded-sm bg-[#11151B] border border-[#28313C] p-4">
          <p className="text-[11px] font-mono font-semibold uppercase tracking-[0.12em] text-[#8793A1]">
            Fraquezas Críticas
          </p>
          <p
            className={`text-2xl font-extrabold font-mono tabular-nums mt-1 ${
              report.criticalWeaknesses.length > 0
                ? 'text-rose-400'
                : 'text-emerald-400'
            }`}
          >
            {report.criticalWeaknesses.length}
          </p>
          <p className="text-[11px] text-[#8793A1]/80 mt-0.5">
            Tipos com múltiplos aliados vulneráveis
          </p>
        </div>

        <div className="rounded-sm bg-[#11151B] border border-[#28313C] p-4">
          <p className="text-[11px] font-mono font-semibold uppercase tracking-[0.12em] text-[#8793A1]">
            Cobertura Super-Efetiva
          </p>
          <p className="text-2xl font-extrabold font-mono tabular-nums text-[#38C8E8] mt-1">
            {coveredCount}/18
          </p>
          <p className="text-[11px] text-[#8793A1]/80 mt-0.5">
            Tipos atingidos por 2x com golpes equipados
          </p>
        </div>
      </div>

      {/* Detector de Sinergias & Redundâncias */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Sinergias */}
        <div className="rounded-sm bg-[#11151B] border border-[#28313C] p-5 space-y-3.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-emerald-400" />
              <h3 className="text-sm font-mono font-bold uppercase tracking-[0.12em] text-[#F0F2F5]">
                Sinergias Detectadas ({report.synergies.length})
              </h3>
            </div>
          </div>

          {report.synergies.length === 0 ? (
            <div className="rounded-sm bg-[#080A0E] border border-dashed border-[#28313C] p-5 text-center space-y-1">
              <p className="text-xs font-medium text-[#F0F2F5]">
                Nenhuma sinergia automática detectada ainda
              </p>
              <p className="text-[11px] text-[#8793A1]">
                Experimente combinar controle de velocidade (Tailwind/Trick Room), clima, terreno,
                Fake Out + Intimidate ou núcleos Fogo/Água/Planta.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {report.synergies.map((item) => (
                <div
                  key={item.id}
                  className="rounded-sm bg-emerald-950/20 border border-emerald-800/50 p-3.5 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <h4 className="text-xs sm:text-sm font-bold text-emerald-200">
                      {item.title}
                    </h4>
                    <span className="px-2 py-0.5 rounded-sm bg-emerald-950 border border-emerald-700/60 text-emerald-300 text-[10px] font-mono font-semibold uppercase tracking-wider shrink-0">
                      Sinergia
                    </span>
                  </div>
                  <p className="text-xs text-[#F0F2F5]/80 leading-relaxed">
                    {item.description}
                  </p>
                  {item.involvedMembers.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      {item.involvedMembers.map((m) => (
                        <span
                          key={`${item.id}-${m.slotIndex}`}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-sm bg-[#080A0E] border border-[#28313C] text-[11px] text-[#F0F2F5]"
                        >
                          <img
                            src={getOfficialSpriteUrl(m.pokemonId)}
                            alt={m.displayName}
                            className="w-5 h-5 object-contain"
                          />
                          <span>{m.displayName}</span>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Alertas & Redundâncias */}
        <div className="rounded-sm bg-[#11151B] border border-[#28313C] p-5 space-y-3.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-amber-400" />
              <h3 className="text-sm font-mono font-bold uppercase tracking-[0.12em] text-[#F0F2F5]">
                Redundâncias & Riscos ({report.warnings.length})
              </h3>
            </div>
          </div>

          {report.warnings.length === 0 ? (
            <div className="rounded-sm bg-emerald-950/20 border border-emerald-800/50 p-5 text-center space-y-1">
              <CheckCircle2 className="w-6 h-6 text-emerald-400 mx-auto" />
              <p className="text-xs font-semibold text-emerald-200">
                Nenhuma redundância crítica ou fraqueza descoberta!
              </p>
              <p className="text-[11px] text-[#8793A1]">
                A composição apresenta bom equilíbrio defensivo e estrutural.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {report.warnings.map((item) => {
                const isCritical = item.kind === 'critical';
                return (
                  <div
                    key={item.id}
                    className={`rounded-sm p-3.5 space-y-2 border ${
                      isCritical
                        ? 'bg-rose-950/25 border-rose-800/60'
                        : 'bg-amber-950/25 border-amber-800/50'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <h4
                        className={`text-xs sm:text-sm font-bold ${
                          isCritical ? 'text-rose-200' : 'text-amber-200'
                        }`}
                      >
                        {item.title}
                      </h4>
                      <span
                        className={`px-2 py-0.5 rounded-sm text-[10px] font-mono font-semibold uppercase tracking-wider shrink-0 border ${
                          isCritical
                            ? 'bg-rose-950 border-rose-700/60 text-rose-200'
                            : 'bg-amber-950 border-amber-700/60 text-amber-200'
                        }`}
                      >
                        {isCritical ? 'Crítico' : 'Alerta'}
                      </span>
                    </div>
                    <p className="text-xs text-[#F0F2F5]/80 leading-relaxed">
                      {item.description}
                    </p>
                    {item.involvedMembers.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        {item.involvedMembers.map((m) => (
                          <span
                            key={`${item.id}-${m.slotIndex}`}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-sm bg-[#080A0E] border border-[#28313C] text-[11px] text-[#F0F2F5]"
                          >
                            <img
                              src={getOfficialSpriteUrl(m.pokemonId)}
                              alt={m.displayName}
                              className="w-5 h-5 object-contain"
                            />
                            <span>{m.displayName}</span>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Matriz Defensiva da Equipe */}
      <div className="rounded-sm bg-[#11151B] border border-[#28313C] p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-[#38C8E8]" />
              <h3 className="text-sm font-mono font-bold uppercase tracking-[0.12em] text-[#F0F2F5]">
                Matriz Defensiva da Equipe (18 Tipos)
              </h3>
            </div>
            <p className="text-xs text-[#8793A1] mt-0.5">
              Considera dupla tipagem e habilidades de imunidade/redução (Levitate, Flash Fire, Water Absorb, Thick Fat, etc.).
            </p>
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-[#F0F2F5] cursor-pointer select-none bg-[#080A0E] border border-[#28313C] px-3 py-2 rounded-sm">
            <input
              type="checkbox"
              checked={onlyCriticalDefense}
              onChange={(e) => setOnlyCriticalDefense(e.target.checked)}
              className="rounded-sm border-[#28313C] bg-[#11151B] accent-[#38C8E8]"
            />
            <span>Mostrar apenas fraquezas críticas ({report.criticalWeaknesses.length})</span>
          </label>
        </div>

        {displayedDefensiveRows.length === 0 ? (
          <div className="py-6 text-center text-xs text-emerald-300 bg-emerald-950/20 border border-emerald-800/40 rounded-sm">
            Nenhuma fraqueza crítica encontrada na matriz defensiva!
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#28313C] text-[11px] font-mono uppercase tracking-wider text-[#8793A1]">
                  <th className="py-2.5 pr-3 font-semibold">Tipo Atacante</th>
                  {report.entries.map((entry) => (
                    <th
                      key={entry.slotIndex}
                      className="py-2 px-2 text-center font-semibold min-w-[76px]"
                    >
                      <div className="flex flex-col items-center gap-0.5">
                        <img
                          src={getOfficialSpriteUrl(entry.member.pokemonId)}
                          alt={entry.displayName}
                          className="w-8 h-8 object-contain"
                        />
                        <span className="text-[10px] text-[#F0F2F5] truncate max-w-[76px]">
                          {entry.displayName}
                        </span>
                      </div>
                    </th>
                  ))}
                  <th className="py-2.5 px-2 text-center font-semibold text-rose-300">
                    Fracos
                  </th>
                  <th className="py-2.5 px-2 text-center font-semibold text-emerald-300">
                    Resistem
                  </th>
                  <th className="py-2.5 pl-2 text-center font-semibold">Saldo</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#28313C]/70">
                {displayedDefensiveRows.map((row) => (
                  <tr
                    key={row.attackingType}
                    className={
                      row.isCriticalWeakness
                        ? 'bg-rose-950/15 hover:bg-rose-950/25'
                        : 'hover:bg-[#1A2029]'
                    }
                  >
                    <td className="py-2 pr-3">
                      <div className="flex items-center gap-2">
                        <TypeBadge type={row.attackingType} size="sm" />
                        {row.isCriticalWeakness && (
                          <span
                            title="Fraqueza coletiva descoberta"
                            className="text-[10px] font-mono font-bold text-rose-400"
                          >
                            !
                          </span>
                        )}
                      </div>
                    </td>

                    {row.memberMultipliers.map((cell) => {
                      const badge = formatMultiplierBadge(cell.multiplier);
                      return (
                        <td key={cell.slotIndex} className="py-2 px-2 text-center">
                          <span
                            className={`inline-flex items-center justify-center w-10 py-0.5 rounded-sm text-[11px] font-mono tabular-nums ${badge.className}`}
                          >
                            {badge.label}
                          </span>
                        </td>
                      );
                    })}

                    <td className="py-2 px-2 text-center font-mono tabular-nums font-bold">
                      {row.totalWeakCount > 0 ? (
                        <span className="text-rose-400">{row.totalWeakCount}</span>
                      ) : (
                        <span className="text-[#8793A1]/50">0</span>
                      )}
                    </td>

                    <td className="py-2 px-2 text-center font-mono tabular-nums font-bold">
                      {row.totalResistOrImmuneCount > 0 ? (
                        <span className="text-emerald-400">
                          {row.totalResistOrImmuneCount}
                        </span>
                      ) : (
                        <span className="text-[#8793A1]/50">0</span>
                      )}
                    </td>

                    <td className="py-2 pl-2 text-center font-mono tabular-nums font-bold">
                      <span
                        className={
                          row.netBalance > 0
                            ? 'text-emerald-400'
                            : row.netBalance < 0
                            ? 'text-rose-400'
                            : 'text-[#8793A1]'
                        }
                      >
                        {row.netBalance > 0 ? `+${row.netBalance}` : row.netBalance}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Cobertura Ofensiva */}
      <div className="rounded-sm bg-[#11151B] border border-[#28313C] p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <Swords className="w-5 h-5 text-[#38C8E8]" />
              <h3 className="text-sm font-mono font-bold uppercase tracking-[0.12em] text-[#F0F2F5]">
                Cobertura Ofensiva dos Golpes Equipados
              </h3>
            </div>
            <p className="text-xs text-[#8793A1] mt-0.5">
              Analisa todos os golpes de dano físico/especial equipados nos membros da equipe contra cada tipo defensivo.
            </p>
          </div>

          {report.uncoveredOffensiveTypes.length > 0 && (
            <div className="text-xs text-amber-300 font-medium">
              Sem resposta 2x contra:{' '}
              <strong>
                {report.uncoveredOffensiveTypes
                  .map((t) => getPokemonTypeLabel(t))
                  .join(', ')}
              </strong>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {report.offensiveCoverage.map((row) => {
            return (
              <div
                key={row.defendingType}
                className={`rounded-sm border p-3 flex flex-col justify-between gap-2 ${
                  row.isCompletelyWalled
                    ? 'bg-rose-950/25 border-rose-800/60'
                    : row.hasSuperEffective
                    ? 'bg-[#080A0E] border-[#28313C]'
                    : 'bg-amber-950/15 border-amber-800/40'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <TypeBadge type={row.defendingType} size="sm" />
                  {row.hasSuperEffective ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-mono font-semibold text-emerald-400">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{row.superEffectiveSources.length}x Super-Efetivo</span>
                    </span>
                  ) : row.isCompletelyWalled ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-mono font-semibold text-rose-400">
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Totalmente Resistido</span>
                    </span>
                  ) : (
                    <span className="text-[11px] font-mono font-medium text-amber-300">
                      Apenas Dano Neutro ({row.neutralSourcesCount})
                    </span>
                  )}
                </div>

                {row.superEffectiveSources.length > 0 ? (
                  <div className="flex flex-wrap gap-1 pt-0.5">
                    {row.superEffectiveSources.slice(0, 4).map((src, idx) => (
                      <span
                        key={`${row.defendingType}-${src.slotIndex}-${src.moveName}-${idx}`}
                        className="px-2 py-0.5 rounded-sm bg-[#11151B] border border-[#28313C] text-[10px] text-[#F0F2F5]/80"
                      >
                        <strong className="text-[#F0F2F5]">{src.displayName}</strong>:{' '}
                        {formatPokeApiSlugToShowdown(src.moveName)}
                        {src.isStab ? ' (STAB)' : ''}
                      </span>
                    ))}
                    {row.superEffectiveSources.length > 4 && (
                      <span className="px-1.5 py-0.5 text-[10px] font-mono text-[#8793A1]">
                        +{row.superEffectiveSources.length - 4}
                      </span>
                    )}
                  </div>
                ) : (
                  <p className="text-[11px] text-[#8793A1]">
                    Nenhum golpe equipado causa 2x neste tipo.
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

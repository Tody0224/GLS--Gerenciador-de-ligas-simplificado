import React from 'react';
import { Check, Crown, Dices, Flag, Gavel, Swords, UserPlus } from 'lucide-react';
import { Tournament } from '../../../domain/models/tournament';

interface TournamentPhaseTimelineProps {
  tournament: Tournament;
}

export const TournamentPhaseTimeline: React.FC<TournamentPhaseTimelineProps> = ({
  tournament,
}) => {
  const acquisitionStarted =
    tournament.format === 'snake_draft'
      ? tournament.draft?.status !== 'not_started'
      : tournament.format === 'pokemon_auction'
      ? tournament.pokemonAuction?.status !== 'not_started'
      : false;
  const swissActive = tournament.status === 'suico_em_andamento';
  const topCutActive = tournament.status === 'top_cut';
  const finished = tournament.status === 'finalizado';

  const phases = [
    {
      id: 'registration',
      label: 'Inscrições',
      icon: UserPlus,
      complete: tournament.status !== 'inscricoes_abertas' || acquisitionStarted,
      active: tournament.status === 'inscricoes_abertas' && !acquisitionStarted,
    },
    ...(tournament.format === 'snake_draft'
      ? [{
          id: 'draft',
          label: 'Draft Snake',
          icon: Dices,
          complete: tournament.draft?.status === 'completed',
          active: tournament.draft?.status === 'in_progress',
        }]
      : tournament.format === 'pokemon_auction'
      ? [{
          id: 'auction',
          label: 'Leilão',
          icon: Gavel,
          complete: tournament.pokemonAuction?.status === 'completed',
          active: tournament.pokemonAuction?.status === 'in_progress',
        }]
      : []),
    {
      id: 'swiss',
      label: 'Fase Suíça',
      icon: Swords,
      complete: topCutActive || finished,
      active: swissActive,
    },
    {
      id: 'top-cut',
      label: 'Top Cut',
      icon: Flag,
      complete: finished,
      active: topCutActive,
    },
    {
      id: 'champion',
      label: 'Campeão',
      icon: Crown,
      complete: finished,
      active: false,
    },
  ];

  return (
    <section
      aria-label="Progresso das fases do campeonato"
      className="overflow-x-auto rounded-sm border border-[#28313C] bg-[#080A0E] px-3 py-3.5 sm:px-5"
    >
      <ol className="flex min-w-max items-center">
        {phases.map((phase, index) => {
          const Icon = phase.icon;
          return (
            <li key={phase.id} className="flex items-center">
              {index > 0 && (
                <div
                  className={`mx-1.5 h-px w-7 sm:w-14 ${
                    phases[index - 1].complete ? 'bg-emerald-500/80' : 'bg-[#28313C]'
                  }`}
                  aria-hidden="true"
                />
              )}
              <div
                className={`flex items-center gap-2 rounded-sm border px-3 py-2 ${
                  phase.complete
                    ? 'border-emerald-700/60 bg-emerald-950/30 text-emerald-200'
                    : phase.active
                    ? 'border-[#38C8E8] bg-[#38C8E8]/10 text-[#F0F2F5]'
                    : 'border-[#28313C] bg-[#11151B] text-[#8793A1]'
                }`}
              >
                <span
                  className={`flex h-6 w-6 items-center justify-center rounded-sm border ${
                    phase.complete
                      ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                      : phase.active
                      ? 'border-[#38C8E8]/50 bg-[#38C8E8]/15 text-[#38C8E8]'
                      : 'border-[#28313C] bg-[#080A0E] text-[#8793A1]'
                  }`}
                >
                  {phase.complete ? <Check className="h-3.5 w-3.5" /> : <Icon className="h-3.5 w-3.5" />}
                </span>
                <span className="whitespace-nowrap font-mono text-xs font-bold">{phase.label}</span>
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
};

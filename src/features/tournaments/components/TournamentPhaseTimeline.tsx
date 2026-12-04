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
      className="overflow-x-auto rounded-2xl border border-slate-800 bg-slate-950/75 px-3 py-4 sm:px-5"
    >
      <ol className="flex min-w-max items-center">
        {phases.map((phase, index) => {
          const Icon = phase.icon;
          return (
            <li key={phase.id} className="flex items-center">
              {index > 0 && (
                <div
                  className={`mx-1.5 h-0.5 w-7 sm:w-14 ${
                    phases[index - 1].complete ? 'bg-emerald-500/80' : 'bg-slate-700'
                  }`}
                  aria-hidden="true"
                />
              )}
              <div
                className={`flex items-center gap-2 rounded-xl border px-3 py-2 ${
                  phase.complete
                    ? 'border-emerald-700/60 bg-emerald-950/35 text-emerald-200'
                    : phase.active
                    ? 'border-indigo-500 bg-indigo-950/70 text-indigo-100 shadow-lg shadow-indigo-950/40'
                    : 'border-slate-800 bg-slate-900 text-slate-500'
                }`}
              >
                <span
                  className={`flex h-7 w-7 items-center justify-center rounded-full ${
                    phase.complete
                      ? 'bg-emerald-500/20'
                      : phase.active
                      ? 'bg-indigo-500/20'
                      : 'bg-slate-800'
                  }`}
                >
                  {phase.complete ? <Check className="h-3.5 w-3.5" /> : <Icon className="h-3.5 w-3.5" />}
                </span>
                <span className="whitespace-nowrap text-xs font-bold">{phase.label}</span>
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
};

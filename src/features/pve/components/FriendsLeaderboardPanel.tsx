import React from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Flame, Trophy, Users } from 'lucide-react';
import { PvELeaderboardRow } from '../../../domain/models/pve';
import { formatDailyDatePtBr } from '../../../domain/pveRules';

interface FriendsLeaderboardPanelProps {
  dateKey: string;
  formatLabel?: string;
  rows: PvELeaderboardRow[];
}

export const FriendsLeaderboardPanel: React.FC<FriendsLeaderboardPanelProps> = ({
  dateKey,
  formatLabel,
  rows,
}) => {
  const hasFriends = rows.some((row) => !row.isSelf);

  return (
    <section
      className="gls-panel p-4 sm:p-5 flex flex-col gap-4"
      aria-labelledby="pve-friends-leaderboard-title"
    >
      <div className="flex items-start justify-between gap-3 border-b border-[#28313C] pb-3">
        <div>
          <div className="flex items-center gap-2">
            <Trophy className="w-4 h-4 text-[#38C8E8]" />
            <h2
              id="pve-friends-leaderboard-title"
              className="text-base font-bold text-[#F0F2F5]"
              style={{ fontFamily: 'Space Grotesk, sans-serif' }}
            >
              Streak entre Amigos
            </h2>
          </div>
          <p className="text-xs text-[#8793A1] mt-0.5">
            <span className="font-mono">{formatDailyDatePtBr(dateKey)}</span>
            {formatLabel ? ` · ${formatLabel}` : ''} · Apenas amigos aceitos
          </p>
        </div>
        <span className="font-mono text-xs tabular-nums text-[#8793A1] shrink-0">
          {rows.length} {rows.length === 1 ? 'treinador' : 'treinadores'}
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-[#28313C] text-[11px] uppercase tracking-[0.06em] text-[#8793A1]">
              <th className="py-2 pr-2 font-medium w-8">#</th>
              <th className="py-2 px-2 font-medium">Treinador</th>
              <th className="py-2 px-2 font-medium text-right">Streak</th>
              <th className="py-2 pl-2 font-medium text-right">Recorde</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#1E2631] text-sm">
            {rows.map((row) => (
              <tr
                key={row.userId}
                className={row.isSelf ? 'bg-[#38C8E8]/8' : 'hover:bg-[#161C24] transition-colors'}
              >
                <td className="py-2.5 pr-2 font-mono text-xs tabular-nums text-[#8793A1]">
                  {row.rank}º
                </td>
                <td className="py-2.5 px-2 min-w-0">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="font-semibold text-[#F0F2F5] truncate">{row.username}</span>
                    {row.isSelf && (
                      <span className="text-[10px] font-mono uppercase text-[#38C8E8] shrink-0">
                        (você)
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-[#8793A1] flex items-center gap-1">
                    {row.status === 'completed' ? (
                      <>
                        <CheckCircle2 className="w-3 h-3 text-emerald-400 shrink-0" />
                        <span className="text-emerald-300">
                          Concluído hoje
                          {row.bestTurns ? ` · ${row.bestTurns} turnos` : ''}
                        </span>
                      </>
                    ) : row.status === 'attempted' ? (
                      <span>
                        {row.attemptsUsed} tentativa{row.attemptsUsed === 1 ? '' : 's'} · sem vitória
                      </span>
                    ) : (
                      <span>Pendente hoje</span>
                    )}
                  </div>
                </td>
                <td className="py-2.5 px-2 text-right font-mono text-xs font-semibold tabular-nums whitespace-nowrap">
                  <span
                    className={
                      row.currentStreak > 0
                        ? 'inline-flex items-center justify-end gap-1 whitespace-nowrap text-emerald-400'
                        : 'inline-flex items-center justify-end gap-1 whitespace-nowrap text-[#6E7C8C]'
                    }
                  >
                    <Flame className="w-3.5 h-3.5 shrink-0" />
                    <span>{row.currentStreak}d</span>
                  </span>
                </td>
                <td className="py-2.5 pl-2 text-right font-mono text-xs tabular-nums whitespace-nowrap text-[#C3CCD6]">
                  {row.bestStreak}d
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {!hasFriends && (
        <div className="border border-dashed border-[#28313C] rounded bg-[#0B0E14] p-3.5 flex items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <Users className="w-4 h-4 text-[#8793A1] shrink-0 mt-0.5" />
            <p className="text-xs text-[#8793A1] leading-relaxed">
              Adicione amigos para comparar streaks diários no mesmo desafio de hoje.
            </p>
          </div>
          <Link
            to="/amigos"
            className="text-xs font-semibold text-[#38C8E8] hover:text-[#6AD9F2] shrink-0 whitespace-nowrap"
          >
            Ir para Amigos
          </Link>
        </div>
      )}
    </section>
  );
};

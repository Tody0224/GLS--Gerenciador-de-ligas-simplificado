import React, { useMemo } from 'react';
import { useAuthStore } from '../../store/useAuthStore';
import { useTeamsStore } from '../../store/useTeamsStore';
import { useRegulationsStore } from '../../store/useRegulationsStore';
import { SpeedComparisonView } from '../team-builder/components/SpeedComparisonView';

export const SpeedTiersPage: React.FC = () => {
  const session = useAuthStore((s) => s.session);
  const { teams, activeTeamId, setActiveTeamId } = useTeamsStore();
  const { regulations, activeRegulationId } = useRegulationsStore();

  const userTeams = useMemo(
    () => teams.filter((t) => !t.ownerUserId || t.ownerUserId === session?.userId),
    [teams, session?.userId]
  );

  const userRegulations = useMemo(
    () => regulations.filter((r) => !r.ownerUserId || r.ownerUserId === session?.userId),
    [regulations, session?.userId]
  );

  const activeTeam = useMemo(
    () => userTeams.find((t) => t.id === activeTeamId) ?? userTeams[0] ?? null,
    [userTeams, activeTeamId]
  );

  const activeRegulation = useMemo(
    () =>
      userRegulations.find((r) => r.id === activeTeam?.regulationId) ??
      userRegulations.find((r) => r.id === activeRegulationId) ??
      userRegulations[0] ??
      null,
    [userRegulations, activeTeam?.regulationId, activeRegulationId]
  );

  return (
    <SpeedComparisonView
      teams={userTeams}
      activeTeam={activeTeam}
      onSelectTeam={setActiveTeamId}
      regulations={userRegulations}
      activeRegulation={activeRegulation}
    />
  );
};

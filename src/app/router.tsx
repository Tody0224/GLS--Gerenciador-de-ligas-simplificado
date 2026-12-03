import React, { useEffect } from 'react';
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from './Layout';
import { PokedexPage } from '../features/pokedex/PokedexPage';
import { RegulationsPage } from '../features/regulations/RegulationsPage';
import { TeamBuilderPage } from '../features/team-builder/TeamBuilderPage';
import { SpeedTiersPage } from '../features/speed-tiers/SpeedTiersPage';
import { TournamentsPage } from '../features/tournaments/TournamentsPage';
import { TournamentInvitePage } from '../features/tournaments/TournamentInvitePage';
import { TournamentDetailPage } from '../features/tournaments/TournamentDetailPage';
import { AmigosPage } from '../features/social/AmigosPage';
import { LoginPage } from '../features/auth/LoginPage';
import { ProtectedRoute } from '../features/auth/ProtectedRoute';
import { useAuthStore } from '../store/useAuthStore';

export const AppRouter: React.FC = () => {
  const initAuth = useAuthStore((state) => state.initAuth);

  useEffect(() => {
    void initAuth();
  }, [initAuth]);

  return (
    <HashRouter>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route
          element={
            <ProtectedRoute>
              <Layout />
            </ProtectedRoute>
          }
        >
          <Route path="/" element={<Navigate to="/regulacoes" replace />} />
          <Route path="/regulacoes" element={<RegulationsPage />} />
          <Route path="/pokedex" element={<PokedexPage />} />
          <Route path="/team-builder" element={<TeamBuilderPage />} />
          <Route path="/speed-tiers" element={<SpeedTiersPage />} />
          <Route path="/campeonatos" element={<TournamentsPage />} />
          <Route path="/campeonatos/convite/:inviteCode" element={<TournamentInvitePage />} />
          <Route path="/campeonatos/:tournamentId" element={<TournamentDetailPage />} />
          <Route path="/amigos" element={<AmigosPage />} />
        </Route>
        <Route path="*" element={<Navigate to="/regulacoes" replace />} />
      </Routes>
    </HashRouter>
  );
};

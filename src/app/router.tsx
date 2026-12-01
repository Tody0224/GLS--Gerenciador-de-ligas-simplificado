import React, { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from './Layout';
import { PokedexPage } from '../features/pokedex/PokedexPage';
import { RegulationsPage } from '../features/regulations/RegulationsPage';
import { TeamBuilderPage } from '../features/team-builder/TeamBuilderPage';
import { TournamentsPage } from '../features/tournaments/TournamentsPage';
import { TournamentInvitePage } from '../features/tournaments/TournamentInvitePage';
import { TournamentDetailPage } from '../features/tournaments/TournamentDetailPage';
import { LoginPage } from '../features/auth/LoginPage';
import { ProtectedRoute } from '../features/auth/ProtectedRoute';
import { useAuthStore } from '../store/useAuthStore';

export const AppRouter: React.FC = () => {
  const initAuth = useAuthStore((state) => state.initAuth);

  useEffect(() => {
    void initAuth();
  }, [initAuth]);

  return (
    <BrowserRouter>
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
          <Route path="/campeonatos" element={<TournamentsPage />} />
          <Route path="/campeonatos/convite/:inviteCode" element={<TournamentInvitePage />} />
          <Route path="/campeonatos/:tournamentId" element={<TournamentDetailPage />} />
        </Route>
        <Route path="*" element={<Navigate to="/regulacoes" replace />} />
      </Routes>
    </BrowserRouter>
  );
};

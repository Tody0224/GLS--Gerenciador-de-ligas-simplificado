import React, { lazy, Suspense, useEffect } from 'react';
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from './Layout';
import { ProtectedRoute } from '../features/auth/ProtectedRoute';
import { useAuthStore } from '../store/useAuthStore';

const LoginPage = lazy(() =>
  import('../features/auth/LoginPage').then(({ LoginPage }) => ({ default: LoginPage }))
);
const PokedexPage = lazy(() =>
  import('../features/pokedex/PokedexPage').then(({ PokedexPage }) => ({ default: PokedexPage }))
);
const RegulationsPage = lazy(() =>
  import('../features/regulations/RegulationsPage').then(({ RegulationsPage }) => ({
    default: RegulationsPage,
  }))
);
const TeamBuilderPage = lazy(() =>
  import('../features/team-builder/TeamBuilderPage').then(({ TeamBuilderPage }) => ({
    default: TeamBuilderPage,
  }))
);
const SpeedTiersPage = lazy(() =>
  import('../features/speed-tiers/SpeedTiersPage').then(({ SpeedTiersPage }) => ({
    default: SpeedTiersPage,
  }))
);
const TournamentsPage = lazy(() =>
  import('../features/tournaments/TournamentsPage').then(({ TournamentsPage }) => ({
    default: TournamentsPage,
  }))
);
const TournamentInvitePage = lazy(() =>
  import('../features/tournaments/TournamentInvitePage').then(({ TournamentInvitePage }) => ({
    default: TournamentInvitePage,
  }))
);
const TournamentDetailPage = lazy(() =>
  import('../features/tournaments/TournamentDetailPage').then(({ TournamentDetailPage }) => ({
    default: TournamentDetailPage,
  }))
);
const AmigosPage = lazy(() =>
  import('../features/social/AmigosPage').then(({ AmigosPage }) => ({ default: AmigosPage }))
);

const PageSuspense: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <Suspense
    fallback={
      <div
        role="status"
        aria-live="polite"
        className="flex min-h-[40vh] items-center justify-center text-sm text-slate-400"
      >
        Carregando página...
      </div>
    }
  >
    {children}
  </Suspense>
);

export const AppRouter: React.FC = () => {
  const initAuth = useAuthStore((state) => state.initAuth);

  useEffect(() => {
    void initAuth();
  }, [initAuth]);

  return (
    <HashRouter>
      <Routes>
        <Route
          path="/login"
          element={
            <PageSuspense>
              <LoginPage />
            </PageSuspense>
          }
        />
        <Route
          element={
            <ProtectedRoute>
              <Layout />
            </ProtectedRoute>
          }
        >
          <Route path="/" element={<Navigate to="/regulacoes" replace />} />
          <Route
            path="/regulacoes"
            element={
              <PageSuspense>
                <RegulationsPage />
              </PageSuspense>
            }
          />
          <Route
            path="/pokedex"
            element={
              <PageSuspense>
                <PokedexPage />
              </PageSuspense>
            }
          />
          <Route
            path="/team-builder"
            element={
              <PageSuspense>
                <TeamBuilderPage />
              </PageSuspense>
            }
          />
          <Route
            path="/speed-tiers"
            element={
              <PageSuspense>
                <SpeedTiersPage />
              </PageSuspense>
            }
          />
          <Route
            path="/campeonatos"
            element={
              <PageSuspense>
                <TournamentsPage />
              </PageSuspense>
            }
          />
          <Route
            path="/campeonatos/convite/:inviteCode"
            element={
              <PageSuspense>
                <TournamentInvitePage />
              </PageSuspense>
            }
          />
          <Route
            path="/campeonatos/:tournamentId"
            element={
              <PageSuspense>
                <TournamentDetailPage />
              </PageSuspense>
            }
          />
          <Route
            path="/amigos"
            element={
              <PageSuspense>
                <AmigosPage />
              </PageSuspense>
            }
          />
        </Route>
        <Route path="*" element={<Navigate to="/regulacoes" replace />} />
      </Routes>
    </HashRouter>
  );
};

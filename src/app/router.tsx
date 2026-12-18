import React, { lazy, Suspense, useEffect } from 'react';
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from './Layout';
import { ProtectedRoute } from '../features/auth/ProtectedRoute';
import { useAuthStore } from '../store/useAuthStore';
import { ToastContainer } from '../components/feedback/ToastContainer';
import { LoadingSkeleton } from '../components/feedback/LoadingSkeleton';

const LandingPage = lazy(() =>
  import('../features/landing/LandingPage').then(({ LandingPage }) => ({ default: LandingPage }))
);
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
const PvEPage = lazy(() =>
  import('../features/pve/PvEPage').then(({ PvEPage }) => ({ default: PvEPage }))
);

const PageSuspense: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <Suspense fallback={<LoadingSkeleton variant="page" />}>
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
      <ToastContainer />
      <Routes>
        <Route
          path="/"
          element={
            <PageSuspense>
              <LandingPage />
            </PageSuspense>
          }
        />
        <Route
          path="/sobre"
          element={
            <PageSuspense>
              <LandingPage allowAuthenticatedView />
            </PageSuspense>
          }
        />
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
            element={<Navigate to="/team-builder" replace />}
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
            path="/pve"
            element={
              <PageSuspense>
                <PvEPage />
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
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </HashRouter>
  );
};

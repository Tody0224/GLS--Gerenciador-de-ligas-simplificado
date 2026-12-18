import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle, Flame, RefreshCw, Shield, Trophy } from 'lucide-react';
import { PvEFormat } from '../../domain/models/pve';
import { useAuthStore } from '../../store/useAuthStore';
import { usePvEStore } from '../../store/usePvEStore';
import { DailyChallengeView } from './components/DailyChallengeView';
import { BossTowerView } from './components/BossTowerView';
import { PvEBattleArenaModal } from './components/PvEBattleArenaModal';

export const PvEPage: React.FC = () => {
  const session = useAuthStore((s) => s.session);

  const overview = usePvEStore((s) => s.overview);
  const loading = usePvEStore((s) => s.loading);
  const starting = usePvEStore((s) => s.starting);
  const mutatingRun = usePvEStore((s) => s.mutatingRun);
  const error = usePvEStore((s) => s.error);
  const activeTab = usePvEStore((s) => s.activeTab);
  const dailyFormat = usePvEStore((s) => s.dailyFormat);
  const activeSession = usePvEStore((s) => s.activeSession);
  const setActiveTab = usePvEStore((s) => s.setActiveTab);
  const setDailyFormat = usePvEStore((s) => s.setDailyFormat);
  const fetchOverview = usePvEStore((s) => s.fetchOverview);
  const startBattle = usePvEStore((s) => s.startBattle);
  const startTowerRun = usePvEStore((s) => s.startTowerRun);
  const pickTowerChoice = usePvEStore((s) => s.pickTowerChoice);
  const pickTowerAugment = usePvEStore((s) => s.pickTowerAugment);
  const rerollTowerAugmentSlot = usePvEStore((s) => s.rerollTowerAugmentSlot);
  const rerollTowerShop = usePvEStore((s) => s.rerollTowerShop);
  const rerollTowerRecruit = usePvEStore((s) => s.rerollTowerRecruit);
  const chooseTowerBranchEvolution = usePvEStore((s) => s.chooseTowerBranchEvolution);
  const buyTowerShop = usePvEStore((s) => s.buyTowerShop);
  const selectTowerEnemy = usePvEStore((s) => s.selectTowerEnemy);
  const chooseTowerShopDivision = usePvEStore((s) => s.chooseTowerShopDivision);
  const loadTowerSave = usePvEStore((s) => s.loadTowerSave);
  const pauseTowerRun = usePvEStore((s) => s.pauseTowerRun);
  const deleteTowerSave = usePvEStore((s) => s.deleteTowerSave);
  const abandonTowerRun = usePvEStore((s) => s.abandonTowerRun);
  const closeArena = usePvEStore((s) => s.closeArena);

  const [rentalSelectionByFormat, setRentalSelectionByFormat] = useState<
    Record<PvEFormat, number>
  >({ singles: 0, doubles: 0 });

  useEffect(() => {
    void fetchOverview();
  }, [fetchOverview, session?.userId]);

  const activeDailyBundle = useMemo(() => {
    if (!overview) return null;
    const byFormat = overview.dailyByFormat?.[dailyFormat];
    if (byFormat) return byFormat;
    return {
      challenge: overview.dailyChallenge,
      todayEntry: overview.todayEntry,
      friendsLeaderboard: overview.friendsLeaderboard,
    };
  }, [overview, dailyFormat]);

  const selectedRentalIndex = rentalSelectionByFormat[dailyFormat] ?? 0;

  const handleSelectRentalIndex = (index: number) => {
    setRentalSelectionByFormat((prev) => ({
      ...prev,
      [dailyFormat]: index,
    }));
  };

  const handleStartDaily = async () => {
    if (!activeDailyBundle) return;
    await startBattle({
      mode: 'daily',
      format: activeDailyBundle.challenge.format,
      rentalOptionIndex: selectedRentalIndex,
    });
  };

  const handleStartTowerBattle = async () => {
    await startBattle({ mode: 'tower' });
  };

  const handleRetryActive = async () => {
    if (!activeSession) return;
    const prev = activeSession;
    await closeArena(false);
    if (prev.mode === 'daily') {
      await handleStartDaily();
    }
  };

  return (
    <div className="h-full overflow-y-auto pr-0.5 pb-6 space-y-5">
      {/* Cabeçalho compacto com Streak Diário + Recorde da Torre + seletor de modo */}
      <header className="gls-panel p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-[0.08em] text-[#38C8E8]">
            <Shield className="w-3.5 h-3.5" />
            <span>Arena PvE · Motor Showdown Local</span>
          </div>
          <h1
            className="text-xl sm:text-2xl font-bold text-[#F0F2F5] tracking-tight"
            style={{ fontFamily: 'Space Grotesk, sans-serif' }}
          >
            Desafios Diários & Torre Roguelike
          </h1>
        </div>

        {/* Métricas da conta (apenas Streak Diário + Recorde da Torre, sem pontos) */}
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-y lg:border-y-0 border-[#28313C] py-3 lg:py-0">
          <div>
            <div className="text-[10px] uppercase tracking-[0.06em] text-[#8793A1]">
              Streak Diário
            </div>
            <div className="font-mono text-base font-bold tabular-nums text-emerald-400 flex items-center gap-1">
              <Flame className="w-4 h-4" />
              <span>{overview?.profile.currentStreak ?? 0}d</span>
              <span className="text-[11px] font-normal text-[#8793A1]">
                (máx {overview?.profile.bestStreak ?? 0}d)
              </span>
            </div>
          </div>

          <div className="h-7 w-px bg-[#28313C] hidden sm:block" aria-hidden="true" />

          <div>
            <div className="text-[10px] uppercase tracking-[0.06em] text-[#8793A1]">
              Recorde Torre
            </div>
            <div className="font-mono text-base font-bold tabular-nums text-[#38C8E8] flex items-center gap-1">
              <Trophy className="w-3.5 h-3.5" />
              <span>
                {overview?.profile.bestTowerFloor ?? 0}/{overview?.tower.totalFloors ?? 15}
              </span>
            </div>
          </div>
        </div>

        {/* Seletor segmentado entre Desafio Diário e Torre de Chefes */}
        <div
          className="grid grid-cols-2 border border-[#28313C] rounded bg-[#0B0E14] p-0.5 shrink-0"
          role="tablist"
          aria-label="Modos da Arena PvE"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'daily'}
            onClick={() => setActiveTab('daily')}
            className={`px-3.5 py-2 text-xs font-semibold rounded-sm transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'daily'
                ? 'bg-[#1A2029] text-[#F0F2F5] border border-[#38C8E8]/50'
                : 'text-[#8793A1] hover:text-[#F0F2F5] border border-transparent'
            }`}
          >
            Desafio Diário
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'tower'}
            onClick={() => setActiveTab('tower')}
            className={`px-3.5 py-2 text-xs font-semibold rounded-sm transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'tower'
                ? 'bg-[#1A2029] text-[#F0F2F5] border border-[#38C8E8]/50'
                : 'text-[#8793A1] hover:text-[#F0F2F5] border border-transparent'
            }`}
          >
            Torre Roguelike
          </button>
        </div>
      </header>

      {/* Banner de erro recuperável */}
      {error && (
        <div
          role="alert"
          className="rounded border border-red-500/40 bg-red-500/10 px-4 py-3 flex items-center justify-between gap-3 text-xs text-red-200"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => void fetchOverview()}
            className="inline-flex items-center gap-1 font-semibold text-red-200 hover:text-white shrink-0 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Tentar novamente</span>
          </button>
        </div>
      )}

      {/* Esqueleto de carregamento */}
      {loading && !overview ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5" aria-busy="true">
          <div className="lg:col-span-8 gls-panel p-6 space-y-4 animate-pulse">
            <div className="h-5 w-48 bg-[#1A2029] rounded" />
            <div className="h-8 w-72 bg-[#1A2029] rounded" />
            <div className="h-16 w-full bg-[#1A2029] rounded" />
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
              {Array.from({ length: 6 }).map((_, idx) => (
                <div key={idx} className="h-14 bg-[#1A2029] rounded" />
              ))}
            </div>
          </div>
          <div className="lg:col-span-4 gls-panel p-5 space-y-3 animate-pulse">
            <div className="h-5 w-40 bg-[#1A2029] rounded" />
            <div className="h-10 w-full bg-[#1A2029] rounded" />
            <div className="h-10 w-full bg-[#1A2029] rounded" />
            <div className="h-10 w-full bg-[#1A2029] rounded" />
          </div>
        </div>
      ) : overview && activeDailyBundle ? (
        activeTab === 'daily' ? (
          <DailyChallengeView
            selectedFormat={dailyFormat}
            onChangeFormat={setDailyFormat}
            challenge={activeDailyBundle.challenge}
            todayEntry={activeDailyBundle.todayEntry}
            leaderboard={activeDailyBundle.friendsLeaderboard}
            selectedRentalIndex={selectedRentalIndex}
            onSelectRentalIndex={handleSelectRentalIndex}
            currentStreak={overview.profile.currentStreak}
            starting={starting}
            onStartDaily={() => void handleStartDaily()}
          />
        ) : (
          <BossTowerView
            sectors={overview.tower.sectors}
            bestFloor={overview.tower.bestFloor}
            totalFloors={overview.tower.totalFloors}
            weekly={overview.tower.weekly}
            activeRun={overview.tower.activeRun}
            savedRuns={overview.tower.savedRuns || []}
            maxSaves={overview.tower.maxSaves ?? 3}
            starting={starting}
            mutatingRun={mutatingRun}
            onStartRun={(fmt, towerMode) => void startTowerRun(fmt, towerMode)}
            onPickChoice={(params) => void pickTowerChoice(params)}
            onPickAugment={(augmentId) => void pickTowerAugment(augmentId)}
            onRerollAugmentSlot={(slotIndex) => void rerollTowerAugmentSlot(slotIndex)}
            onRerollShop={() => rerollTowerShop()}
            onRerollRecruit={() => rerollTowerRecruit()}
            onChooseBranchEvolution={(params) => void chooseTowerBranchEvolution(params)}
            onBuyShop={(params) => buyTowerShop(params)}
            onSelectEnemy={(tier) => void selectTowerEnemy(tier)}
            onChooseShopDivision={(division) => void chooseTowerShopDivision(division)}
            onLoadSave={(runId) => void loadTowerSave(runId)}
            onPauseRun={() => void pauseTowerRun()}
            onDeleteSave={(runId) => void deleteTowerSave(runId)}
            onAbandonRun={() => void abandonTowerRun()}
            onStartBattle={() => void handleStartTowerBattle()}
          />
        )
      ) : null}

      {/* Arena Pokémon Showdown PvE em Modal */}
      {activeSession && (
        <PvEBattleArenaModal
          session={activeSession}
          authToken={session?.token}
          onClose={(forfeit) => void closeArena(forfeit)}
          onRetry={() => void handleRetryActive()}
          onBattleCompleted={() => void fetchOverview(true)}
        />
      )}
    </div>
  );
};

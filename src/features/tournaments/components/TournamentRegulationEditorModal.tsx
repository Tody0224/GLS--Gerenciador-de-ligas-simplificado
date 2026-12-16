import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  ShieldCheck,
  SlidersHorizontal,
  Ban,
  CheckCircle2,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import { BattleFormat, Regulation, RegulationRuleType } from '../../../domain/models/regulation';
import { Tournament } from '../../../domain/models/tournament';
import { GAME_VERSION_OPTIONS } from '../../../domain/constants/versionGroups';
import { useEscapeKey } from '../../../hooks/useEscapeKey';
import { RegulationPokemonManager } from '../../regulations/components/RegulationPokemonManager';

interface TournamentRegulationEditorModalProps {
  isOpen: boolean;
  tournament: Tournament;
  onClose: () => void;
  onSaveRegulation: (
    nextRegulation: Regulation
  ) => Promise<{ ok: boolean; error?: string; tournament?: Tournament }>;
}

type EditorTab = 'pokemon' | 'settings';

export const TournamentRegulationEditorModal: React.FC<
  TournamentRegulationEditorModalProps
> = ({ isOpen, tournament, onClose, onSaveRegulation }) => {
  const [activeTab, setActiveTab] = useState<EditorTab>('pokemon');
  const [draft, setDraft] = useState<Regulation>(() => ({
    ...tournament.regulationSnapshot,
    allowedPokemonIds: [...tournament.regulationSnapshot.allowedPokemonIds],
    bannedPokemonIds: [...tournament.regulationSnapshot.bannedPokemonIds],
  }));
  const draftRef = useRef<Regulation>(draft);
  const saveChainRef = useRef<Promise<void>>(Promise.resolve());
  const [isSaving, setIsSaving] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);

  useEscapeKey(isOpen, onClose);

  useEffect(() => {
    if (!isOpen) return;
    const initial: Regulation = {
      ...tournament.regulationSnapshot,
      allowedPokemonIds: [...tournament.regulationSnapshot.allowedPokemonIds],
      bannedPokemonIds: [...tournament.regulationSnapshot.bannedPokemonIds],
    };
    setDraft(initial);
    draftRef.current = initial;
    setActiveTab('pokemon');
    setFeedback(null);
    setIsSaving(false);
  }, [isOpen, tournament.id]);

  if (!isOpen) return null;

  const persistRegulation = (nextRegulation: Regulation, successText: string) => {
    draftRef.current = nextRegulation;
    setDraft(nextRegulation);
    setFeedback(null);

    const runSave = async () => {
      setIsSaving(true);
      const res = await onSaveRegulation(nextRegulation);
      setIsSaving(false);
      if (!res.ok) {
        setFeedback({
          type: 'err',
          text: res.error ?? 'Não foi possível salvar a regulação do campeonato.',
        });
        return;
      }
      if (res.tournament) {
        const synced: Regulation = {
          ...res.tournament.regulationSnapshot,
          allowedPokemonIds: [...res.tournament.regulationSnapshot.allowedPokemonIds],
          bannedPokemonIds: [...res.tournament.regulationSnapshot.bannedPokemonIds],
        };
        draftRef.current = synced;
        setDraft(synced);
      }
      setFeedback({ type: 'ok', text: successText });
    };

    saveChainRef.current = saveChainRef.current.then(runSave, runSave);
  };

  const handleTogglePokemon = (pokemonId: number) => {
    const current = draftRef.current;
    const now = new Date().toISOString();

    let nextAllowed = [...current.allowedPokemonIds];
    let nextBanned = [...current.bannedPokemonIds];
    let actionLabel = '';

    if (current.ruleType === 'only_selected') {
      const exists = nextAllowed.includes(pokemonId);
      nextAllowed = exists
        ? nextAllowed.filter((id) => id !== pokemonId)
        : [...nextAllowed, pokemonId];
      nextBanned = nextBanned.filter((id) => id !== pokemonId);
      actionLabel = exists
        ? 'Pokémon removido da lista de permitidos do campeonato.'
        : 'Pokémon liberado na regulação do campeonato.';
    } else {
      const exists = nextBanned.includes(pokemonId);
      nextBanned = exists
        ? nextBanned.filter((id) => id !== pokemonId)
        : [...nextBanned, pokemonId];
      nextAllowed = nextAllowed.filter((id) => id !== pokemonId);
      actionLabel = exists
        ? 'Pokémon desbanido na regulação do campeonato.'
        : 'Pokémon banido na regulação do campeonato.';
    }

    persistRegulation(
      {
        ...current,
        allowedPokemonIds: nextAllowed,
        bannedPokemonIds: nextBanned,
        updatedAt: now,
      },
      actionLabel
    );
  };

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    const current = draftRef.current;
    if (!current.name.trim()) {
      setFeedback({ type: 'err', text: 'Informe um nome para a regulação.' });
      return;
    }

    const selectedGame =
      GAME_VERSION_OPTIONS.find((g) => g.versionGroup === current.versionGroup) ??
      GAME_VERSION_OPTIONS[0];

    persistRegulation(
      {
        ...current,
        name: current.name.trim(),
        description: current.description.trim(),
        generation: selectedGame.generation,
        versionGroup: selectedGame.versionGroup,
        updatedAt: new Date().toISOString(),
      },
      'Configurações da regulação salvas no campeonato.'
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#080A0E]/85 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Editar Regulação do Campeonato"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-5xl h-[90vh] rounded-sm bg-[#11151B] border border-[#28313C] shadow-2xl overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="h-[2px] w-full gls-rainbow-line opacity-85 shrink-0" />
        <div className="shrink-0 px-5 py-4 bg-[#080A0E] border-b border-[#28313C] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <ShieldCheck className="w-5 h-5 text-[#38C8E8] shrink-0" />
            <div className="min-w-0">
              <h3 className="font-display text-base sm:text-lg font-bold text-[#F0F2F5] truncate">
                Editar Regulação: {draft.name}
              </h3>
              <p className="text-xs text-[#8793A1] truncate">
                Altere regras e bana ou libere Pokémon diretamente no campeonato "{tournament.name}".
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isSaving && (
              <span className="inline-flex items-center gap-1.5 font-mono text-xs text-[#38C8E8] font-medium">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Salvando...</span>
              </span>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar editor de regulação"
              className="p-1.5 rounded-sm text-[#8793A1] hover:text-[#F0F2F5] hover:bg-[#1A2029]"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="shrink-0 px-5 py-2.5 bg-[#080A0E]/80 border-b border-[#28313C] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('pokemon')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm font-mono text-xs font-bold transition-colors ${
                activeTab === 'pokemon'
                  ? 'bg-[#38C8E8] text-[#080A0E]'
                  : 'bg-[#11151B] text-[#8793A1] border border-[#28313C] hover:text-[#F0F2F5]'
              }`}
            >
              <Ban className="w-3.5 h-3.5" />
              <span>Banir / Permitir Pokémon</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('settings')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm font-mono text-xs font-bold transition-colors ${
                activeTab === 'settings'
                  ? 'bg-[#38C8E8] text-[#080A0E]'
                  : 'bg-[#11151B] text-[#8793A1] border border-[#28313C] hover:text-[#F0F2F5]'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Configurações da Regulação</span>
            </button>
          </div>

          {feedback && (
            <div
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-sm border text-xs ${
                feedback.type === 'ok'
                  ? 'bg-emerald-950/60 border-emerald-700/60 text-emerald-200'
                  : 'bg-rose-950/70 border-rose-800 text-rose-200'
              }`}
            >
              {feedback.type === 'ok' ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              ) : (
                <AlertCircle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
              )}
              <span>{feedback.text}</span>
            </div>
          )}
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-5 custom-scrollbar">
          {activeTab === 'pokemon' ? (
            <RegulationPokemonManager
              regulation={draft}
              canEditOverride={true}
              onTogglePokemon={handleTogglePokemon}
            />
          ) : (
            <form onSubmit={handleSaveSettings} className="max-w-2xl mx-auto space-y-5">
              <div className="space-y-1.5">
                <label className="block font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[#8793A1]">
                  Nome da Regulação *
                </label>
                <input
                  type="text"
                  value={draft.name}
                  onChange={(e) => {
                    const next = { ...draft, name: e.target.value };
                    draftRef.current = next;
                    setDraft(next);
                  }}
                  placeholder="Ex: VGC Regulation H, Liga Regional..."
                  className="w-full px-3.5 py-2.5 rounded-sm bg-[#080A0E] border border-[#28313C] text-sm text-[#F0F2F5] focus:outline-none focus:border-[#38C8E8]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[#8793A1]">
                  Descrição
                </label>
                <textarea
                  rows={2}
                  value={draft.description}
                  onChange={(e) => {
                    const next = { ...draft, description: e.target.value };
                    draftRef.current = next;
                    setDraft(next);
                  }}
                  placeholder="Descreva as regras gerais ou restrições deste formato..."
                  className="w-full px-3.5 py-2 rounded-sm bg-[#080A0E] border border-[#28313C] text-sm text-[#F0F2F5] focus:outline-none focus:border-[#38C8E8]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="block font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[#8793A1]">
                    Jogo e Geração de Referência
                  </label>
                  <select
                    value={draft.versionGroup}
                    onChange={(e) => {
                      const opt =
                        GAME_VERSION_OPTIONS.find((g) => g.versionGroup === e.target.value) ??
                        GAME_VERSION_OPTIONS[0];
                      const next = {
                        ...draft,
                        versionGroup: opt.versionGroup,
                        generation: opt.generation,
                      };
                      draftRef.current = next;
                      setDraft(next);
                    }}
                    className="w-full px-3 py-2.5 rounded-sm bg-[#080A0E] border border-[#28313C] text-sm text-[#F0F2F5] focus:outline-none focus:border-[#38C8E8]"
                  >
                    {GAME_VERSION_OPTIONS.filter(
                      (opt) =>
                        opt.versionGroup !== 'legends-za' ||
                        draft.versionGroup === 'legends-za'
                    ).map((opt) => (
                      <option key={opt.versionGroup} value={opt.versionGroup}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="block font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[#8793A1]">
                    Formato de Batalha
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {(['singles', 'doubles'] as BattleFormat[]).map((fmt) => (
                      <button
                        key={fmt}
                        type="button"
                        onClick={() => {
                          const next = { ...draft, battleFormat: fmt };
                          draftRef.current = next;
                          setDraft(next);
                        }}
                        className={`py-2.5 px-3 rounded-sm border text-sm font-medium capitalize transition-colors ${
                          draft.battleFormat === fmt
                            ? 'bg-[#38C8E8]/15 border-[#38C8E8] text-[#38C8E8]'
                            : 'bg-[#080A0E] border-[#28313C] text-[#8793A1] hover:border-[#38C8E8]/40'
                        }`}
                      >
                        {fmt}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <label className="block font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[#8793A1]">
                  Como definir os Pokémon válidos?
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      const next: Regulation = {
                        ...draft,
                        ruleType: 'allow_all_except_banned' as RegulationRuleType,
                      };
                      draftRef.current = next;
                      setDraft(next);
                    }}
                    className={`p-3.5 rounded-sm border text-left transition-colors ${
                      draft.ruleType === 'allow_all_except_banned'
                        ? 'bg-rose-950/30 border-rose-500/80 text-[#F0F2F5]'
                        : 'bg-[#080A0E] border-[#28313C] text-[#8793A1] hover:border-rose-500/40'
                    }`}
                  >
                    <div className="flex items-center gap-2 font-semibold text-sm text-rose-300">
                      <Ban className="w-4 h-4" />
                      <span>Lista de banidos</span>
                    </div>
                    <p className="text-xs text-[#8793A1] mt-1">
                      Todos os Pokémon podem jogar por padrão. Você escolhe quem está banido.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const next: Regulation = {
                        ...draft,
                        ruleType: 'only_selected' as RegulationRuleType,
                      };
                      draftRef.current = next;
                      setDraft(next);
                    }}
                    className={`p-3.5 rounded-sm border text-left transition-colors ${
                      draft.ruleType === 'only_selected'
                        ? 'bg-emerald-950/30 border-emerald-500/80 text-[#F0F2F5]'
                        : 'bg-[#080A0E] border-[#28313C] text-[#8793A1] hover:border-emerald-500/40'
                    }`}
                  >
                    <div className="flex items-center gap-2 font-semibold text-sm text-emerald-300">
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Somente selecionados</span>
                    </div>
                    <p className="text-xs text-[#8793A1] mt-1">
                      Apenas os Pokémon marcados como permitidos podem ser usados no campeonato.
                    </p>
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#28313C]">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-sm bg-[#1A2029] hover:bg-[#28313C] border border-[#28313C] text-xs font-semibold text-[#F0F2F5]"
                >
                  Fechar
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-5 py-2 rounded-sm bg-[#38C8E8] hover:bg-[#5CD4EE] disabled:opacity-50 text-xs font-mono font-bold uppercase tracking-wider text-[#080A0E] transition-colors"
                >
                  Salvar Configurações
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};

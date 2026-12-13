import React, { useMemo, useState } from 'react';
import {
  ShieldCheck,
  Plus,
  Pencil,
  Trash2,
  Copy,
  CheckCircle2,
  Ban,
  SlidersHorizontal,
  Upload,
  Download,
  Check,
  X,
} from 'lucide-react';
import { useRegulationsStore } from '../../store/useRegulationsStore';
import { useTournamentsStore } from '../../store/useTournamentsStore';
import { useAuthStore } from '../../store/useAuthStore';
import { Regulation } from '../../domain/models/regulation';
import { getVersionLabel } from '../../domain/constants/versionGroups';
import { getRuleTypeLabel } from '../../domain/validators/regulationValidator';
import {
  downloadRegulationsFile,
  PortableRegulationInput,
  serializeRegulationsToJson,
} from '../../domain/serializers/regulationSerializer';
import {
  RegulationFormModal,
  RegulationFormValues,
} from './components/RegulationFormModal';
import { RegulationPokemonManager } from './components/RegulationPokemonManager';
import { ImportRegulationModal } from './components/ImportRegulationModal';

export const RegulationsPage: React.FC = () => {
  const session = useAuthStore((s) => s.session);
  const {
    regulations,
    activeRegulationId,
    addRegulation,
    importRegulations,
    updateRegulation,
    deleteRegulation,
    duplicateRegulation,
    setActiveRegulationId,
  } = useRegulationsStore();
  const tournaments = useTournamentsStore((s) => s.tournaments);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingRegulation, setEditingRegulation] = useState<Regulation | null>(null);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [copiedRegId, setCopiedRegId] = useState<string | null>(null);
  const [importFeedback, setImportFeedback] = useState<string | null>(null);

  const userRegulations = useMemo(
    () => regulations.filter((r) => !r.ownerUserId || r.ownerUserId === session?.userId),
    [regulations, session?.userId]
  );

  const selectedRegulation =
    userRegulations.find((r) => r.id === activeRegulationId) ?? userRegulations[0] ?? null;

  const handleOpenCreate = () => {
    setEditingRegulation(null);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (reg: Regulation) => {
    setEditingRegulation(reg);
    setIsModalOpen(true);
  };

  const handleFormSubmit = (values: RegulationFormValues) => {
    if (editingRegulation) {
      updateRegulation(editingRegulation.id, values);
    } else {
      addRegulation({
        ...values,
        allowedPokemonIds: [],
        bannedPokemonIds: [],
      });
    }
  };

  const handleCopyRegulationJson = async (reg: Regulation) => {
    const json = serializeRegulationsToJson([reg]);
    await navigator.clipboard.writeText(json);
    setCopiedRegId(reg.id);
    setTimeout(() => setCopiedRegId(null), 2000);
  };

  const handleImportSubmit = (items: PortableRegulationInput[]) => {
    const created = importRegulations(items);
    if (created.length > 0) {
      setImportFeedback(
        created.length === 1
          ? `Regulação "${created[0].name}" importada com sucesso!`
          : `${created.length} regulações importadas com sucesso!`
      );
    }
  };

  return (
    <div className="h-full min-h-0 flex flex-col gap-3 overflow-hidden">
      <div className="shrink-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-white">Regulações Competitivas</h2>
          <p className="text-sm text-slate-400">
            Crie formatos personalizados, defina o jogo de referência e controle quais Pokémon são permitidos.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setIsImportModalOpen(true)}
            className="inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-sm font-medium text-slate-200 transition-colors"
          >
            <Upload className="w-4 h-4 text-indigo-400" />
            <span>Importar</span>
          </button>

          {userRegulations.length > 0 && (
            <button
              type="button"
              onClick={() => downloadRegulationsFile(userRegulations)}
              className="inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-sm font-medium text-slate-200 transition-colors"
            >
              <Download className="w-4 h-4 text-emerald-400" />
              <span>Exportar Todas</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleOpenCreate}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-sm font-semibold text-white transition-colors shadow"
          >
            <Plus className="w-4 h-4" />
            <span>Nova Regulação</span>
          </button>
        </div>
      </div>

      {importFeedback && (
        <div className="rounded-xl bg-emerald-950/40 border border-emerald-700/60 px-4 py-3 flex items-center justify-between gap-3 text-xs text-emerald-200">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{importFeedback}</span>
          </div>
          <button
            type="button"
            onClick={() => setImportFeedback(null)}
            aria-label="Fechar aviso"
            className="p-1 rounded hover:bg-emerald-900/50 text-emerald-300"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {userRegulations.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-900/40 p-12 text-center space-y-4">
          <ShieldCheck className="w-12 h-12 text-indigo-400 mx-auto" />
          <div className="space-y-1">
            <h3 className="text-lg font-semibold text-white">Nenhuma regulação criada ainda</h3>
            <p className="text-sm text-slate-400 max-w-md mx-auto">
              Crie uma regulação do zero ou importe um arquivo .json / código compartilhado por outro organizador.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={handleOpenCreate}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-sm font-medium text-white"
            >
              <Plus className="w-4 h-4" />
              <span>Criar Primeira Regulação</span>
            </button>
            <button
              type="button"
              onClick={() => setIsImportModalOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-sm font-medium text-slate-200"
            >
              <Upload className="w-4 h-4 text-indigo-400" />
              <span>Importar Regulação (.json)</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="flex-1 min-h-0 overflow-y-auto pr-1 space-y-6">
          <div className="flex flex-wrap justify-center gap-4">
            {userRegulations.map((reg) => {
              const isSelected = selectedRegulation?.id === reg.id;
              const isOnlySelected = reg.ruleType === 'only_selected';
              const linkedTournament = reg.sourceTournamentId
                ? tournaments.find((t) => t.id === reg.sourceTournamentId) ?? null
                : null;
              const isLinkedOrganizer = Boolean(
                linkedTournament &&
                  session?.userId &&
                  linkedTournament.organizerUserId === session.userId
              );
              const isLinkedEditablePhase =
                !linkedTournament ||
                (linkedTournament.status === 'inscricoes_abertas' &&
                  (linkedTournament.format !== 'snake_draft' ||
                    linkedTournament.draft?.status === 'not_started') &&
                  (linkedTournament.format !== 'pokemon_auction' ||
                    linkedTournament.pokemonAuction?.status === 'not_started'));
              const canEditReg =
                !reg.sourceTournamentId ||
                (isLinkedOrganizer && isLinkedEditablePhase);

              return (
                <div
                  key={reg.id}
                  onClick={() => setActiveRegulationId(reg.id)}
                  className={`w-full md:w-[calc(50%-0.5rem)] lg:w-[calc(33.333%-0.75rem)] max-w-md cursor-pointer rounded-2xl p-5 border transition-all flex flex-col justify-between gap-4 ${
                    isSelected
                      ? 'bg-slate-900 border-indigo-500 ring-1 ring-indigo-500/50'
                      : 'bg-slate-900/70 border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-bold text-base text-white leading-snug">{reg.name}</h3>
                      <span
                        className={`shrink-0 text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
                          isOnlySelected
                            ? 'bg-emerald-950/70 text-emerald-300 border-emerald-700/70'
                            : 'bg-indigo-950/70 text-indigo-300 border-indigo-700/70'
                        }`}
                      >
                        {getRuleTypeLabel(reg.ruleType)}
                      </span>
                    </div>

                    {reg.description && (
                      <p className="text-xs text-slate-400 line-clamp-2">{reg.description}</p>
                    )}
                    {reg.sourceTournamentId && (
                      <p className="text-xs text-indigo-300">
                        {canEditReg
                          ? 'Vinculada ao seu campeonato. Edições aqui atualizam o torneio automaticamente.'
                          : 'Vinculada ao campeonato. Duplique para editar uma cópia independente.'}
                      </p>
                    )}

                    <div className="text-xs text-slate-300 space-y-1 pt-1">
                      <p className="text-slate-400">
                        Jogo: <span className="text-slate-200">{getVersionLabel(reg.versionGroup)}</span>
                      </p>
                      <p className="text-slate-400">
                        Formato:{' '}
                        <span className="uppercase font-semibold text-indigo-300">
                          {reg.battleFormat}
                        </span>
                      </p>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-slate-800/80 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs">
                        {isOnlySelected ? (
                          <span className="inline-flex items-center gap-1 text-emerald-400">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            {reg.allowedPokemonIds.length} permitidos
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-rose-400">
                            <Ban className="w-3.5 h-3.5" />
                            {reg.bannedPokemonIds.length} banidos
                          </span>
                        )}
                      </div>

                      <div
                        className="flex items-center gap-1"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {canEditReg && <button
                          type="button"
                          onClick={() => handleOpenEdit(reg)}
                          title="Editar detalhes"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>}
                        <button
                          type="button"
                          onClick={() => duplicateRegulation(reg.id)}
                          title="Duplicar regulação"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
                        >
                          <Copy className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteRegulation(reg.id)}
                          title="Excluir regulação"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-slate-800"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <div
                      className="flex items-center gap-2 pt-1"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => downloadRegulationsFile([reg])}
                        title="Baixar arquivo .json desta regulação"
                        className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800/90 hover:bg-slate-800 border border-slate-700/70 text-xs font-medium text-emerald-300 transition-colors"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Exportar .json</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleCopyRegulationJson(reg)}
                        title="Copiar JSON para compartilhar no chat"
                        className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800/90 hover:bg-slate-800 border border-slate-700/70 text-xs font-medium text-slate-300 transition-colors"
                      >
                        {copiedRegId === reg.id ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                            <span className="text-emerald-300">Copiado</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>Copiar JSON</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {selectedRegulation && (
            <div className="pt-4 border-t border-slate-800 space-y-4">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="w-5 h-5 text-indigo-400" />
                <h3 className="text-lg font-bold text-white">
                  Pokémon da Regulação: <span className="text-indigo-400">{selectedRegulation.name}</span>
                </h3>
              </div>

              <RegulationPokemonManager regulation={selectedRegulation} />
            </div>
          )}
        </div>
      )}

      <RegulationFormModal
        isOpen={isModalOpen}
        initialData={editingRegulation}
        onClose={() => setIsModalOpen(false)}
        onSubmit={handleFormSubmit}
      />

      <ImportRegulationModal
        isOpen={isImportModalOpen}
        onClose={() => setIsImportModalOpen(false)}
        onImport={handleImportSubmit}
      />
    </div>
  );
};

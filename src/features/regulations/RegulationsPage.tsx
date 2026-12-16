import React, { useMemo, useState } from 'react';
import {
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
import { GlsCornerTicks, GlsGlyphRegulations, GlsSectionHeader } from '../../components/gls';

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
      <GlsSectionHeader
        code="GLS / 001"
        title="Regulações Competitivas"
        glyph={<GlsGlyphRegulations className="w-4 h-4" />}
        subtitle="Crie formatos personalizados, defina o jogo de referência e controle quais Pokémon são permitidos."
        rightSlot={
          <>
            <button
              type="button"
              onClick={() => setIsImportModalOpen(true)}
              className="inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-sm bg-[#11151B] hover:bg-[#1A2029] border border-[#28313C] hover:border-[#38C8E8]/50 text-xs sm:text-sm font-medium text-[#F0F2F5] transition-colors"
            >
              <Upload className="w-4 h-4 text-[#38C8E8]" />
              <span>Importar</span>
            </button>

            {userRegulations.length > 0 && (
              <button
                type="button"
                onClick={() => downloadRegulationsFile(userRegulations)}
                className="inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-sm bg-[#11151B] hover:bg-[#1A2029] border border-[#28313C] hover:border-emerald-500/50 text-xs sm:text-sm font-medium text-[#F0F2F5] transition-colors"
              >
                <Download className="w-4 h-4 text-emerald-400" />
                <span>Exportar Todas</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleOpenCreate}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-sm bg-[#38C8E8] hover:bg-[#5cd4ef] text-xs sm:text-sm font-semibold text-[#080A0E] transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Nova Regulação</span>
            </button>
          </>
        }
      />

      {importFeedback && (
        <div className="rounded-sm bg-emerald-950/40 border border-emerald-700/60 px-4 py-3 flex items-center justify-between gap-3 text-xs text-emerald-200">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{importFeedback}</span>
          </div>
          <button
            type="button"
            onClick={() => setImportFeedback(null)}
            aria-label="Fechar aviso"
            className="p-1 rounded-sm hover:bg-emerald-900/50 text-emerald-300"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {userRegulations.length === 0 ? (
        <div className="rounded-sm border border-dashed border-[#28313C] bg-[#11151B]/60 p-12 text-center space-y-4">
          <GlsGlyphRegulations className="w-12 h-12 text-[#38C8E8] mx-auto" />
          <div className="space-y-1">
            <h3 className="font-display text-lg font-semibold text-[#F0F2F5]">Nenhuma regulação criada ainda</h3>
            <p className="text-sm text-[#8793A1] max-w-md mx-auto">
              Crie uma regulação do zero ou importe um arquivo .json / código compartilhado por outro organizador.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={handleOpenCreate}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-sm bg-[#38C8E8] hover:bg-[#5cd4ef] text-sm font-semibold text-[#080A0E]"
            >
              <Plus className="w-4 h-4" />
              <span>Criar Primeira Regulação</span>
            </button>
            <button
              type="button"
              onClick={() => setIsImportModalOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-sm bg-[#1A2029] hover:bg-[#28313C] border border-[#28313C] text-sm font-medium text-[#F0F2F5]"
            >
              <Upload className="w-4 h-4 text-[#38C8E8]" />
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
                  className={`relative w-full md:w-[calc(50%-0.5rem)] lg:w-[calc(33.333%-0.75rem)] max-w-md cursor-pointer rounded-sm p-5 border transition-colors flex flex-col justify-between gap-4 ${
                    isSelected
                      ? 'bg-[#1A2029]/90 border-[#38C8E8]'
                      : 'bg-[#11151B] border-[#28313C] hover:border-[#38C8E8]/50'
                  }`}
                >
                  {isSelected && <GlsCornerTicks active />}
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-display font-bold text-base text-[#F0F2F5] leading-snug">{reg.name}</h3>
                      <span
                        className={`shrink-0 font-mono text-[10px] font-semibold px-2 py-0.5 rounded-sm border ${
                          isOnlySelected
                            ? 'bg-emerald-950/60 text-emerald-300 border-emerald-700/70'
                            : 'bg-[#080A0E] text-[#38C8E8] border-[#38C8E8]/50'
                        }`}
                      >
                        {getRuleTypeLabel(reg.ruleType)}
                      </span>
                    </div>

                    {reg.description && (
                      <p className="text-xs text-[#8793A1] line-clamp-2">{reg.description}</p>
                    )}
                    {reg.sourceTournamentId && (
                      <p className="text-xs text-[#38C8E8]">
                        {canEditReg
                          ? 'Vinculada ao seu campeonato. Edições aqui atualizam o torneio automaticamente.'
                          : 'Vinculada ao campeonato. Duplique para editar uma cópia independente.'}
                      </p>
                    )}

                    <div className="text-xs text-[#8793A1] space-y-1 pt-1 font-mono">
                      <p>
                        Jogo: <span className="text-[#F0F2F5]">{getVersionLabel(reg.versionGroup)}</span>
                      </p>
                      <p>
                        Formato:{' '}
                        <span className="uppercase font-semibold text-[#38C8E8]">
                          {reg.battleFormat}
                        </span>
                      </p>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-[#28313C] space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 font-mono text-xs tabular-nums">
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
                          className="p-1.5 rounded-sm text-[#8793A1] hover:text-[#F0F2F5] hover:bg-[#1A2029]"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>}
                        <button
                          type="button"
                          onClick={() => duplicateRegulation(reg.id)}
                          title="Duplicar regulação"
                          className="p-1.5 rounded-sm text-[#8793A1] hover:text-[#F0F2F5] hover:bg-[#1A2029]"
                        >
                          <Copy className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteRegulation(reg.id)}
                          title="Excluir regulação"
                          className="p-1.5 rounded-sm text-[#8793A1] hover:text-rose-400 hover:bg-[#1A2029]"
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
                        className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-sm bg-[#080A0E] hover:bg-[#1A2029] border border-[#28313C] text-xs font-mono font-medium text-emerald-300 transition-colors"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Exportar .json</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleCopyRegulationJson(reg)}
                        title="Copiar JSON para compartilhar no chat"
                        className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-sm bg-[#080A0E] hover:bg-[#1A2029] border border-[#28313C] text-xs font-mono font-medium text-[#F0F2F5] transition-colors"
                      >
                        {copiedRegId === reg.id ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                            <span className="text-emerald-300">Copiado</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5 text-[#38C8E8]" />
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
            <div className="pt-4 border-t border-[#28313C] space-y-4">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="w-5 h-5 text-[#38C8E8]" />
                <h3 className="font-display text-lg font-bold text-[#F0F2F5]">
                  Pokémon da Regulação: <span className="text-[#38C8E8]">{selectedRegulation.name}</span>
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

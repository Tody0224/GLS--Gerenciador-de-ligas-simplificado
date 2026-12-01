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
} from 'lucide-react';
import { useRegulationsStore } from '../../store/useRegulationsStore';
import { useAuthStore } from '../../store/useAuthStore';
import { Regulation } from '../../domain/models/regulation';
import { getVersionLabel } from '../../domain/constants/versionGroups';
import { getRuleTypeLabel } from '../../domain/validators/regulationValidator';
import {
  RegulationFormModal,
  RegulationFormValues,
} from './components/RegulationFormModal';
import { RegulationPokemonManager } from './components/RegulationPokemonManager';

export const RegulationsPage: React.FC = () => {
  const session = useAuthStore((s) => s.session);
  const {
    regulations,
    activeRegulationId,
    addRegulation,
    updateRegulation,
    deleteRegulation,
    duplicateRegulation,
    setActiveRegulationId,
  } = useRegulationsStore();

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingRegulation, setEditingRegulation] = useState<Regulation | null>(null);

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

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-white">Regulações Competitivas</h2>
          <p className="text-sm text-slate-400">
            Crie formatos personalizados, defina o jogo de referência e controle quais Pokémon são permitidos.
          </p>
        </div>

        <button
          type="button"
          onClick={handleOpenCreate}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-sm font-semibold text-white transition-colors shadow"
        >
          <Plus className="w-4 h-4" />
          <span>Nova Regulação</span>
        </button>
      </div>

      {userRegulations.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-900/40 p-12 text-center space-y-4">
          <ShieldCheck className="w-12 h-12 text-indigo-400 mx-auto" />
          <div className="space-y-1">
            <h3 className="text-lg font-semibold text-white">Nenhuma regulação criada ainda</h3>
            <p className="text-sm text-slate-400 max-w-md mx-auto">
              Crie uma regulação para definir o jogo de referência, formato de batalha e os Pokémon liberados.
            </p>
          </div>
          <button
            type="button"
            onClick={handleOpenCreate}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-sm font-medium text-white"
          >
            <Plus className="w-4 h-4" />
            <span>Criar Primeira Regulação</span>
          </button>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {userRegulations.map((reg) => {
              const isSelected = selectedRegulation?.id === reg.id;
              const isOnlySelected = reg.ruleType === 'only_selected';

              return (
                <div
                  key={reg.id}
                  onClick={() => setActiveRegulationId(reg.id)}
                  className={`cursor-pointer rounded-2xl p-5 border transition-all flex flex-col justify-between gap-4 ${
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

                  <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between gap-2">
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
                      <button
                        type="button"
                        onClick={() => handleOpenEdit(reg)}
                        title="Editar detalhes"
                        className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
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
    </div>
  );
};

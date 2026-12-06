import React, { useEffect, useState } from 'react';
import { X, ShieldCheck, Ban, CheckCircle2 } from 'lucide-react';
import { BattleFormat, Regulation, RegulationRuleType } from '../../../domain/models/regulation';
import { GAME_VERSION_OPTIONS } from '../../../domain/constants/versionGroups';
import { useEscapeKey } from '../../../hooks/useEscapeKey';

export interface RegulationFormValues {
  name: string;
  description: string;
  generation: number;
  versionGroup: string;
  battleFormat: BattleFormat;
  ruleType: RegulationRuleType;
}

interface RegulationFormModalProps {
  isOpen: boolean;
  initialData?: Regulation | null;
  onClose: () => void;
  onSubmit: (values: RegulationFormValues) => void;
}

export const RegulationFormModal: React.FC<RegulationFormModalProps> = ({
  isOpen,
  initialData,
  onClose,
  onSubmit,
}) => {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [versionGroup, setVersionGroup] = useState(GAME_VERSION_OPTIONS[0].versionGroup);
  const [battleFormat, setBattleFormat] = useState<BattleFormat>('doubles');
  const [ruleType, setRuleType] = useState<RegulationRuleType>('allow_all_except_banned');
  const [error, setError] = useState('');
  useEscapeKey(isOpen, onClose);

  useEffect(() => {
    if (isOpen) {
      if (initialData) {
        setName(initialData.name);
        setDescription(initialData.description);
        setVersionGroup(initialData.versionGroup);
        setBattleFormat(initialData.battleFormat);
        setRuleType(initialData.ruleType);
      } else {
        setName('');
        setDescription('');
        setVersionGroup(GAME_VERSION_OPTIONS[0].versionGroup);
        setBattleFormat('doubles');
        setRuleType('allow_all_except_banned');
      }
      setError('');
    }
  }, [isOpen, initialData]);

  if (!isOpen) return null;

  const selectedGame =
    GAME_VERSION_OPTIONS.find((g) => g.versionGroup === versionGroup) ?? GAME_VERSION_OPTIONS[0];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Informe um nome para a regulação.');
      return;
    }

    onSubmit({
      name: name.trim(),
      description: description.trim(),
      generation: selectedGame.generation,
      versionGroup: selectedGame.versionGroup,
      battleFormat,
      ruleType,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl h-[88vh] rounded-2xl bg-slate-900 border border-slate-700 shadow-2xl overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 shrink-0">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-indigo-400" />
            <h3 className="text-lg font-bold text-white">
              {initialData ? 'Editar Regulação' : 'Nova Regulação Competitiva'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="min-h-0 flex-1 p-6 space-y-5 overflow-y-auto">
          {error && (
            <div className="p-3 rounded-lg bg-rose-950/70 border border-rose-800 text-xs text-rose-200">
              {error}
            </div>
          )}

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400">
              Nome da Regulação *
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex: VGC Regulation H, Liga Regional, Torneio Kanto..."
              className="w-full px-3.5 py-2.5 rounded-lg bg-slate-950 border border-slate-700 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400">
              Descrição
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Descreva as regras gerais ou restrições deste formato..."
              className="w-full px-3.5 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400">
                Jogo e Geração de Referência
              </label>
              <select
                value={versionGroup}
                onChange={(e) => setVersionGroup(e.target.value)}
                className="w-full px-3 py-2.5 rounded-lg bg-slate-950 border border-slate-700 text-sm text-white focus:outline-none focus:border-indigo-500"
              >
                {GAME_VERSION_OPTIONS.filter(
                  (opt) => opt.versionGroup !== 'legends-za' || initialData?.versionGroup === 'legends-za'
                ).map((opt) => (
                  <option key={opt.versionGroup} value={opt.versionGroup}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400">
                Formato de Batalha
              </label>
              <div className="grid grid-cols-2 gap-2">
                {(['singles', 'doubles'] as BattleFormat[]).map((fmt) => (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => setBattleFormat(fmt)}
                    className={`py-2.5 px-3 rounded-lg border text-sm font-medium capitalize transition-colors ${
                      battleFormat === fmt
                        ? 'bg-indigo-600/20 border-indigo-500 text-indigo-200'
                        : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700'
                    }`}
                  >
                    {fmt}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400">
              Como definir os Pokémon válidos?
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setRuleType('allow_all_except_banned')}
                className={`p-3.5 rounded-xl border text-left transition-all ${
                  ruleType === 'allow_all_except_banned'
                    ? 'bg-rose-950/30 border-rose-500/80 text-white'
                    : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700'
                }`}
              >
                <div className="flex items-center gap-2 font-semibold text-sm text-rose-300">
                  <Ban className="w-4 h-4" />
                  <span>Lista de banidos</span>
                </div>
                <p className="text-xs text-slate-400 mt-1">
                  Todos os Pokémon podem jogar por padrão. Você só escolhe quem está banido.
                </p>
              </button>

              <button
                type="button"
                onClick={() => setRuleType('only_selected')}
                className={`p-3.5 rounded-xl border text-left transition-all ${
                  ruleType === 'only_selected'
                    ? 'bg-emerald-950/30 border-emerald-500/80 text-white'
                    : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700'
                }`}
              >
                <div className="flex items-center gap-2 font-semibold text-sm text-emerald-300">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Somente selecionados</span>
                </div>
                <p className="text-xs text-slate-400 mt-1">
                  Apenas os Pokémon que você marcar como permitidos aparecerão no Montador de Equipes.
                </p>
              </button>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-sm font-medium text-slate-300 hover:bg-slate-800"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-sm font-semibold text-white transition-colors"
            >
              {initialData ? 'Salvar Alterações' : 'Criar Regulação'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

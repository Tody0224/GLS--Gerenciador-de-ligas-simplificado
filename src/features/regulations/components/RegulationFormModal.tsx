import React, { useEffect, useState } from 'react';
import { X, ShieldCheck, Ban, CheckCircle2 } from 'lucide-react';
import { BattleFormat, Regulation, RegulationRuleType } from '../../../domain/models/regulation';
import { GAME_VERSION_OPTIONS } from '../../../domain/constants/versionGroups';
import { AVAILABLE_REGULATION_MECHANICS } from '../../../domain/validators/regulationValidator';
import { useEscapeKey } from '../../../hooks/useEscapeKey';
import { GlsCornerTicks } from '../../../components/gls';

export interface RegulationFormValues {
  name: string;
  description: string;
  generation: number;
  versionGroup: string;
  battleFormat: BattleFormat;
  ruleType: RegulationRuleType;
  allowedMechanics: string[];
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
  const [allowedMechanics, setAllowedMechanics] = useState<string[]>(
    AVAILABLE_REGULATION_MECHANICS.map((m) => m.id)
  );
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
        setAllowedMechanics(
          initialData.allowedMechanics ?? AVAILABLE_REGULATION_MECHANICS.map((m) => m.id)
        );
      } else {
        setName('');
        setDescription('');
        setVersionGroup(GAME_VERSION_OPTIONS[0].versionGroup);
        setBattleFormat('doubles');
        setRuleType('allow_all_except_banned');
        setAllowedMechanics(AVAILABLE_REGULATION_MECHANICS.map((m) => m.id));
      }
      setError('');
    }
  }, [isOpen, initialData]);

  if (!isOpen) return null;

  const selectedGame =
    GAME_VERSION_OPTIONS.find((g) => g.versionGroup === versionGroup) ?? GAME_VERSION_OPTIONS[0];

  const handleToggleMechanic = (mechId: string) => {
    setAllowedMechanics((prev) =>
      prev.includes(mechId) ? prev.filter((id) => id !== mechId) : [...prev, mechId]
    );
  };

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
      allowedMechanics,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-xl h-[88vh] rounded-sm bg-[#11151B] border border-[#28313C] shadow-2xl overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <GlsCornerTicks active />
        <div className="h-[2px] w-full gls-rainbow-line opacity-80 shrink-0" />
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#28313C] shrink-0">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-[#38C8E8]" />
            <h3 className="font-display text-lg font-bold text-[#F0F2F5]">
              {initialData ? 'Editar Regulação' : 'Nova Regulação Competitiva'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-sm text-[#8793A1] hover:text-[#F0F2F5] hover:bg-[#1A2029]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="min-h-0 flex-1 p-6 space-y-5 overflow-y-auto">
          {error && (
            <div className="p-3 rounded-sm bg-rose-950/70 border border-rose-800 text-xs text-rose-200">
              {error}
            </div>
          )}

          <div className="space-y-1.5">
            <label className="block font-mono text-[11px] font-semibold uppercase tracking-wider text-[#8793A1]">
              Nome da Regulação *
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex: VGC Regulation H, Liga Regional, Torneio Kanto..."
              className="w-full px-3.5 py-2.5 rounded-sm bg-[#080A0E] border border-[#28313C] text-sm text-[#F0F2F5] placeholder:text-[#8793A1]/60 focus:outline-none focus:border-[#38C8E8]"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block font-mono text-[11px] font-semibold uppercase tracking-wider text-[#8793A1]">
              Descrição
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Descreva as regras gerais ou restrições deste formato..."
              className="w-full px-3.5 py-2 rounded-sm bg-[#080A0E] border border-[#28313C] text-sm text-[#F0F2F5] placeholder:text-[#8793A1]/60 focus:outline-none focus:border-[#38C8E8]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="block font-mono text-[11px] font-semibold uppercase tracking-wider text-[#8793A1]">
                Jogo e Geração de Referência
              </label>
              <select
                value={versionGroup}
                onChange={(e) => setVersionGroup(e.target.value)}
                className="w-full px-3 py-2.5 rounded-sm bg-[#080A0E] border border-[#28313C] text-sm text-[#F0F2F5] focus:outline-none focus:border-[#38C8E8]"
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
              <label className="block font-mono text-[11px] font-semibold uppercase tracking-wider text-[#8793A1]">
                Formato de Batalha
              </label>
              <div className="grid grid-cols-2 gap-2">
                {(['singles', 'doubles'] as BattleFormat[]).map((fmt) => (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => setBattleFormat(fmt)}
                    className={`py-2.5 px-3 rounded-sm border text-sm font-mono font-medium capitalize transition-colors ${
                      battleFormat === fmt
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
            <label className="block font-mono text-[11px] font-semibold uppercase tracking-wider text-[#8793A1]">
              Mecânicas Especiais Permitidas
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {AVAILABLE_REGULATION_MECHANICS.map((mech) => {
                const isAllowed = allowedMechanics.includes(mech.id);
                return (
                  <button
                    key={mech.id}
                    type="button"
                    onClick={() => handleToggleMechanic(mech.id)}
                    className={`px-3 py-2.5 rounded-sm border text-left text-xs font-mono font-semibold flex items-center justify-between gap-2 transition-colors ${
                      isAllowed
                        ? 'bg-[#38C8E8]/15 border-[#38C8E8] text-[#F0F2F5]'
                        : 'bg-[#080A0E] border-[#28313C] text-[#8793A1] line-through'
                    }`}
                  >
                    <span>{mech.label}</span>
                    <span className={`w-2 h-2 rounded-full ${isAllowed ? 'bg-[#38C8E8]' : 'bg-[#28313C]'}`} />
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] text-[#8793A1]">
              Desmarcar uma mecânica oculta e impede automaticamente formas correspondentes (como Mega Evoluções ou Gigantamax) nas listas e montador de equipes.
            </p>
          </div>

          <div className="space-y-2">
            <label className="block font-mono text-[11px] font-semibold uppercase tracking-wider text-[#8793A1]">
              Como definir os Pokémon válidos?
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setRuleType('allow_all_except_banned')}
                className={`p-3.5 rounded-sm border text-left transition-colors ${
                  ruleType === 'allow_all_except_banned'
                    ? 'bg-rose-950/30 border-rose-500/80 text-[#F0F2F5]'
                    : 'bg-[#080A0E] border-[#28313C] text-[#8793A1] hover:border-[#38C8E8]/40'
                }`}
              >
                <div className="flex items-center gap-2 font-semibold text-sm text-rose-300">
                  <Ban className="w-4 h-4" />
                  <span>Lista de banidos</span>
                </div>
                <p className="text-xs text-[#8793A1] mt-1">
                  Todos os Pokémon permitidos pelas mecânicas podem jogar. Você só escolhe quem está banido.
                </p>
              </button>

              <button
                type="button"
                onClick={() => setRuleType('only_selected')}
                className={`p-3.5 rounded-sm border text-left transition-colors ${
                  ruleType === 'only_selected'
                    ? 'bg-emerald-950/30 border-emerald-500/80 text-[#F0F2F5]'
                    : 'bg-[#080A0E] border-[#28313C] text-[#8793A1] hover:border-[#38C8E8]/40'
                }`}
              >
                <div className="flex items-center gap-2 font-semibold text-sm text-emerald-300">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Somente selecionados</span>
                </div>
                <p className="text-xs text-[#8793A1] mt-1">
                  Apenas os Pokémon que você marcar como permitidos aparecerão no Montador de Equipes.
                </p>
              </button>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#28313C]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-sm text-sm font-medium text-[#8793A1] hover:text-[#F0F2F5] hover:bg-[#1A2029]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-sm bg-[#38C8E8] hover:bg-[#5cd4ef] text-sm font-semibold text-[#080A0E] transition-colors"
            >
              {initialData ? 'Salvar Alterações' : 'Criar Regulação'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

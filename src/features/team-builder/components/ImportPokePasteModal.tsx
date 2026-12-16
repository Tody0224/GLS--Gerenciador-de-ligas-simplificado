import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  X,
  Upload,
  FileText,
  CheckCircle2,
  AlertTriangle,
  LoaderCircle,
} from 'lucide-react';
import {
  formatPokeApiSlugToShowdown,
  parsePokePasteText,
  resolvePokePasteToTeamMembers,
} from '../../../domain/serializers/pokepasteSerializer';
import {
  fetchAllAbilitiesIndex,
  fetchAllMovesIndex,
  fetchAllPokemonIndex,
  fetchHoldableItemsIndex,
  fetchPokemonDetail,
  getOfficialSpriteUrl,
} from '../../../services/pokeapi/endpoints';
import { TeamMember } from '../../../domain/models/team';
import { Regulation } from '../../../domain/models/regulation';
import { useEscapeKey } from '../../../hooks/useEscapeKey';

interface ImportPokePasteModalProps {
  isOpen: boolean;
  activeTeamName: string | null;
  regulation: Regulation | null;
  onClose: () => void;
  onImportReplaceCurrent: (members: TeamMember[]) => void;
  onImportCreateNewTeam: (teamName: string, members: TeamMember[]) => void;
}

export const ImportPokePasteModal: React.FC<ImportPokePasteModalProps> = ({
  isOpen,
  activeTeamName,
  regulation,
  onClose,
  onImportReplaceCurrent,
  onImportCreateNewTeam,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [rawPaste, setRawPaste] = useState('');
  const [importMode, setImportMode] = useState<'replace' | 'new'>(
    activeTeamName ? 'replace' : 'new'
  );
  const [newTeamName, setNewTeamName] = useState('Equipe PokéPaste');
  const [resolvedMembers, setResolvedMembers] = useState<TeamMember[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [isResolving, setIsResolving] = useState(false);
  useEscapeKey(isOpen, onClose);

  useEffect(() => {
    if (isOpen && !activeTeamName) {
      setImportMode('new');
    }
  }, [isOpen, activeTeamName]);

  const { data: pokemonIndex = [] } = useQuery({
    queryKey: ['pokemon-index', 'catalog-v2'],
    queryFn: fetchAllPokemonIndex,
    enabled: isOpen,
  });

  const { data: abilitiesIndex = [] } = useQuery({
    queryKey: ['abilities-index'],
    queryFn: fetchAllAbilitiesIndex,
    enabled: isOpen,
  });

  const { data: movesIndex = [] } = useQuery({
    queryKey: ['moves-index'],
    queryFn: fetchAllMovesIndex,
    enabled: isOpen,
  });

  const { data: itemsIndex = [] } = useQuery({
    queryKey: ['holdable-items-index'],
    queryFn: fetchHoldableItemsIndex,
    enabled: isOpen,
  });

  const parsed = useMemo(() => parsePokePasteText(rawPaste), [rawPaste]);

  useEffect(() => {
    if (!isOpen) return;
    if (!rawPaste.trim() || parsed.sets.length === 0) {
      setResolvedMembers([]);
      setWarnings(parsed.warnings);
      setIsResolving(false);
      return;
    }

    if (pokemonIndex.length === 0) return;

    let cancelled = false;
    setIsResolving(true);

    const timer = window.setTimeout(async () => {
      try {
        const result = await resolvePokePasteToTeamMembers({
          parsed,
          catalog: {
            pokemonIndex,
            abilitiesIndex,
            movesIndex,
            itemsIndex,
          },
          fetchPokemonDetailFn: fetchPokemonDetail,
          generation: regulation?.generation ?? 9,
        });
        if (!cancelled) {
          setResolvedMembers(result.members);
          setWarnings(result.warnings);
        }
      } finally {
        if (!cancelled) {
          setIsResolving(false);
        }
      }
    }, 200);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    isOpen,
    rawPaste,
    parsed,
    pokemonIndex,
    abilitiesIndex,
    movesIndex,
    itemsIndex,
    regulation?.generation,
  ]);

  if (!isOpen) return null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setRawPaste(text);
  };

  const handleResetAndClose = () => {
    setRawPaste('');
    setResolvedMembers([]);
    setWarnings([]);
    setImportMode(activeTeamName ? 'replace' : 'new');
    setNewTeamName('Equipe PokéPaste');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    onClose();
  };

  const handleConfirm = () => {
    if (resolvedMembers.length === 0) return;
    if (importMode === 'new' || !activeTeamName) {
      onImportCreateNewTeam(newTeamName.trim() || 'Equipe PokéPaste', resolvedMembers);
    } else {
      onImportReplaceCurrent(resolvedMembers);
    }
    handleResetAndClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={handleResetAndClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-pokepaste-title"
    >
      <div
        className="relative w-full max-w-2xl h-[90vh] flex flex-col rounded-sm bg-[#11151B] border border-[#28313C] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="gls-rainbow-line w-full shrink-0" />
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#28313C] shrink-0">
          <div className="flex items-center gap-2.5">
            <FileText className="w-5 h-5 text-[#38C8E8]" />
            <h3 id="import-pokepaste-title" className="text-lg font-display font-bold text-[#F0F2F5]">
              Importar PokéPaste (Pokémon Showdown)
            </h3>
          </div>
          <button
            type="button"
            onClick={handleResetAndClose}
            aria-label="Fechar modal"
            className="p-1.5 rounded-sm text-[#8793A1] hover:text-[#F0F2F5] hover:bg-[#1A2029]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="min-h-0 flex-1 p-6 space-y-4 overflow-y-auto">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor="pokepaste-textarea"
              className="text-xs font-medium text-[#F0F2F5]"
            >
              Cole o texto exportado do Pokémon Showdown / PokéPaste:
            </label>
            <div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".txt,text/plain"
                onChange={handleFileChange}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-sm bg-[#1A2029] hover:border-[#38C8E8] border border-[#28313C] text-[11px] font-medium text-[#F0F2F5]"
              >
                <Upload className="w-3.5 h-3.5 text-[#38C8E8]" />
                <span>Carregar arquivo .txt</span>
              </button>
            </div>
          </div>

          <textarea
            id="pokepaste-textarea"
            rows={7}
            value={rawPaste}
            onChange={(e) => setRawPaste(e.target.value)}
            placeholder={`Flutter Mane @ Booster Energy\nAbility: Protosynthesis\nLevel: 50\nEVs: 4 HP / 252 SpA / 252 Spe\nTimid Nature\nIVs: 0 Atk\n- Moonblast\n- Shadow Ball\n- Dazzling Gleam\n- Protect`}
            className="w-full rounded-sm bg-[#080A0E] border border-[#28313C] focus:border-[#38C8E8] focus:outline-none p-3 text-xs font-mono text-[#F0F2F5] placeholder:text-[#8793A1]/60"
          />

          {activeTeamName && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setImportMode('replace')}
                className={`p-3 rounded-sm border text-left transition-colors ${
                  importMode === 'replace'
                    ? 'border-[#38C8E8] bg-[#1A2029] text-[#F0F2F5]'
                    : 'border-[#28313C] bg-[#080A0E] text-[#8793A1] hover:border-[#38C8E8]/50'
                }`}
              >
                <p className="text-xs font-bold text-[#F0F2F5]">Substituir equipe atual</p>
                <p className="text-[11px] text-[#8793A1] truncate mt-0.5">
                  Sobrescreve os slots de "{activeTeamName}"
                </p>
              </button>

              <button
                type="button"
                onClick={() => setImportMode('new')}
                className={`p-3 rounded-sm border text-left transition-colors ${
                  importMode === 'new'
                    ? 'border-[#38C8E8] bg-[#1A2029] text-[#F0F2F5]'
                    : 'border-[#28313C] bg-[#080A0E] text-[#8793A1] hover:border-[#38C8E8]/50'
                }`}
              >
                <p className="text-xs font-bold text-[#F0F2F5]">Criar nova equipe</p>
                <p className="text-[11px] text-[#8793A1] mt-0.5">
                  Mantém sua equipe atual intacta
                </p>
              </button>
            </div>
          )}

          {(importMode === 'new' || !activeTeamName) && (
            <div>
              <label className="block text-[11px] font-mono uppercase tracking-wider text-[#8793A1] mb-1">
                Nome da nova equipe
              </label>
              <input
                type="text"
                value={newTeamName}
                onChange={(e) => setNewTeamName(e.target.value)}
                className="w-full px-3 py-2 rounded-sm bg-[#080A0E] border border-[#28313C] text-xs text-[#F0F2F5] focus:outline-none focus:border-[#38C8E8]"
              />
            </div>
          )}

          {isResolving && (
            <div className="flex items-center gap-2 text-xs text-[#38C8E8]">
              <LoaderCircle className="w-4 h-4 animate-spin" />
              <span>Reconhecendo espécies, itens, habilidades e golpes...</span>
            </div>
          )}

          {warnings.length > 0 && (
            <div className="p-3 rounded-sm bg-amber-950/30 border border-amber-700/60 space-y-1">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-300">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>Observações da importação ({warnings.length})</span>
              </div>
              <ul className="list-disc list-inside text-[11px] text-amber-100/90 space-y-0.5">
                {warnings.map((w, idx) => (
                  <li key={idx}>{w}</li>
                ))}
              </ul>
            </div>
          )}

          {resolvedMembers.length > 0 && (
            <div className="p-3.5 rounded-sm bg-emerald-950/20 border border-emerald-800/60 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-emerald-300">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                <span>{resolvedMembers.length}/6 Pokémon prontos para importar:</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {resolvedMembers.map((member) => (
                  <div
                    key={member.slot}
                    className="flex items-center gap-2.5 rounded-sm bg-[#080A0E] border border-[#28313C] p-2"
                  >
                    <img
                      src={getOfficialSpriteUrl(member.pokemonId)}
                      alt={member.speciesName}
                      className="w-10 h-10 object-contain shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-[#F0F2F5] truncate">
                        {formatPokeApiSlugToShowdown(member.speciesName)}
                        {member.heldItem && (
                          <span className="font-normal text-[#38C8E8]">
                            {' '}
                            @ {formatPokeApiSlugToShowdown(member.heldItem)}
                          </span>
                        )}
                      </p>
                      <p className="text-[10px] text-[#8793A1] truncate">
                        {member.ability
                          ? formatPokeApiSlugToShowdown(member.ability)
                          : 'Sem habilidade'}{' '}
                        • {member.nature}
                      </p>
                      <p className="text-[10px] text-[#8793A1]/80 truncate">
                        {member.moves
                          .filter(Boolean)
                          .map((m) => formatPokeApiSlugToShowdown(m!))
                          .join(' / ') || 'Sem golpes'}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-[#28313C] bg-[#080A0E]/60 shrink-0">
          <button
            type="button"
            onClick={handleResetAndClose}
            className="px-4 py-2 rounded-sm border border-[#28313C] text-sm font-medium text-[#8793A1] hover:text-[#F0F2F5] hover:bg-[#1A2029]"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={isResolving || resolvedMembers.length === 0}
            onClick={handleConfirm}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-sm bg-[#38C8E8] hover:bg-[#5bd4ef] disabled:opacity-40 disabled:cursor-not-allowed text-sm font-semibold text-[#080A0E] transition-colors"
          >
            <Upload className="w-4 h-4" />
            <span>Importar Equipe ({resolvedMembers.length})</span>
          </button>
        </div>
      </div>
    </div>
  );
};

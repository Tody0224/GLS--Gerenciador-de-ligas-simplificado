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
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={handleResetAndClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-pokepaste-title"
    >
      <div
        className="w-full max-w-2xl h-[90vh] flex flex-col rounded-2xl bg-slate-900 border border-slate-700 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 shrink-0">
          <div className="flex items-center gap-2.5">
            <FileText className="w-5 h-5 text-indigo-400" />
            <h3 id="import-pokepaste-title" className="text-lg font-bold text-white">
              Importar PokéPaste (Pokémon Showdown)
            </h3>
          </div>
          <button
            type="button"
            onClick={handleResetAndClose}
            aria-label="Fechar modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="min-h-0 flex-1 p-6 space-y-4 overflow-y-auto">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor="pokepaste-textarea"
              className="text-xs font-medium text-slate-300"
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
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-medium text-slate-200"
              >
                <Upload className="w-3.5 h-3.5 text-indigo-400" />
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
            className="w-full rounded-xl bg-slate-950 border border-slate-800 focus:border-indigo-500 focus:outline-none p-3 text-xs font-mono text-slate-200 placeholder:text-slate-600"
          />

          {activeTeamName && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setImportMode('replace')}
                className={`p-3 rounded-xl border text-left transition-colors ${
                  importMode === 'replace'
                    ? 'border-indigo-500 bg-indigo-950/40 text-white'
                    : 'border-slate-800 bg-slate-950/60 text-slate-300 hover:border-slate-700'
                }`}
              >
                <p className="text-xs font-bold">Substituir equipe atual</p>
                <p className="text-[11px] text-slate-400 truncate mt-0.5">
                  Sobrescreve os slots de "{activeTeamName}"
                </p>
              </button>

              <button
                type="button"
                onClick={() => setImportMode('new')}
                className={`p-3 rounded-xl border text-left transition-colors ${
                  importMode === 'new'
                    ? 'border-indigo-500 bg-indigo-950/40 text-white'
                    : 'border-slate-800 bg-slate-950/60 text-slate-300 hover:border-slate-700'
                }`}
              >
                <p className="text-xs font-bold">Criar nova equipe</p>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Mantém sua equipe atual intacta
                </p>
              </button>
            </div>
          )}

          {(importMode === 'new' || !activeTeamName) && (
            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                Nome da nova equipe
              </label>
              <input
                type="text"
                value={newTeamName}
                onChange={(e) => setNewTeamName(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white focus:outline-none focus:border-indigo-500"
              />
            </div>
          )}

          {isResolving && (
            <div className="flex items-center gap-2 text-xs text-indigo-300">
              <LoaderCircle className="w-4 h-4 animate-spin" />
              <span>Reconhecendo espécies, itens, habilidades e golpes...</span>
            </div>
          )}

          {warnings.length > 0 && (
            <div className="p-3 rounded-xl bg-amber-950/40 border border-amber-700/60 space-y-1">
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
            <div className="p-3.5 rounded-xl bg-emerald-950/25 border border-emerald-800/60 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-emerald-300">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                <span>{resolvedMembers.length}/6 Pokémon prontos para importar:</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {resolvedMembers.map((member) => (
                  <div
                    key={member.slot}
                    className="flex items-center gap-2.5 rounded-lg bg-slate-950/90 border border-slate-800 p-2"
                  >
                    <img
                      src={getOfficialSpriteUrl(member.pokemonId)}
                      alt={member.speciesName}
                      className="w-10 h-10 object-contain shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-white truncate">
                        {formatPokeApiSlugToShowdown(member.speciesName)}
                        {member.heldItem && (
                          <span className="font-normal text-indigo-300">
                            {' '}
                            @ {formatPokeApiSlugToShowdown(member.heldItem)}
                          </span>
                        )}
                      </p>
                      <p className="text-[10px] text-slate-400 truncate">
                        {member.ability
                          ? formatPokeApiSlugToShowdown(member.ability)
                          : 'Sem habilidade'}{' '}
                        • {member.nature}
                      </p>
                      <p className="text-[10px] text-slate-500 truncate">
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

        <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-slate-800 bg-slate-950/50 shrink-0">
          <button
            type="button"
            onClick={handleResetAndClose}
            className="px-4 py-2 rounded-lg text-sm font-medium text-slate-300 hover:text-white hover:bg-slate-800"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={isResolving || resolvedMembers.length === 0}
            onClick={handleConfirm}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 disabled:cursor-not-allowed text-sm font-semibold text-white transition-colors"
          >
            <Upload className="w-4 h-4" />
            <span>Importar Equipe ({resolvedMembers.length})</span>
          </button>
        </div>
      </div>
    </div>
  );
};

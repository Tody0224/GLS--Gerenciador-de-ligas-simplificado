import React, { useEffect, useRef, useState } from 'react';
import { useEscapeKey } from '../../../hooks/useEscapeKey';
import { Link } from 'react-router-dom';
import {
  X,
  Trophy,
  ShieldCheck,
  Info,
  ImagePlus,
  Trash2,
  Users,
  GitBranch,
  AlertCircle,
} from 'lucide-react';
import { useRegulationsStore } from '../../../store/useRegulationsStore';
import { Regulation } from '../../../domain/models/regulation';
import {
  SeriesFormat,
  TopCutSize,
  TournamentFormat,
} from '../../../domain/models/tournament';
import {
  POKEMON_AUCTION_DEFAULT_BUDGET,
  POKEMON_AUCTION_DEFAULT_DURATION_SECONDS,
  POKEMON_AUCTION_DEFAULT_INCREMENT,
  POKEMON_AUCTION_ROSTER_SIZE,
} from '../../../domain/calculators/pokemonAuction';
import {
  suggestSwissRounds,
  suggestTopCutSize,
} from '../../../domain/calculators/swissEngine';
import { getVersionLabel } from '../../../domain/constants/versionGroups';
import { compressTournamentLogoFile } from '../../../services/storage/logoImageHelper';

export interface CreateTournamentFormValues {
  name: string;
  description: string;
  logoUrl: string | null;
  maxParticipants: number;
  regulation: Regulation;
  format: TournamentFormat;
  pokemonAuctionSettings?: {
    initialBudget: number;
    minBidIncrement: number;
    durationSeconds: number;
  };
  seriesFormat: SeriesFormat;
  topCutSize: TopCutSize;
  totalSwissRounds: number;
}

interface CreateTournamentModalProps {
  isOpen: boolean;
  regulations: Regulation[];
  defaultRegulationId?: string | null;
  onClose: () => void;
  onSubmit: (values: CreateTournamentFormValues) => void;
}

const QUICK_PLAYER_COUNTS = [4, 8, 12, 16, 32];

export const CreateTournamentModal: React.FC<CreateTournamentModalProps> = ({
  isOpen,
  regulations,
  defaultRegulationId,
  onClose,
  onSubmit,
}) => {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [maxParticipants, setMaxParticipants] = useState<number>(8);
  const [regulationId, setRegulationId] = useState('');
  const [format, setFormat] = useState<TournamentFormat>('standard');
  const [initialBudget, setInitialBudget] = useState(POKEMON_AUCTION_DEFAULT_BUDGET);
  const [minBidIncrement, setMinBidIncrement] = useState(POKEMON_AUCTION_DEFAULT_INCREMENT);
  const [auctionDurationSeconds, setAuctionDurationSeconds] = useState(
    POKEMON_AUCTION_DEFAULT_DURATION_SECONDS
  );
  const [seriesFormat, setSeriesFormat] = useState<SeriesFormat>('MD3');
  const [topCutSize, setTopCutSize] = useState<TopCutSize>(4);
  const [totalSwissRounds, setTotalSwissRounds] = useState<number>(3);
  const [error, setError] = useState('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  useEscapeKey(isOpen, onClose);

  const storeRegulations = useRegulationsStore((s) => s.regulations);
  const effectiveRegulations = regulations.length > 0 ? regulations : storeRegulations;

  const prevIsOpenRef = useRef(false);

  useEffect(() => {
    if (isOpen && !prevIsOpenRef.current) {
      setName('');
      setDescription('');
      setLogoUrl(null);
      setMaxParticipants(8);

      let currentRegs = regulations.length > 0 ? regulations : useRegulationsStore.getState().regulations;
      if (currentRegs.length === 0) {
        const newReg = useRegulationsStore.getState().addRegulation({
          name: 'Regulamentação Padrão VGC (Doubles)',
          description: 'Formato padrão para campeonatos competitivos.',
          generation: 9,
          versionGroup: 'scarlet-violet',
          battleFormat: 'doubles',
          ruleType: 'allow_all_except_banned',
          allowedPokemonIds: [],
          bannedPokemonIds: [],
        });
        currentRegs = [newReg];
      }

      const initialReg =
        currentRegs.find((r) => r.id === defaultRegulationId)?.id ??
        currentRegs[0]?.id ??
        '';
      setRegulationId(initialReg);
      setFormat('standard');
      setInitialBudget(POKEMON_AUCTION_DEFAULT_BUDGET);
      setMinBidIncrement(POKEMON_AUCTION_DEFAULT_INCREMENT);
      setAuctionDurationSeconds(POKEMON_AUCTION_DEFAULT_DURATION_SECONDS);
      setSeriesFormat('MD3');
      setTopCutSize(suggestTopCutSize(8));
      setTotalSwissRounds(suggestSwissRounds(8));
      setError('');
    } else if (isOpen && !regulationId) {
      const currentRegs = regulations.length > 0 ? regulations : useRegulationsStore.getState().regulations;
      const initialReg =
        currentRegs.find((r) => r.id === defaultRegulationId)?.id ??
        currentRegs[0]?.id ??
        '';
      if (initialReg) {
        setRegulationId(initialReg);
      }
    }
    prevIsOpenRef.current = isOpen;
  }, [isOpen, regulations, defaultRegulationId, regulationId]);

  if (!isOpen) return null;

  const selectedRegulation = effectiveRegulations.find((r) => r.id === regulationId) ?? effectiveRegulations[0] ?? null;

  const handleParticipantsCountChange = (rawCount: number) => {
    const clamped = Math.max(2, Math.min(128, Math.floor(rawCount || 2)));
    setMaxParticipants(clamped);
    setTopCutSize(suggestTopCutSize(clamped));
    setTotalSwissRounds(suggestSwissRounds(clamped));
  };

  const handleLogoFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    try {
      const compressed = await compressTournamentLogoFile(file);
      setLogoUrl(compressed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar o logo.');
    } finally {
      e.target.value = '';
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Informe um nome para o campeonato.');
      return;
    }
    if (!selectedRegulation) {
      setError('Selecione uma regulação obrigatória para o campeonato.');
      return;
    }
    if (maxParticipants < 2 || maxParticipants > 128) {
      setError('A quantidade de participantes deve ser entre 2 e 128.');
      return;
    }
    if (totalSwissRounds < 1 || totalSwissRounds > 10) {
      setError('O número de rodadas suíças deve estar entre 1 e 10.');
      return;
    }
    if (
      format === 'pokemon_auction' &&
      (!Number.isInteger(initialBudget) ||
        initialBudget < POKEMON_AUCTION_ROSTER_SIZE ||
        !Number.isInteger(minBidIncrement) ||
        minBidIncrement < 1 ||
        !Number.isInteger(auctionDurationSeconds) ||
        auctionDurationSeconds < 10 ||
        auctionDurationSeconds > 3600)
    ) {
      setError(
        'Defina saldo mínimo de 10 créditos, incremento positivo e duração entre 10 e 3600 segundos.'
      );
      return;
    }

    try {
      onSubmit({
        name: name.trim(),
        description: description.trim(),
        logoUrl,
        maxParticipants,
        regulation: selectedRegulation,
        format,
        pokemonAuctionSettings:
          format === 'pokemon_auction'
            ? {
                initialBudget,
                minBidIncrement,
                durationSeconds: auctionDurationSeconds,
              }
            : undefined,
        seriesFormat,
        topCutSize,
        totalSwissRounds,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao criar o campeonato.');
    }
  };

  const availableTopCuts: TopCutSize[] = ([2, 4, 8, 16] as TopCutSize[]).filter(
    (size) => size <= maxParticipants
  );

  return (
    <div
      className="fixed inset-0 z-50 bg-[#080A0E]/85 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-2xl h-[92vh] rounded-sm bg-[#11151B] border border-[#28313C] shadow-2xl overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="h-[2px] w-full gls-rainbow-line opacity-85 shrink-0" />
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#28313C] shrink-0">
          <div className="flex items-center gap-2.5">
            <Trophy className="w-5 h-5 text-[#38C8E8]" />
            <div>
              <span className="block font-mono text-[10px] uppercase tracking-[0.16em] text-[#38C8E8]">
                SYS / TOURNAMENT_CREATE
              </span>
              <h3 className="font-display text-lg font-bold text-[#F0F2F5]">Novo Campeonato</h3>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-sm text-[#8793A1] hover:text-[#F0F2F5] hover:bg-[#1A2029]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="min-h-0 flex-1 p-6 space-y-5 overflow-y-auto custom-scrollbar">
          {error && (
            <div className="p-3 rounded-sm bg-rose-950/70 border border-rose-800 text-xs text-rose-200">
              {error}
            </div>
          )}

          {/* Slot do Logo do Campeonato + Nome e Descrição */}
          <div className="flex flex-col sm:flex-row gap-4 items-start">
            <div className="space-y-1.5 shrink-0">
              <label className="block font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[#8793A1]">
                Logo do Campeonato
              </label>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleLogoFileSelected}
                className="hidden"
              />

              {logoUrl ? (
                <div className="relative w-28 h-28 rounded-sm bg-[#080A0E] border border-[#38C8E8]/60 overflow-hidden group">
                  <img
                    src={logoUrl}
                    alt="Logo do campeonato"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-black/65 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      title="Trocar imagem"
                      className="p-1.5 rounded-sm bg-[#1A2029] hover:bg-[#38C8E8] text-white hover:text-[#080A0E]"
                    >
                      <ImagePlus className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setLogoUrl(null)}
                      title="Remover logo"
                      className="p-1.5 rounded-sm bg-[#1A2029] hover:bg-rose-600 text-white"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-28 h-28 rounded-sm border border-dashed border-[#28313C] hover:border-[#38C8E8] bg-[#080A0E] flex flex-col items-center justify-center gap-1.5 text-[#8793A1] hover:text-[#38C8E8] transition-colors p-2 text-center"
                >
                  <ImagePlus className="w-6 h-6" />
                  <span className="text-[11px] font-semibold leading-tight">
                    Adicionar Logo
                  </span>
                </button>
              )}
            </div>

            <div className="flex-1 w-full space-y-3">
              <div>
                <label className="block font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[#8793A1] mb-1.5">
                  Nome do Campeonato *
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ex.: Copa Liga Paldea — Temporada 1"
                  className="w-full px-3.5 py-2.5 rounded-sm bg-[#080A0E] border border-[#28313C] text-sm text-[#F0F2F5] placeholder:text-[#8793A1]/60 focus:outline-none focus:border-[#38C8E8]"
                />
              </div>

              <div>
                <label className="block font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[#8793A1] mb-1.5">
                  Descrição / Regras Gerais (Opcional)
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Informe horários, canal de comunicação ou observações para os treinadores..."
                  className="w-full px-3.5 py-2 rounded-sm bg-[#080A0E] border border-[#28313C] text-sm text-[#F0F2F5] placeholder:text-[#8793A1]/60 focus:outline-none focus:border-[#38C8E8]"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="block font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[#8793A1] mb-1.5">
              Estilo do Campeonato
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {([
                ['standard', 'Tradicional', 'Inscrição e envio de equipe antes das partidas.'],
                ['snake_draft', 'Draft Snake simultâneo', 'Cada participante envia um pick por rodada.'],
                ['pokemon_auction', 'Leilão Pokémon', 'Cada participante indica um Pokémon e disputa os lotes por lances.'],
              ] as const).map(([value, title, description]) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setFormat(value)}
                  aria-pressed={format === value}
                  className={`rounded-sm border p-3 text-left transition-colors ${
                    format === value
                      ? 'border-[#38C8E8] bg-[#38C8E8]/10 text-[#F0F2F5]'
                      : 'border-[#28313C] bg-[#080A0E] text-[#8793A1] hover:border-[#38C8E8]/40'
                  }`}
                >
                  <span className="block text-xs font-bold text-[#F0F2F5]">{title}</span>
                  <span className="mt-1 block text-[11px] text-[#8793A1]">{description}</span>
                </button>
              ))}
            </div>
          </div>

          {format === 'pokemon_auction' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-sm border border-amber-700/40 bg-amber-950/15 p-4">
              <label className="space-y-1.5">
                <span className="block text-xs font-semibold text-[#F0F2F5]">Saldo por participante</span>
                <input
                  type="number"
                  min={POKEMON_AUCTION_ROSTER_SIZE}
                  step={1}
                  value={initialBudget}
                  onChange={(event) => setInitialBudget(Number(event.target.value))}
                  className="w-full rounded-sm border border-[#28313C] bg-[#080A0E] px-3 py-2 text-sm font-mono tabular-nums text-[#F0F2F5]"
                />
              </label>
              <label className="space-y-1.5">
                <span className="block text-xs font-semibold text-[#F0F2F5]">Incremento mínimo</span>
                <input
                  type="number"
                  min={1}
                  step={1}
                  value={minBidIncrement}
                  onChange={(event) => setMinBidIncrement(Number(event.target.value))}
                  className="w-full rounded-sm border border-[#28313C] bg-[#080A0E] px-3 py-2 text-sm font-mono tabular-nums text-[#F0F2F5]"
                />
              </label>
              <label className="space-y-1.5">
                <span className="block text-xs font-semibold text-[#F0F2F5]">Duração (segundos)</span>
                <input
                  type="number"
                  min={10}
                  max={3600}
                  step={1}
                  value={auctionDurationSeconds}
                  onChange={(event) => setAuctionDurationSeconds(Number(event.target.value))}
                  className="w-full rounded-sm border border-[#28313C] bg-[#080A0E] px-3 py-2 text-sm font-mono tabular-nums text-[#F0F2F5]"
                />
              </label>
              <p className="sm:col-span-3 text-[11px] text-[#8793A1]">
                Cada indicação começa com o lance do participante que a propôs. Cada treinador
                recebe {initialBudget} créditos e precisa completar um elenco de 10 Pokémon.
              </p>
            </div>
          )}

          {/* Regulação Vinculada */}
          <div>
            <label className="block font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[#8793A1] mb-1.5">
              Regulação Vinculada (Obrigatória) *
            </label>
            {effectiveRegulations.length === 0 ? (
              <div className="p-3.5 rounded-sm bg-amber-950/40 border border-amber-700/70 text-xs text-amber-200 space-y-2">
                <p>Você ainda não possui regulações cadastradas para vincular ao campeonato.</p>
                <Link
                  to="/regulacoes"
                  onClick={onClose}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm bg-amber-600 hover:bg-amber-500 font-semibold text-white"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Criar Regulação Primeiro</span>
                </Link>
              </div>
            ) : (
              <>
                <select
                  value={regulationId}
                  onChange={(e) => setRegulationId(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-sm bg-[#080A0E] border border-[#28313C] text-sm text-[#F0F2F5] focus:outline-none focus:border-[#38C8E8]"
                >
                  {effectiveRegulations.map((reg) => (
                    <option key={reg.id} value={reg.id}>
                      {reg.name} ({reg.battleFormat.toUpperCase()} • {getVersionLabel(reg.versionGroup)})
                    </option>
                  ))}
                </select>
                <p className="mt-1.5 text-[11px] text-[#8793A1] flex items-center gap-1.5">
                  <Info className="w-3.5 h-3.5 text-[#38C8E8] shrink-0" />
                  <span>
                    Uma cópia congelada (snapshot) desta regulação será salva no torneio para validar automaticamente todas as equipes inscritas.
                  </span>
                </p>
              </>
            )}
          </div>

          {/* Quantidade de Pessoas no Campeonato -> Gera Chaveamento & Rodadas Automaticamente */}
          <div className="rounded-sm bg-[#080A0E] border border-[#28313C] p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <label className="flex items-center gap-1.5 font-mono text-[11px] font-bold uppercase tracking-[0.1em] text-[#38C8E8]">
                <Users className="w-4 h-4" />
                <span>Quantidade de Pessoas no Campeonato *</span>
              </label>

              <div className="flex flex-wrap items-center gap-1.5">
                {QUICK_PLAYER_COUNTS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => handleParticipantsCountChange(preset)}
                    className={`px-2.5 py-1 rounded-sm font-mono text-xs font-bold transition-colors ${
                      maxParticipants === preset
                        ? 'bg-[#38C8E8] text-[#080A0E]'
                        : 'bg-[#11151B] text-[#8793A1] hover:text-[#F0F2F5] border border-[#28313C]'
                    }`}
                  >
                    {preset} jog.
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-center">
              <div>
                <span className="block font-mono text-[10px] font-semibold uppercase text-[#8793A1] mb-1">
                  Número de Vagas (2–128)
                </span>
                <input
                  type="number"
                  min={2}
                  max={128}
                  value={maxParticipants}
                  onChange={(e) => handleParticipantsCountChange(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-sm bg-[#11151B] border border-[#28313C] text-sm font-mono font-bold tabular-nums text-[#F0F2F5] focus:outline-none focus:border-[#38C8E8]"
                />
              </div>

              <div>
                <span className="block font-mono text-[10px] font-semibold uppercase text-[#8793A1] mb-1">
                  Eliminatórias Finais (automático)
                </span>
                <select
                  value={topCutSize}
                  onChange={(e) => setTopCutSize(Number(e.target.value) as TopCutSize)}
                  className="w-full px-3 py-2 rounded-sm bg-[#11151B] border border-[#28313C] text-xs font-bold text-amber-300 focus:outline-none focus:border-[#38C8E8]"
                >
                  {availableTopCuts.map((size) => (
                    <option key={size} value={size}>
                      {size === 2 ? 'Final direta (2 participantes)' : `Eliminatórias (${size} participantes)`}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <span className="block font-mono text-[10px] font-semibold uppercase text-[#8793A1] mb-1">
                  Rodadas Suíças (automático)
                </span>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={totalSwissRounds}
                  onChange={(e) =>
                    setTotalSwissRounds(Math.max(1, Math.min(10, Number(e.target.value) || 1)))
                  }
                  className="w-full px-3 py-2 rounded-sm bg-[#11151B] border border-[#28313C] text-sm font-mono font-bold tabular-nums text-[#F0F2F5] focus:outline-none focus:border-[#38C8E8]"
                />
              </div>
            </div>

            <p className="text-[11px] text-[#8793A1] flex items-center gap-1.5">
              <GitBranch className="w-3.5 h-3.5 text-[#38C8E8] shrink-0" />
              <span>
                Para <strong className="text-[#F0F2F5]">{maxParticipants} participantes</strong>: estrutura gerada com{' '}
                <strong className="text-[#F0F2F5]">{totalSwissRounds} rodada(s) suíça(s)</strong> + eliminatórias finais{' '}
                <strong className="text-amber-300">
                  {topCutSize === 2 ? 'Final direta (2 participantes)' : `${topCutSize} participantes`}
                </strong>
                .
              </span>
            </p>
          </div>

          {/* Formato da Série */}
          <div>
            <label className="block font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[#8793A1] mb-1.5">
              Formato da Série
            </label>
            <div className="grid grid-cols-2 gap-2.5">
              {(['MD1', 'MD3'] as SeriesFormat[]).map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => setSeriesFormat(fmt)}
                  className={`py-2.5 px-3 rounded-sm border text-xs font-mono font-bold transition-colors ${
                    seriesFormat === fmt
                      ? 'bg-[#38C8E8]/15 border-[#38C8E8] text-[#38C8E8]'
                      : 'bg-[#080A0E] border-[#28313C] text-[#8793A1] hover:border-[#38C8E8]/40'
                  }`}
                >
                  {fmt === 'MD1' ? 'MD1 (Jogo Único)' : 'MD3 (Melhor de 3)'}
                </button>
              ))}
            </div>
          </div>

          {error && (
            <div className="p-3 rounded-sm bg-rose-950/70 border border-rose-800 text-xs text-rose-200 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="pt-3 border-t border-[#28313C] flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-sm bg-[#1A2029] hover:bg-[#28313C] border border-[#28313C] text-xs font-semibold text-[#F0F2F5]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={effectiveRegulations.length === 0}
              className="px-5 py-2 rounded-sm bg-[#38C8E8] hover:bg-[#5CD4EE] disabled:opacity-50 text-xs font-mono font-bold uppercase tracking-wider text-[#080A0E]"
            >
              Criar Campeonato e Gerar Convite
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

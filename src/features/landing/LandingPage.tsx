import React, { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  LogIn,
  Swords,
  UserPlus,
} from 'lucide-react';
import { useAuthStore } from '../../store/useAuthStore';
import { useToastStore } from '../../store/useToastStore';
import {
  GlsBrandMark,
  GlsCornerTicks,
  GlsGlyphCalculator,
  GlsGlyphRegulations,
  GlsGlyphSpeed,
  GlsGlyphSynergy,
  GlsGlyphSystem,
  GlsGlyphTeams,
  GlsGlyphTournaments,
  GlsHudDivider,
} from '../../components/gls';

interface LandingPageProps {
  allowAuthenticatedView?: boolean;
}

const CORE_MODULES = [
  {
    code: 'MOD / 01',
    Glyph: GlsGlyphRegulations,
    badge: 'Regras & Formatos',
    title: 'Regulações Customizáveis',
    description:
      'Crie formatos VGC, Smogon ou ligas próprias com whitelist, banlist, limite de geração e importação/exportação em JSON.',
  },
  {
    code: 'MOD / 02',
    Glyph: GlsGlyphTeams,
    badge: 'Showdown & OTS',
    title: 'Team Builder Competitivo',
    description:
      'Configure EVs, IVs, Nature, itens e golpes com validação automática contra a regulation e exportação PokePaste / Open Team Sheet.',
  },
  {
    code: 'MOD / 03',
    Glyph: GlsGlyphCalculator,
    badge: '16 Rolls & KO %',
    title: 'Calculadora de Dano Integrada',
    description:
      'Simule dano ofensivo e defensivo direto contra os Pokémon permitidos da sua regulation, com clima, terreno, screens e estágios.',
  },
  {
    code: 'MOD / 04',
    Glyph: GlsGlyphSpeed,
    badge: 'Speed Control',
    title: 'Comparação de Velocidade',
    description:
      'Compare a velocidade real da sua equipe contra todo o elenco permitido da regulation sob Tailwind, Trick Room, Scarf e boosts.',
  },
  {
    code: 'MOD / 05',
    Glyph: GlsGlyphTournaments,
    badge: 'Draft & Leilão',
    title: 'Ligas com Snake Draft & Leilão',
    description:
      'Organize temporadas completas com sala de lances por orçamento, draft em serpentina, rodadas suíças e chaveamento Top Cut.',
  },
  {
    code: 'MOD / 06',
    Glyph: GlsGlyphSynergy,
    badge: 'Sinergia & Cobertura',
    title: 'Matriz Defensiva e Ofensiva',
    description:
      'Identifique fraquezas compartilhadas (2x/4x), imunidades da equipe e cobertura super efetiva dos golpes antes de entrar no torneio.',
  },
];

export const LandingPage: React.FC<LandingPageProps> = ({
  allowAuthenticatedView = false,
}) => {
  const { session, login } = useAuthStore();
  const pushToast = useToastStore((s) => s.pushToast);
  const navigate = useNavigate();
  const [isEnteringDemo, setIsEnteringDemo] = useState(false);

  if (session && !allowAuthenticatedView) {
    return <Navigate to="/regulacoes" replace />;
  }

  const handleDemoAccess = async () => {
    if (session) {
      navigate('/regulacoes');
      return;
    }
    setIsEnteringDemo(true);
    const result = await login('treinador', '1234', true);
    setIsEnteringDemo(false);

    if (result.ok) {
      pushToast({
        variant: 'success',
        title: 'Sessão de demonstração iniciada',
        description: 'Você entrou como treinador. Explore regulações, equipes e torneios!',
      });
      navigate('/regulacoes');
    } else {
      navigate('/login');
    }
  };

  return (
    <div className="min-h-screen bg-[#080A0E] text-[#F0F2F5] flex flex-col arena-grid-bg relative overflow-x-hidden">
      {/* Subtle architectural isometric wireframe backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 h-[680px] opacity-[0.18] bg-no-repeat bg-right-top bg-contain mix-blend-screen"
        style={{
          backgroundImage: "url('/assets/aistudio/image_9047d3c2.png')",
          maskImage: 'linear-gradient(to bottom, rgba(0,0,0,0.9) 25%, transparent 100%)',
          WebkitMaskImage: 'linear-gradient(to bottom, rgba(0,0,0,0.9) 25%, transparent 100%)',
        }}
      />

      <header className="sticky top-0 z-30 border-b border-[#28313C] bg-[#080A0E]/92 backdrop-blur-md">
        <span className="block h-[2px] w-full gls-rainbow-line opacity-85" />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <Link to="/" className="group focus-visible:outline-none">
            <GlsBrandMark size="md" showText subtitle="Gerenciador de Ligas Simplificado" />
          </Link>

          <div className="flex items-center gap-2.5">
            {session ? (
              <Link
                to="/regulacoes"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-sm bg-[#38C8E8] hover:bg-[#5cd4ef] text-xs sm:text-sm font-semibold text-[#080A0E] transition-colors"
              >
                <span>Ir para o Painel ({session.username})</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-sm bg-[#11151B] hover:bg-[#1A2029] border border-[#28313C] hover:border-[#38C8E8]/60 text-xs sm:text-sm font-medium text-[#F0F2F5] transition-colors"
                >
                  <LogIn className="w-4 h-4 text-[#38C8E8]" />
                  <span>Entrar</span>
                </Link>
                <Link
                  to="/login?mode=register"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-sm bg-[#38C8E8] hover:bg-[#5cd4ef] text-xs sm:text-sm font-semibold text-[#080A0E] transition-colors"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>Criar Conta</span>
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="relative z-10 flex-1">
        <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-12 pb-16 lg:pt-20 lg:pb-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            <div className="lg:col-span-7 space-y-6 animate-gls-fade">
              <div className="inline-flex items-center gap-3 px-3 py-1.5 rounded-sm bg-[#11151B] border border-[#28313C] font-mono text-[11px] uppercase tracking-[0.14em] text-[#8793A1]">
                <GlsGlyphSystem className="w-3.5 h-3.5 text-[#38C8E8]" />
                <span className="text-[#F0F2F5]">GLS / 001</span>
                <span className="text-[#28313C]">|</span>
                <span className="text-[#38C8E8]">SEASON / 026</span>
                <span className="hidden sm:inline text-[#28313C]">|</span>
                <span className="hidden sm:inline text-emerald-400">SYSTEM / ACTIVE</span>
              </div>

              <h1 className="font-display text-3xl sm:text-5xl lg:text-[54px] font-bold text-[#F0F2F5] tracking-tight leading-[1.08]">
                Organize campeonatos e valide equipes{' '}
                <span className="text-[#38C8E8]">sem planilhas manuais.</span>
              </h1>

              <p className="text-sm sm:text-base text-[#8793A1] leading-relaxed max-w-2xl">
                Do <strong className="text-[#F0F2F5] font-medium">Team Builder com PokePaste e Open Team Sheet</strong> até{' '}
                <strong className="text-[#F0F2F5] font-medium">Snake Draft, Leilão de Pokémon, Rodadas Suíças e Calculadora de Dano</strong>{' '}
                integrada à sua regulation — tudo em um único sistema competitivo.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => void handleDemoAccess()}
                  disabled={isEnteringDemo}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-sm bg-[#38C8E8] hover:bg-[#5cd4ef] disabled:opacity-60 text-sm font-semibold text-[#080A0E] transition-colors"
                >
                  <Swords className="w-4 h-4" />
                  <span>
                    {isEnteringDemo ? 'Abrindo ambiente...' : 'Testar Agora (Conta Demo)'}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </button>

                <Link
                  to="/login?mode=register"
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-sm bg-[#11151B] hover:bg-[#1A2029] border border-[#28313C] hover:border-[#38C8E8]/60 text-sm font-medium text-[#F0F2F5] transition-colors"
                >
                  <UserPlus className="w-4 h-4 text-[#38C8E8]" />
                  <span>Criar Conta Gratuita</span>
                </Link>
              </div>

              <div className="grid grid-cols-3 gap-4 pt-5 border-t border-[#28313C] max-w-xl">
                <div>
                  <div className="font-mono text-xl sm:text-2xl font-bold text-[#F0F2F5] tabular-nums">
                    100%
                  </div>
                  <div className="text-[11px] text-[#8793A1] mt-0.5">
                    Compatível com PokePaste & OTS
                  </div>
                </div>
                <div>
                  <div className="font-mono text-xl sm:text-2xl font-bold text-[#38C8E8] tabular-nums">
                    03 MODOS
                  </div>
                  <div className="text-[11px] text-[#8793A1] mt-0.5">
                    Padrão, Snake Draft e Leilão
                  </div>
                </div>
                <div>
                  <div className="font-mono text-xl sm:text-2xl font-bold text-[#F0F2F5] tabular-nums">
                    16 ROLLS
                  </div>
                  <div className="text-[11px] text-[#8793A1] mt-0.5">
                    Cálculo de dano por regulation
                  </div>
                </div>
              </div>
            </div>

            <div className="lg:col-span-5">
              <div className="relative gls-panel p-5 space-y-4 shadow-arena-glow">
                <GlsCornerTicks active />
                <div className="flex items-center justify-between border-b border-[#28313C] pb-3">
                  <div className="flex items-center gap-2.5">
                    <span className="w-2 h-2 rotate-45 bg-[#38C8E8]" />
                    <span className="font-mono text-xs text-[#8793A1] tracking-wide">
                      liga-temporada-2026.gls
                    </span>
                  </div>
                  <span className="px-2 py-0.5 rounded-sm bg-[#080A0E] border border-emerald-500/40 font-mono text-[10px] font-semibold uppercase tracking-wider text-emerald-400">
                    Validação Ativa
                  </span>
                </div>

                <div className="space-y-2.5">
                  <div className="gls-card p-3.5 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-sm bg-[#080A0E] border border-[#28313C] flex items-center justify-center shrink-0">
                        <GlsGlyphTeams className="w-4 h-4 text-[#38C8E8]" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[#F0F2F5]">
                          Snake Draft & Leilão de Elenco
                        </div>
                        <div className="text-[11px] text-[#8793A1]">
                          Orçamento automático e exclusividade por treinador
                        </div>
                      </div>
                    </div>
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  </div>

                  <div className="gls-card p-3.5 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-sm bg-[#080A0E] border border-[#28313C] flex items-center justify-center shrink-0">
                        <GlsGlyphCalculator className="w-4 h-4 text-[#38C8E8]" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[#F0F2F5]">
                          Calculadora de Dano na Regulation
                        </div>
                        <div className="text-[11px] text-[#8793A1] font-mono tabular-nums">
                          186–220 PS (92.0% – 108.9%) • 56.3% OHKO
                        </div>
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded-sm bg-rose-950/80 text-rose-300 border border-rose-700/60 font-mono text-[10px] font-semibold">
                      OHKO
                    </span>
                  </div>

                  <div className="gls-card p-3.5 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-sm bg-[#080A0E] border border-[#28313C] flex items-center justify-center shrink-0">
                        <GlsGlyphTournaments className="w-4 h-4 text-[#38C8E8]" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[#F0F2F5]">
                          Rodadas Suíças + Top Cut
                        </div>
                        <div className="text-[11px] text-[#8793A1]">
                          Pareamento, critérios de desempate e revelação de OTS
                        </div>
                      </div>
                    </div>
                    <span className="font-mono text-xs font-bold text-[#38C8E8] tabular-nums">
                      3-0
                    </span>
                  </div>
                </div>

                <div className="h-[1.5px] w-full gls-rainbow-line opacity-70" />
              </div>
            </div>
          </div>
        </section>

        <section className="max-w-7xl mx-auto px-4 sm:px-6 pb-20 space-y-10">
          <div className="space-y-4">
            <GlsHudDivider label="ARQUITETURA DO SISTEMA // GLS" />
            <div className="max-w-2xl space-y-2">
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#F0F2F5]">
                Tudo que jogadores e organizadores precisam
              </h2>
              <p className="text-xs sm:text-sm text-[#8793A1]">
                Cada módulo conversa com a regulation escolhida para evitar equipes ilegais e acelerar a preparação.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {CORE_MODULES.map((mod) => {
              const Glyph = mod.Glyph;
              return (
                <div
                  key={mod.title}
                  className="relative gls-panel p-5 space-y-3.5 hover:border-[#38C8E8]/55 transition-colors flex flex-col justify-between"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#28313C]">
                      <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-sm bg-[#080A0E] border border-[#28313C] flex items-center justify-center text-[#38C8E8]">
                          <Glyph className="w-4 h-4" />
                        </div>
                        <span className="font-mono text-[10px] tracking-[0.14em] text-[#8793A1]">
                          {mod.code}
                        </span>
                      </div>
                      <span className="font-mono text-[10px] uppercase tracking-wider text-[#38C8E8] bg-[#080A0E] px-2 py-0.5 rounded-sm border border-[#28313C]">
                        {mod.badge}
                      </span>
                    </div>

                    <h3 className="font-display text-base font-bold text-[#F0F2F5]">
                      {mod.title}
                    </h3>
                    <p className="text-xs text-[#8793A1] leading-relaxed">
                      {mod.description}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </main>

      <footer className="relative z-10 border-t border-[#28313C] bg-[#080A0E] py-6 px-4 sm:px-6">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 text-[11px] text-[#8793A1]">
          <div className="flex items-center gap-2.5 font-mono text-[#F0F2F5]">
            <img
              src="/assets/aistudio/Logo_GLS_com_arco_arco-_ris_futurista_1__81374b33.png"
              alt="GLS"
              className="h-6 w-auto object-contain"
            />
            <span className="inline-block w-6 h-[2px] gls-rainbow-line" />
            <span>GLS — Gerenciador de Ligas Simplificado</span>
          </div>
          <p className="text-center sm:text-right">
            Ferramenta independente de gestão de torneios. Pokémon e seus nomes são marcas registradas da Nintendo, Creatures Inc. e GAME FREAK.
          </p>
        </div>
      </footer>
    </div>
  );
};

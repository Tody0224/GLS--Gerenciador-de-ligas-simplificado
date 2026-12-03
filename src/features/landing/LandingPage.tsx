import React, { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Calculator,
  CheckCircle2,
  FileSpreadsheet,
  Gauge,
  Gavel,
  LogIn,
  Repeat,
  ShieldCheck,
  Sparkles,
  Swords,
  Trophy,
  UserPlus,
  Users,
} from 'lucide-react';
import { useAuthStore } from '../../store/useAuthStore';
import { useToastStore } from '../../store/useToastStore';

interface LandingPageProps {
  allowAuthenticatedView?: boolean;
}

const CORE_MODULES = [
  {
    icon: ShieldCheck,
    badge: 'Regras & Formatos',
    title: 'Regulações Customizáveis',
    description:
      'Crie formatos VGC, Smogon ou ligas próprias com whitelist, banlist, limite de geração e importação/exportação em JSON.',
    accent: 'text-indigo-400 bg-indigo-500/10 border-indigo-500/30',
  },
  {
    icon: Users,
    badge: 'Showdown & OTS',
    title: 'Team Builder Competitivo',
    description:
      'Configure EVs, IVs, Nature, itens e golpes com validação automática contra a regulation e exportação PokePaste / Open Team Sheet.',
    accent: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/30',
  },
  {
    icon: Calculator,
    badge: '16 Rolls & KO %',
    title: 'Calculadora de Dano Integrada',
    description:
      'Simule dano ofensivo e defensivo direto contra os Pokémon permitidos da sua regulation, com clima, terreno, screens e estágios.',
    accent: 'text-rose-400 bg-rose-500/10 border-rose-500/30',
  },
  {
    icon: Gauge,
    badge: 'Speed Control',
    title: 'Comparação de Velocidade',
    description:
      'Compare a velocidade real da sua equipe contra todo o elenco permitido da regulation sob Tailwind, Trick Room, Scarf e boosts.',
    accent: 'text-amber-400 bg-amber-500/10 border-amber-500/30',
  },
  {
    icon: Gavel,
    badge: 'Draft & Leilão',
    title: 'Ligas com Snake Draft & Leilão',
    description:
      'Organize temporadas completas com sala de lances por orçamento, draft em serpentina, rodadas suíças e chaveamento Top Cut.',
    accent: 'text-sky-400 bg-sky-500/10 border-sky-500/30',
  },
  {
    icon: FileSpreadsheet,
    badge: 'Sinergia & Cobertura',
    title: 'Matriz Defensiva e Ofensiva',
    description:
      'Identifique fraquezas compartilhadas (2x/4x), imunidades da equipe e cobertura super efetiva dos golpes antes de entrar no torneio.',
    accent: 'text-purple-400 bg-purple-500/10 border-purple-500/30',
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
    <div className="min-h-screen bg-[#060913] text-slate-100 flex flex-col arena-grid-bg">
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#060913]/85 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-3 group">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-500 to-indigo-700 flex items-center justify-center font-display font-extrabold text-white shadow-lg shadow-indigo-600/30 group-hover:scale-105 transition-transform">
              GLS
            </div>
            <div>
              <div className="font-display font-extrabold text-base tracking-tight text-white leading-none">
                GLS
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">
                Gerenciador de Ligas Simplificado
              </div>
            </div>
          </Link>

          <div className="flex items-center gap-2.5">
            {session ? (
              <Link
                to="/regulacoes"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs sm:text-sm font-bold text-white shadow-lg shadow-indigo-600/25 transition-colors"
              >
                <span>Ir para o Painel ({session.username})</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-slate-700/80 text-xs sm:text-sm font-semibold text-slate-200 transition-colors"
                >
                  <LogIn className="w-4 h-4 text-indigo-400" />
                  <span>Entrar</span>
                </Link>
                <Link
                  to="/login?mode=register"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs sm:text-sm font-bold text-white shadow-lg shadow-indigo-600/25 transition-colors"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>Criar Conta</span>
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1">
        <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-12 pb-16 lg:pt-20 lg:pb-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            <div className="lg:col-span-7 space-y-6">
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-indigo-950/80 border border-indigo-500/30 text-xs font-semibold text-indigo-200">
                <Sparkles className="w-3.5 h-3.5 text-indigo-400" />
                <span>Plataforma completa para Ligas, Drafts e Torneios Competitivos</span>
              </div>

              <h1 className="font-display text-3xl sm:text-5xl lg:text-[52px] font-extrabold text-white tracking-tight leading-[1.1]">
                Organize campeonatos e valide equipes{' '}
                <span className="bg-gradient-to-r from-indigo-400 via-sky-400 to-emerald-400 bg-clip-text text-transparent">
                  sem planilhas manuais.
                </span>
              </h1>

              <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-2xl">
                Do <strong>Team Builder com PokePaste e Open Team Sheet</strong> até{' '}
                <strong>Snake Draft, Leilão de Pokémon, Rodadas Suíças e Calculadora de Dano</strong>{' '}
                integrada à sua regulation — tudo em um só lugar.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => void handleDemoAccess()}
                  disabled={isEnteringDemo}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-sm font-bold text-white shadow-xl shadow-indigo-600/30 transition-all"
                >
                  <Swords className="w-4 h-4" />
                  <span>
                    {isEnteringDemo ? 'Abrindo ambiente...' : 'Testar Agora (Conta Demo)'}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </button>

                <Link
                  to="/login?mode=register"
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#0B1120] hover:bg-slate-900 border border-slate-700 text-sm font-semibold text-slate-200 transition-colors"
                >
                  <UserPlus className="w-4 h-4 text-emerald-400" />
                  <span>Criar Conta Gratuita</span>
                </Link>
              </div>

              <div className="grid grid-cols-3 gap-4 pt-4 border-t border-slate-800/80 max-w-xl">
                <div>
                  <div className="font-display text-xl sm:text-2xl font-extrabold text-white tabular-nums">
                    100%
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Compatível com PokePaste & OTS
                  </div>
                </div>
                <div>
                  <div className="font-display text-xl sm:text-2xl font-extrabold text-emerald-400 tabular-nums">
                    3 Modos
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Padrão, Snake Draft e Leilão
                  </div>
                </div>
                <div>
                  <div className="font-display text-xl sm:text-2xl font-extrabold text-indigo-400 tabular-nums">
                    16 Rolls
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Cálculo de dano por regulation
                  </div>
                </div>
              </div>
            </div>

            <div className="lg:col-span-5">
              <div className="gls-panel p-5 space-y-4 shadow-arena-glow border-indigo-500/25">
                <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
                    <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                    <span className="ml-2 text-xs font-mono text-slate-400">
                      liga-temporada-2026.gls
                    </span>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-950/90 border border-emerald-700/60 text-[10px] font-bold text-emerald-300">
                    Validação Ativa
                  </span>
                </div>

                <div className="space-y-2.5">
                  <div className="gls-card p-3 flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-lg bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center">
                        <Repeat className="w-4 h-4 text-indigo-400" />
                      </div>
                      <div>
                        <div className="text-xs font-bold text-white">
                          Snake Draft & Leilão de Elenco
                        </div>
                        <div className="text-[11px] text-slate-400">
                          Orçamento automático e exclusividade por treinador
                        </div>
                      </div>
                    </div>
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  </div>

                  <div className="gls-card p-3 flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-lg bg-rose-500/15 border border-rose-500/30 flex items-center justify-center">
                        <Calculator className="w-4 h-4 text-rose-400" />
                      </div>
                      <div>
                        <div className="text-xs font-bold text-white">
                          Calculadora de Dano na Regulation
                        </div>
                        <div className="text-[11px] text-slate-400 font-mono tabular-nums">
                          186–220 PS (92.0% – 108.9%) • 56.3% OHKO
                        </div>
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded bg-rose-950 text-rose-300 border border-rose-700/60 text-[10px] font-bold">
                      OHKO
                    </span>
                  </div>

                  <div className="gls-card p-3 flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-lg bg-amber-500/15 border border-amber-500/30 flex items-center justify-center">
                        <Trophy className="w-4 h-4 text-amber-400" />
                      </div>
                      <div>
                        <div className="text-xs font-bold text-white">
                          Rodadas Suíças + Top Cut
                        </div>
                        <div className="text-[11px] text-slate-400">
                          Pareamento, critérios de desempate e revelação de OTS
                        </div>
                      </div>
                    </div>
                    <span className="text-[11px] font-mono font-bold text-amber-300 tabular-nums">
                      3-0
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="max-w-7xl mx-auto px-4 sm:px-6 pb-20">
          <div className="text-center max-w-2xl mx-auto mb-10 space-y-2">
            <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-white">
              Tudo que jogadores e organizadores precisam
            </h2>
            <p className="text-xs sm:text-sm text-slate-400">
              Cada módulo conversa com a regulation escolhida para evitar equipes ilegais e acelerar a preparação.
            </p>
          </div>

          <div className="flex flex-wrap justify-center gap-5">
            {CORE_MODULES.map((mod) => {
              const Icon = mod.icon;
              return (
                <div
                  key={mod.title}
                  className="w-full md:w-[calc(50%-0.75rem)] lg:w-[calc(33.333%-1rem)] max-w-sm gls-panel p-5 space-y-3 hover:border-slate-700 transition-colors"
                >
                  <div className="flex items-center justify-between">
                    <div
                      className={`w-10 h-10 rounded-xl border flex items-center justify-center ${mod.accent}`}
                    >
                      <Icon className="w-5 h-5" />
                    </div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 bg-slate-900 px-2.5 py-1 rounded-full border border-slate-800">
                      {mod.badge}
                    </span>
                  </div>
                  <h3 className="font-display text-base font-bold text-white">{mod.title}</h3>
                  <p className="text-xs text-slate-400 leading-relaxed">{mod.description}</p>
                </div>
              );
            })}
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-800/80 bg-[#060913] py-6 px-4 sm:px-6">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 text-[11px] text-slate-500">
          <div className="font-semibold text-slate-400">
            GLS — Gerenciador de Ligas Simplificado
          </div>
          <p className="text-center sm:text-right">
            Ferramenta independente de gestão de torneios. Pokémon e seus nomes são marcas registradas da Nintendo, Creatures Inc. e GAME FREAK.
          </p>
        </div>
      </footer>
    </div>
  );
};

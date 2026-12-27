import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Radio,
  Sparkles,
  Target,
  MessageSquare,
  Trophy,
  Bot,
  ArrowRight,
  Zap,
  ShieldCheck,
  Activity,
} from 'lucide-react';
import { matchApi } from '../services/api';
import { getTeamColors } from '../utils/format';

const FEATURES = [
  {
    icon: Radio,
    title: 'Real-Time Scoreboard',
    desc: 'Sub-second WebSocket updates with strict sequence ordering and automatic replay on reconnect.',
  },
  {
    icon: Sparkles,
    title: 'AI Commentary',
    desc: 'Crisp, asynchronous ball-by-ball commentary powered by Gemini without ever delaying live scores.',
  },
  {
    icon: Target,
    title: 'Smart Predictions',
    desc: 'Predict upcoming overs (0–5, 6–10, 11+). Automatic lockouts and instant backend scoring.',
  },
  {
    icon: MessageSquare,
    title: 'Fan Community',
    desc: 'Real-time match chat protected by database-backed rate limits and AI content moderation.',
  },
  {
    icon: Trophy,
    title: 'Live Leaderboard',
    desc: 'Compete globally with accuracy percentages, top-three podium, and instant rank updates.',
  },
  {
    icon: Bot,
    title: 'Ask the Match AI',
    desc: 'Natural-language Q&A grounded strictly in verified PostgreSQL match statistics.',
  },
];

export const LandingPage = () => {
  const [featured, setFeatured] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const res = await matchApi.list();
        if (!active) return;
        const demo = (res.matches || []).find((m) => m.id === 'demo') || res.matches?.[0] || null;
        setFeatured(demo);
      } catch {
        // Leave null if backend offline
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    const timer = setInterval(load, 6000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  const teamAColors = getTeamColors(featured?.teamA || 'India');
  const teamBColors = getTeamColors(featured?.teamB || 'Australia');

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
      {/* Hero Section */}
      <section className="relative py-16 sm:py-24 lg:py-28">
        <div className="grid items-center gap-12 lg:grid-cols-12">
          <div className="lg:col-span-7 space-y-7">
            <div className="inline-flex items-center gap-2 rounded-full border border-live-500/30 bg-live-500/10 px-3.5 py-1.5 text-xs font-semibold text-live-400">
              <span className="kb-live-dot" />
              Always-Live Match Centre · Every 3 Seconds
            </div>

            <h1 className="font-display text-4xl font-bold leading-[1.08] tracking-tight text-white sm:text-5xl lg:text-6xl">
              CRICKET NEVER STOPS.{' '}
              <span className="bg-gradient-to-r from-live-400 via-emerald-300 to-sky-400 bg-clip-text text-transparent">
                NEITHER DO WE.
              </span>
            </h1>

            <p className="max-w-xl text-base leading-relaxed text-slate-300 sm:text-lg">
              Experience every delivery in real time with AI-powered commentary, match predictions
              and live fan interactions.
            </p>

            <div className="flex flex-wrap gap-3.5">
              <Link to="/match/demo" className="kb-btn-primary px-6 py-3 text-base shadow-glow">
                <Radio className="h-4 w-4" />
                Watch Live Match
              </Link>
              <a href="#features" className="kb-btn-secondary px-6 py-3 text-base">
                Explore Features
                <ArrowRight className="h-4 w-4" />
              </a>
            </div>

            <div className="flex flex-wrap items-center gap-6 pt-2 text-xs text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <Zap className="h-3.5 w-3.5 text-live-400" /> Ordered WebSocket Replay
              </span>
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5 text-live-400" /> AI-Moderated Chat
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Activity className="h-3.5 w-3.5 text-live-400" /> PostgreSQL Verified Stats
              </span>
            </div>
          </div>

          {/* Featured Live Match Card */}
          <div className="lg:col-span-5">
            <div className="kb-card relative overflow-hidden p-6 sm:p-7">
              <div className="absolute -right-12 -top-12 h-40 w-40 rounded-full bg-live-500/10 blur-3xl" />

              <div className="flex items-center justify-between gap-2 mb-6">
                <span className="inline-flex items-center gap-2 rounded-full border border-live-500/40 bg-live-500/15 px-3 py-1 text-xs font-bold uppercase tracking-wider text-live-400">
                  <span className="kb-live-dot" />
                  {featured?.status === 'completed' ? 'Completed' : 'Live Now'}
                </span>
                <span className="text-xs font-mono text-slate-400">
                  {featured?.format || 'T20'} · Match ID: {featured?.id || 'demo'}
                </span>
              </div>

              {loading ? (
                <div className="space-y-4 py-4">
                  <div className="h-14 rounded-xl bg-navy-800 animate-pulse" />
                  <div className="h-14 rounded-xl bg-navy-800 animate-pulse" />
                </div>
              ) : featured ? (
                <div className="space-y-5">
                  <div className="flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <div
                        className={`flex h-12 w-12 items-center justify-center rounded-xl border bg-gradient-to-br font-display text-sm font-bold ${teamAColors.bg} ${teamAColors.border} ${teamAColors.text}`}
                      >
                        {featured.teamAShort || teamAColors.badge}
                      </div>
                      <div>
                        <div className="font-display text-lg font-bold text-white">{featured.teamA}</div>
                        <div className="text-xs text-slate-400">
                          {featured.innings?.[0]?.battingTeam === featured.teamA
                            ? `Inn 1 · ${featured.innings[0].overs} ov`
                            : featured.innings?.[1]?.battingTeam === featured.teamA
                              ? `Inn 2 · ${featured.innings[1].overs} ov`
                              : 'Yet to bat'}
                        </div>
                      </div>
                    </div>
                    <div className="text-right font-mono text-2xl font-bold text-white">
                      {(() => {
                        const inn = featured.innings?.find((i) => i.battingTeam === featured.teamA);
                        return inn ? `${inn.runs}/${inn.wickets}` : '—';
                      })()}
                    </div>
                  </div>

                  <div className="border-t border-navy-800" />

                  <div className="flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <div
                        className={`flex h-12 w-12 items-center justify-center rounded-xl border bg-gradient-to-br font-display text-sm font-bold ${teamBColors.bg} ${teamBColors.border} ${teamBColors.text}`}
                      >
                        {featured.teamBShort || teamBColors.badge}
                      </div>
                      <div>
                        <div className="font-display text-lg font-bold text-white">{featured.teamB}</div>
                        <div className="text-xs text-slate-400">
                          {featured.innings?.find((i) => i.battingTeam === featured.teamB)
                            ? `Ov ${featured.innings.find((i) => i.battingTeam === featured.teamB).overs}`
                            : 'Yet to bat'}
                        </div>
                      </div>
                    </div>
                    <div className="text-right font-mono text-2xl font-bold text-white">
                      {(() => {
                        const inn = featured.innings?.find((i) => i.battingTeam === featured.teamB);
                        return inn ? `${inn.runs}/${inn.wickets}` : '—';
                      })()}
                    </div>
                  </div>

                  <div className="rounded-xl border border-navy-700/80 bg-navy-950/70 px-4 py-2.5 flex items-center justify-between text-xs">
                    <span className="text-slate-400 truncate">{featured.venue}</span>
                    {featured.scoreSummary && (
                      <span className="ml-2 shrink-0 font-mono text-live-400">
                        CRR {featured.scoreSummary.runRate}
                      </span>
                    )}
                  </div>

                  <Link to={`/match/${featured.id}`} className="kb-btn-primary w-full py-3">
                    View Match Centre
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              ) : (
                <div className="space-y-4 py-6 text-center">
                  <div className="font-display text-xl font-bold text-white">India vs Australia</div>
                  <p className="text-sm text-slate-400">
                    Connect the backend API &amp; PostgreSQL database to stream live deliveries.
                  </p>
                  <Link to="/match/demo" className="kb-btn-primary w-full">
                    Open Match Centre
                  </Link>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Features Grid */}
      <section id="features" className="py-16 border-t border-navy-800/70">
        <div className="mx-auto max-w-2xl text-center space-y-3 mb-12">
          <h2 className="font-display text-3xl font-bold text-white sm:text-4xl">
            Built for Every Fan. Engineered for Scale.
          </h2>
          <p className="text-sm text-slate-400 sm:text-base">
            Not a static scoreboard. A full-stack real-time cricket platform powered by transactional
            PostgreSQL scoring, Socket.IO replay synchronization, and Google Gemini AI.
          </p>
        </div>

        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map(({ icon: Icon, title, desc }) => (
            <div key={title} className="kb-card-hover p-6 space-y-3">
              <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-live-500/30 bg-live-500/10 text-live-400">
                <Icon className="h-5 w-5" />
              </div>
              <h3 className="font-display text-lg font-bold text-white">{title}</h3>
              <p className="text-sm leading-relaxed text-slate-400">{desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* CTA Banner */}
      <section className="py-12">
        <div className="kb-card relative overflow-hidden p-8 sm:p-12 text-center">
          <div className="absolute inset-0 bg-gradient-to-r from-live-500/10 via-transparent to-sky-500/10 pointer-events-none" />
          <div className="relative space-y-4 max-w-xl mx-auto">
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-white">
              Ready to Call the Next Over?
            </h2>
            <p className="text-sm text-slate-300">
              Create your free fan account to submit over predictions, climb the live leaderboard,
              and chat with fans worldwide.
            </p>
            <div className="flex flex-wrap justify-center gap-3 pt-2">
              <Link to="/signup" className="kb-btn-primary px-6 py-2.5">
                Create Free Account
              </Link>
              <Link to="/match/demo" className="kb-btn-secondary px-6 py-2.5">
                Jump into Live Match
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};

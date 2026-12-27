import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Trophy, Target, Radio, Sparkles, ArrowRight, CheckCircle2, Clock } from 'lucide-react';
import { authApi, matchApi } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { Skeleton } from '../components/Skeleton';

export const DashboardPage = () => {
  const { user: authUser } = useAuth();
  const [dashboard, setDashboard] = useState(null);
  const [matches, setMatches] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const [meData, matchData] = await Promise.all([authApi.me(), matchApi.list()]);
        if (!active) return;
        setDashboard(meData);
        setMatches(matchData.matches || []);
      } catch {
        // handled by empty state
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-10 space-y-6 sm:px-6 lg:px-8">
        <Skeleton className="h-24 w-full" />
        <div className="grid gap-4 sm:grid-cols-3">
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
        </div>
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  const profile = dashboard?.user || authUser;
  const recentPredictions = dashboard?.recentPredictions || [];

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-live-400">Fan Dashboard</p>
          <h1 className="font-display text-3xl font-bold text-white">
            Welcome back, {profile?.name || 'Fan'}
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Track your prediction stats, rank, and live cricket action.
          </p>
        </div>
        <div className="flex gap-2.5">
          <Link to="/ask-ai" className="kb-btn-secondary py-2">
            <Sparkles className="h-4 w-4 text-live-400" />
            Ask AI
          </Link>
          <Link to="/match/demo" className="kb-btn-primary py-2">
            <Radio className="h-4 w-4" />
            Watch Live
          </Link>
        </div>
      </div>

      {/* Stats Summary */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="kb-card p-5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Prediction Points</span>
            <Target className="h-4 w-4 text-live-400" />
          </div>
          <div className="mt-2 font-mono text-3xl font-bold text-white">{profile?.totalPoints ?? 0}</div>
          <div className="mt-1 text-xs text-slate-400">
            {profile?.correctPredictions ?? 0} exact of {profile?.totalPredictions ?? 0} settled
          </div>
        </div>

        <div className="kb-card p-5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Leaderboard Rank</span>
            <Trophy className="h-4 w-4 text-amber-400" />
          </div>
          <div className="mt-2 font-mono text-3xl font-bold text-white">
            #{profile?.rank ?? '—'}
          </div>
          <Link to="/leaderboard" className="mt-1 inline-flex items-center gap-1 text-xs text-live-400 hover:underline">
            View leaderboard <ArrowRight className="h-3 w-3" />
          </Link>
        </div>

        <div className="kb-card p-5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Accuracy</span>
            <CheckCircle2 className="h-4 w-4 text-sky-400" />
          </div>
          <div className="mt-2 font-mono text-3xl font-bold text-white">{profile?.accuracy ?? 0}%</div>
          <div className="mt-1 text-xs text-slate-400">Exact bucket hit rate</div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Live Matches */}
        <div className="lg:col-span-5 space-y-4">
          <h2 className="font-display text-lg font-bold text-white">Live Matches</h2>
          {matches.length === 0 ? (
            <div className="kb-card p-6 text-sm text-slate-400">No matches available right now.</div>
          ) : (
            matches.map((m) => (
              <Link key={m.id} to={`/match/${m.id}`} className="kb-card-hover block p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-live-500/15 px-2.5 py-0.5 text-[11px] font-bold uppercase text-live-400">
                    <span className="kb-live-dot" />
                    {m.status}
                  </span>
                  <span className="text-xs font-mono text-slate-400">{m.format}</span>
                </div>
                <div className="font-display text-lg font-bold text-white">{m.title}</div>
                {m.scoreSummary && (
                  <div className="flex items-baseline justify-between font-mono text-sm">
                    <span className="text-slate-300">{m.scoreSummary.battingTeam}</span>
                    <span className="text-lg font-bold text-live-400">
                      {m.scoreSummary.runs}/{m.scoreSummary.wickets}{' '}
                      <span className="text-xs text-slate-400">({m.scoreSummary.overs})</span>
                    </span>
                  </div>
                )}
              </Link>
            ))
          )}
        </div>

        {/* Recent Predictions */}
        <div className="lg:col-span-7 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-white">Recent Predictions</h2>
            <Link to="/predictions" className="text-xs font-medium text-live-400 hover:underline">
              Make a prediction →
            </Link>
          </div>

          <div className="kb-card divide-y divide-navy-800">
            {recentPredictions.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-400">
                You haven&apos;t submitted any predictions yet. Head to Predictions to call the next over!
              </div>
            ) : (
              recentPredictions.map((p) => (
                <div key={p.id} className="flex items-center justify-between px-5 py-3.5 text-sm">
                  <div>
                    <div className="font-medium text-white">
                      {p.matchTitle} · Inn {p.innings}, Over {p.over}
                    </div>
                    <div className="mt-0.5 text-xs text-slate-400">
                      Picked <span className="font-mono text-slate-200">{p.bucket}</span>
                      {p.result && ` · Actual ${p.result.actualRuns} (${p.result.actualBucket})`}
                    </div>
                  </div>
                  {p.result ? (
                    <span
                      className={`rounded-full px-3 py-1 font-mono text-xs font-bold ${
                        p.result.outcome === 'exact'
                          ? 'bg-live-500/20 text-live-400'
                          : p.result.outcome === 'adjacent'
                            ? 'bg-amber-500/20 text-amber-300'
                            : 'bg-navy-800 text-slate-400'
                      }`}
                    >
                      +{p.result.points} pts
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-xs text-sky-300">
                      <Clock className="h-3.5 w-3.5" /> {p.locked ? 'Locked' : 'Pending'}
                    </span>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

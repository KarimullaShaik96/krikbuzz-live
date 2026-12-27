import React from 'react';
import { Link } from 'react-router-dom';
import { Target, Trophy, Radio } from 'lucide-react';
import { useMatchRealtime } from '../hooks/useMatchRealtime';
import { PredictionPanel } from '../components/PredictionPanel';
import { Skeleton } from '../components/Skeleton';

export const PredictionsPage = () => {
  const { match, loading } = useMatchRealtime('demo');

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-live-400">
            <Target className="h-3.5 w-3.5" /> Over Predictions
          </p>
          <h1 className="font-display text-3xl font-bold text-white">Predict the Next Over</h1>
          <p className="mt-1 text-sm text-slate-400">
            Lock in your call before the over begins. Exact hits earn 10 points, adjacent buckets earn 3!
          </p>
        </div>
        <div className="flex gap-2">
          <Link to="/leaderboard" className="kb-btn-secondary py-2 text-xs">
            <Trophy className="h-3.5 w-3.5 text-amber-400" /> Leaderboard
          </Link>
          <Link to="/match/demo" className="kb-btn-primary py-2 text-xs">
            <Radio className="h-3.5 w-3.5" /> Live Match
          </Link>
        </div>
      </div>

      {/* Live Match Strip */}
      {loading ? (
        <Skeleton className="h-20 w-full" />
      ) : match?.currentScore ? (
        <div className="kb-card px-5 py-4 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="text-xs text-slate-400">{match.title} · Innings {match.currentInnings}</div>
            <div className="font-mono text-2xl font-bold text-white">
              {match.currentScore.battingTeam}{' '}
              <span className="text-live-400">
                {match.currentScore.runs}/{match.currentScore.wickets}
              </span>{' '}
              <span className="text-sm text-slate-400">({match.currentScore.overs} ov)</span>
            </div>
          </div>
          <div className="text-right text-xs text-slate-400">
            <div>Current Over: <strong className="text-white font-mono">{match.currentOver}</strong></div>
            <div>CRR: <strong className="text-live-400 font-mono">{match.currentScore.runRate}</strong></div>
          </div>
        </div>
      ) : null}

      <PredictionPanel matchId="demo" match={match} />

      {/* Scoring Rules Card */}
      <div className="kb-card p-5 grid gap-4 sm:grid-cols-3 text-center">
        <div className="rounded-xl border border-live-500/30 bg-live-500/10 p-4">
          <div className="font-mono text-2xl font-bold text-live-400">10 pts</div>
          <div className="mt-1 text-xs font-semibold text-white">Exact Bucket</div>
          <div className="text-[11px] text-slate-400">e.g. Actual 8, Picked 6–10</div>
        </div>
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4">
          <div className="font-mono text-2xl font-bold text-amber-300">3 pts</div>
          <div className="mt-1 text-xs font-semibold text-white">Adjacent Bucket</div>
          <div className="text-[11px] text-slate-400">e.g. Actual 8, Picked 0–5 or 11+</div>
        </div>
        <div className="rounded-xl border border-navy-700 bg-navy-950/60 p-4">
          <div className="font-mono text-2xl font-bold text-slate-400">0 pts</div>
          <div className="mt-1 text-xs font-semibold text-white">Miss</div>
          <div className="text-[11px] text-slate-400">Two buckets away from actual</div>
        </div>
      </div>
    </div>
  );
};

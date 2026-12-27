import React, { useCallback, useEffect, useState } from 'react';
import { Trophy, Medal, RefreshCw } from 'lucide-react';
import { matchApi } from '../services/api';
import { useMatchRealtime } from '../hooks/useMatchRealtime';
import { Skeleton } from '../components/Skeleton';

export const LeaderboardPage = () => {
  const { leaderboardVersion } = useMatchRealtime('demo');
  const [data, setData] = useState({ leaderboard: [], currentUser: null });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = useCallback(async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      const res = await matchApi.leaderboard('demo');
      setData(res);
      setError(null);
    } catch (err) {
      setError(err?.response?.data?.error || 'Could not load leaderboard.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    load(false);
  }, [load]);

  useEffect(() => {
    if (leaderboardVersion > 0) load(true);
  }, [leaderboardVersion, load]);

  const entries = data.leaderboard || [];
  const topThree = entries.slice(0, 3);
  const currentUser = data.currentUser;

  const podiumColors = [
    'border-amber-400/50 bg-gradient-to-b from-amber-500/20 to-navy-900',
    'border-slate-300/40 bg-gradient-to-b from-slate-400/15 to-navy-900',
    'border-orange-500/40 bg-gradient-to-b from-orange-500/15 to-navy-900',
  ];

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8 space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-amber-400">
            <Trophy className="h-3.5 w-3.5" /> Global Rankings
          </p>
          <h1 className="font-display text-3xl font-bold text-white">Live Leaderboard</h1>
          <p className="mt-1 text-sm text-slate-400">
            Authoritative rankings updated automatically after every completed over.
          </p>
        </div>
        <button onClick={() => load(false)} className="kb-btn-secondary py-2 text-xs">
          <RefreshCw className="h-3.5 w-3.5" /> Refresh
        </button>
      </div>

      {currentUser && (
        <div className="kb-card border-live-500/40 bg-live-500/10 px-5 py-4 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-live-400">Your Position</div>
            <div className="font-display text-lg font-bold text-white">
              Rank #{currentUser.rank} · {currentUser.username}
            </div>
          </div>
          <div className="flex items-center gap-6 font-mono text-sm">
            <div><span className="text-slate-400 text-xs block">Points</span><strong className="text-live-400 text-lg">{currentUser.totalPoints}</strong></div>
            <div><span className="text-slate-400 text-xs block">Exact</span><strong className="text-white text-lg">{currentUser.correctPredictions}/{currentUser.totalPredictions}</strong></div>
            <div><span className="text-slate-400 text-xs block">Accuracy</span><strong className="text-sky-300 text-lg">{currentUser.accuracy}%</strong></div>
          </div>
        </div>
      )}

      {loading ? (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <Skeleton className="h-36" />
            <Skeleton className="h-36" />
            <Skeleton className="h-36" />
          </div>
          <Skeleton className="h-64" />
        </div>
      ) : error ? (
        <div className="kb-card p-8 text-center text-sm text-red-300">{error}</div>
      ) : entries.length === 0 ? (
        <div className="kb-card p-14 text-center space-y-2">
          <Trophy className="mx-auto h-10 w-10 text-slate-600" />
          <h2 className="font-display text-lg font-bold text-white">No Rankings Yet</h2>
          <p className="text-sm text-slate-400">
            Submit predictions and wait for an over to finish to claim the #1 spot!
          </p>
        </div>
      ) : (
        <>
          {/* Top 3 Podium */}
          <div className="grid gap-4 sm:grid-cols-3">
            {topThree.map((entry, idx) => (
              <div
                key={entry.userId}
                className={`rounded-2xl border p-5 text-center space-y-2 ${podiumColors[idx]} ${
                  idx === 0 ? 'sm:order-2 sm:-mt-3' : idx === 1 ? 'sm:order-1' : 'sm:order-3'
                }`}
              >
                <div className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-navy-950/70">
                  <Medal
                    className={`h-5 w-5 ${
                      idx === 0 ? 'text-amber-400' : idx === 1 ? 'text-slate-300' : 'text-orange-400'
                    }`}
                  />
                </div>
                <div className="font-mono text-xs font-bold uppercase text-slate-300">#{entry.rank}</div>
                <div className="font-display text-lg font-bold text-white truncate">{entry.username}</div>
                <div className="font-mono text-3xl font-bold text-live-400">{entry.totalPoints} pts</div>
                <div className="text-xs text-slate-400">
                  {entry.correctPredictions}/{entry.totalPredictions} exact · {entry.accuracy}%
                </div>
              </div>
            ))}
          </div>

          {/* Full Table */}
          <div className="kb-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-navy-950/70 text-xs uppercase text-slate-400">
                  <tr>
                    <th className="px-5 py-3">Rank</th>
                    <th className="px-5 py-3">Fan</th>
                    <th className="px-4 py-3 text-right">Points</th>
                    <th className="px-4 py-3 text-right">Exact</th>
                    <th className="px-4 py-3 text-right">Total</th>
                    <th className="px-5 py-3 text-right">Accuracy</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-navy-800/80">
                  {entries.map((entry) => (
                    <tr
                      key={entry.userId}
                      className={entry.isCurrentUser ? 'bg-live-500/10' : 'hover:bg-navy-850/40'}
                    >
                      <td className="px-5 py-3 font-mono font-bold text-slate-300">#{entry.rank}</td>
                      <td className="px-5 py-3 font-medium text-white">
                        {entry.username}
                        {entry.isCurrentUser && (
                          <span className="ml-2 rounded bg-live-500/20 px-1.5 py-0.5 text-[10px] font-bold text-live-400">
                            YOU
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-live-400">{entry.totalPoints}</td>
                      <td className="px-4 py-3 text-right font-mono text-slate-300">{entry.correctPredictions}</td>
                      <td className="px-4 py-3 text-right font-mono text-slate-300">{entry.totalPredictions}</td>
                      <td className="px-5 py-3 text-right font-mono text-sky-300">{entry.accuracy}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
};

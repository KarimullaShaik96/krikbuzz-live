import React, { useCallback, useEffect, useState } from 'react';
import { Shield, Play, Square, Zap, RotateCcw, Users, Activity, MessageSquare, RefreshCw } from 'lucide-react';
import toast from 'react-hot-toast';
import { adminApi, extractErrorMessage } from '../services/api';
import { formatTime } from '../utils/format';
import { Skeleton } from '../components/Skeleton';

export const AdminPage = () => {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      const res = await adminApi.overview();
      setData(res);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to load admin console.'));
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    load(false);
    const timer = setInterval(() => load(true), 8000);
    return () => clearInterval(timer);
  }, [load]);

  const runAction = async (matchId, payload, successMsg) => {
    try {
      setBusy(true);
      await adminApi.simulate(matchId, payload);
      toast.success(successMsg);
      await load(true);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Action failed.'));
    } finally {
      setBusy(false);
    }
  };

  const changeStatus = async (matchId, status) => {
    try {
      setBusy(true);
      await adminApi.updateStatus(matchId, status);
      toast.success(`Match status updated to ${status}.`);
      await load(true);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Could not update match status.'));
    } finally {
      setBusy(false);
    }
  };

  if (loading && !data) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-8 space-y-6 sm:px-6 lg:px-8">
        <Skeleton className="h-20 w-full" />
        <div className="grid gap-4 sm:grid-cols-4">
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
        </div>
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  const stats = data?.stats || {};
  const matches = data?.matches || [];
  const users = data?.users || [];
  const recentChat = data?.recentChat || [];

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-amber-400">
            <Shield className="h-3.5 w-3.5" /> Admin Console
          </p>
          <h1 className="font-display text-3xl font-bold text-white">Platform Operations</h1>
          <p className="mt-1 text-sm text-slate-400">
            Server-side admin controls for matches, simulator, users, and chat moderation.
          </p>
        </div>
        <button onClick={() => load(false)} className="kb-btn-secondary py-2 text-xs">
          <RefreshCw className="h-3.5 w-3.5" /> Refresh
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="kb-card p-5">
          <div className="text-xs text-slate-400 flex items-center justify-between">Registered Users <Users className="h-4 w-4 text-sky-400" /></div>
          <div className="mt-2 font-mono text-3xl font-bold text-white">{stats.totalUsers ?? 0}</div>
        </div>
        <div className="kb-card p-5">
          <div className="text-xs text-slate-400 flex items-center justify-between">Balls Recorded <Activity className="h-4 w-4 text-live-400" /></div>
          <div className="mt-2 font-mono text-3xl font-bold text-white">{stats.totalBalls ?? 0}</div>
        </div>
        <div className="kb-card p-5">
          <div className="text-xs text-slate-400">Total Predictions</div>
          <div className="mt-2 font-mono text-3xl font-bold text-white">{stats.totalPredictions ?? 0}</div>
          <div className="text-[11px] text-slate-500">{stats.settledPredictions ?? 0} settled</div>
        </div>
        <div className="kb-card p-5">
          <div className="text-xs text-slate-400">Active Simulators</div>
          <div className="mt-2 font-mono text-3xl font-bold text-live-400">
            {stats.simulator?.activeMatches?.length ?? 0}
          </div>
          <div className="text-[11px] text-slate-500">Interval: {stats.simulator?.intervalMs ?? 3000}ms</div>
        </div>
      </div>

      {/* Matches & Simulator Controls */}
      <section className="kb-card p-6 space-y-4">
        <h2 className="font-display text-lg font-bold text-white">Matches &amp; Simulator Controls</h2>
        <div className="space-y-4">
          {matches.map((m) => (
            <div key={m.id} className="rounded-xl border border-navy-700 bg-navy-950/60 p-4 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-display text-lg font-bold text-white">{m.title}</span>
                  <span className="rounded-full bg-navy-800 px-2 py-0.5 text-[11px] font-mono text-slate-300">id: {m.id}</span>
                  <span className="rounded-full bg-live-500/15 px-2 py-0.5 text-[11px] font-semibold uppercase text-live-400">{m.status}</span>
                </div>
                <div className="text-xs text-slate-400 font-mono">
                  Cycle {m.cycleNumber} · Inn {m.currentInnings} · Ov {m.currentOver}.{m.currentBall} · nextSeq #{m.nextSeq} · {m.connectedFans ?? 0} live sockets
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  disabled={busy}
                  onClick={() => runAction(m.id, { action: 'tick' }, 'Test delivery generated!')}
                  className="kb-btn-primary py-1.5 text-xs"
                >
                  <Zap className="h-3.5 w-3.5" /> Test Ball
                </button>
                <button
                  disabled={busy}
                  onClick={() => runAction(m.id, { action: 'start' }, 'Simulator started!')}
                  className="kb-btn-secondary py-1.5 text-xs"
                >
                  <Play className="h-3.5 w-3.5 text-live-400" /> Start Sim
                </button>
                <button
                  disabled={busy}
                  onClick={() => runAction(m.id, { action: 'stop' }, 'Simulator stopped.')}
                  className="kb-btn-danger py-1.5 text-xs"
                >
                  <Square className="h-3.5 w-3.5" /> Stop Sim
                </button>
                <button
                  disabled={busy}
                  onClick={() => runAction(m.id, { action: 'reset' }, 'Demo match restarted (seq preserved)!')}
                  className="kb-btn-secondary py-1.5 text-xs"
                >
                  <RotateCcw className="h-3.5 w-3.5" /> Reset Cycle
                </button>
                <select
                  aria-label="Change match status"
                  value={m.status}
                  onChange={(e) => changeStatus(m.id, e.target.value)}
                  className="kb-input w-auto py-1.5 text-xs"
                >
                  <option value="scheduled">scheduled</option>
                  <option value="live">live</option>
                  <option value="innings_break">innings_break</option>
                  <option value="completed">completed</option>
                </select>
              </div>
            </div>
          ))}
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Users Table */}
        <section className="kb-card overflow-hidden">
          <div className="border-b border-navy-800 px-5 py-3.5">
            <h2 className="font-display text-base font-bold text-white">Registered Users</h2>
          </div>
          <div className="max-h-80 overflow-y-auto">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-navy-950 text-slate-400 uppercase">
                <tr>
                  <th className="px-4 py-2.5">Name</th>
                  <th className="px-4 py-2.5">Email</th>
                  <th className="px-3 py-2.5">Role</th>
                  <th className="px-4 py-2.5 text-right">Pts</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-navy-800/70">
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="px-4 py-2.5 font-medium text-white">{u.name}</td>
                    <td className="px-4 py-2.5 text-slate-400">{u.email}</td>
                    <td className="px-3 py-2.5">
                      <span className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${u.role === 'admin' ? 'bg-amber-500/20 text-amber-300' : 'bg-navy-800 text-slate-300'}`}>
                        {u.role}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-live-400">{u.totalPoints}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Recent Chat */}
        <section className="kb-card overflow-hidden">
          <div className="border-b border-navy-800 px-5 py-3.5 flex items-center gap-2">
            <MessageSquare className="h-4 w-4 text-live-400" />
            <h2 className="font-display text-base font-bold text-white">Recent Fan Chat</h2>
          </div>
          <div className="max-h-80 overflow-y-auto divide-y divide-navy-800/70">
            {recentChat.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">No chat messages yet.</div>
            ) : (
              recentChat.map((c) => (
                <div key={c.id} className="px-4 py-3 text-xs space-y-1">
                  <div className="flex items-center justify-between text-slate-400">
                    <span className="font-semibold text-white">{c.username}</span>
                    <span>{formatTime(c.createdAt)}</span>
                  </div>
                  <p className="text-slate-300">{c.text}</p>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
};

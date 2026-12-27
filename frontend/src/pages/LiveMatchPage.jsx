import React, { useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  MapPin,
  Wifi,
  WifiOff,
  Bell,
  BellOff,
  Sparkles,
  Activity,
  Award,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useMatchRealtime } from '../hooks/useMatchRealtime';
import { BallBadge } from '../components/BallBadge';
import { MatchCharts } from '../components/MatchCharts';
import { PredictionPanel } from '../components/PredictionPanel';
import { FanChatPanel } from '../components/FanChatPanel';
import { MatchCentreSkeleton } from '../components/Skeleton';
import { getTeamColors } from '../utils/format';

export const LiveMatchPage = () => {
  const { id = 'demo' } = useParams();
  const {
    match,
    loading,
    error,
    wsStatus,
    isOfflineCache,
    chatMessages,
    setChatMessages,
    inningsSummary,
    refreshMatch,
  } = useMatchRealtime(id);

  const [activeTab, setActiveTab] = useState('commentary');
  const [notifEnabled, setNotifEnabled] = useState(
    typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted'
  );

  const toggleNotifications = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      toast.error('Browser notifications are not supported on this device.');
      return;
    }
    if (Notification.permission === 'granted') {
      toast('Wicket notifications are already enabled!');
      setNotifEnabled(true);
      return;
    }
    const perm = await Notification.requestPermission();
    if (perm === 'granted') {
      setNotifEnabled(true);
      toast.success('Wicket alerts enabled!');
    } else {
      toast.error('Notification permission denied.');
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <MatchCentreSkeleton />
      </div>
    );
  }

  if (error || !match) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <div className="kb-card p-8 space-y-4">
          <h1 className="font-display text-2xl font-bold text-white">Unable to Load Match</h1>
          <p className="text-sm text-slate-400">{error || 'Match not found.'}</p>
          <button onClick={refreshMatch} className="kb-btn-primary">Retry</button>
        </div>
      </div>
    );
  }

  const cs = match.currentScore;
  const teamAColors = getTeamColors(match.teamA);
  const teamBColors = getTeamColors(match.teamB);
  const firstInnings = match.innings?.find((i) => i.number === 1);
  const latestHighlights =
    inningsSummary?.highlights ||
    match.innings?.find((i) => Array.isArray(i.summaryHighlights) && i.summaryHighlights.length > 0)?.summaryHighlights;

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 space-y-6">
      {/* Offline banner (Bonus 1 PWA) */}
      {isOfflineCache && (
        <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200 flex items-center gap-2">
          <WifiOff className="h-4 w-4 shrink-0" />
          Showing cached offline scorecard. Reconnect to resume live deliveries.
        </div>
      )}

      {/* Match Header & Live Scoreboard */}
      <section className="kb-card relative overflow-hidden p-6 sm:p-8">
        <div className="absolute -right-20 -top-20 h-60 w-60 rounded-full bg-live-500/10 blur-3xl pointer-events-none" />

        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-2 rounded-full border border-live-500/40 bg-live-500/15 px-3 py-1 text-xs font-bold uppercase tracking-wider text-live-400">
              <span className="kb-live-dot" />
              {match.status === 'completed' ? 'Completed' : 'Live'}
            </span>
            <span className="rounded-full border border-navy-600 bg-navy-800 px-2.5 py-1 text-xs font-mono text-slate-300">
              {match.format} · {match.oversLimit} Overs
            </span>
            <span className="inline-flex items-center gap-1 text-xs text-slate-400">
              <MapPin className="h-3.5 w-3.5" /> {match.venue}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={toggleNotifications}
              className="inline-flex items-center gap-1.5 rounded-lg border border-navy-700 bg-navy-950/60 px-3 py-1.5 text-xs text-slate-300 hover:border-live-500/40 hover:text-live-400"
              aria-label="Toggle wicket browser notifications"
            >
              {notifEnabled ? <Bell className="h-3.5 w-3.5 text-live-400" /> : <BellOff className="h-3.5 w-3.5" />}
              {notifEnabled ? 'Alerts On' : 'Wicket Alerts'}
            </button>
            <span
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium ${
                wsStatus === 'live' || wsStatus === 'connected'
                  ? 'border-live-500/30 bg-live-500/10 text-live-400'
                  : 'border-amber-500/30 bg-amber-500/10 text-amber-300'
              }`}
            >
              {wsStatus === 'live' || wsStatus === 'connected' ? (
                <Wifi className="h-3.5 w-3.5" />
              ) : (
                <WifiOff className="h-3.5 w-3.5" />
              )}
              {wsStatus === 'live' ? 'Live Stream' : wsStatus}
            </span>
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-7 space-y-3">
            <div className="flex items-center gap-3">
              <span className={`inline-flex h-10 w-10 items-center justify-center rounded-xl border bg-gradient-to-br font-display text-xs font-bold ${teamAColors.bg} ${teamAColors.border} ${teamAColors.text}`}>
                {match.teamAShort}
              </span>
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
                {match.teamA} <span className="text-slate-500 font-normal">vs</span> {match.teamB}
              </h1>
              <span className={`inline-flex h-10 w-10 items-center justify-center rounded-xl border bg-gradient-to-br font-display text-xs font-bold ${teamBColors.bg} ${teamBColors.border} ${teamBColors.text}`}>
                {match.teamBShort}
              </span>
            </div>

            {cs && (
              <div className="flex flex-wrap items-baseline gap-x-5 gap-y-2 pt-1">
                <div className="font-mono text-4xl sm:text-5xl font-bold tracking-tight text-white">
                  {cs.battingTeam}{' '}
                  <span className="text-live-400">
                    {cs.runs}/{cs.wickets}
                  </span>
                </div>
                <div className="font-mono text-xl text-slate-300">
                  ({cs.overs} / {match.oversLimit} ov)
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-4 text-xs sm:text-sm text-slate-300">
              <span>
                Innings <strong className="text-white">{match.currentInnings}</strong>
              </span>
              {cs && (
                <span>
                  CRR <strong className="font-mono text-live-400">{cs.runRate}</strong>
                </span>
              )}
              {match.target != null && (
                <span>
                  Target <strong className="font-mono text-amber-300">{match.target}</strong>
                </span>
              )}
              {cs?.requiredRunRate != null && (
                <span>
                  RRR <strong className="font-mono text-sky-300">{cs.requiredRunRate}</strong>
                </span>
              )}
              {cs && (
                <span>
                  Partnership{' '}
                  <strong className="font-mono text-white">
                    {cs.partnershipRuns} ({cs.partnershipBalls}b)
                  </strong>
                </span>
              )}
            </div>

            {firstInnings && match.currentInnings === 2 && (
              <p className="text-xs text-slate-400">
                1st Innings: {firstInnings.battingTeam} {firstInnings.runs}/{firstInnings.wickets} ({firstInnings.overs} ov)
              </p>
            )}

            {match.result && (
              <div className="inline-flex items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/15 px-3.5 py-2 text-sm font-semibold text-amber-200">
                <Award className="h-4 w-4" />
                {match.result}
              </div>
            )}
          </div>

          {/* Active Crease Summary */}
          <div className="lg:col-span-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
            <div className="rounded-xl border border-navy-700/80 bg-navy-950/70 p-4 space-y-2">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">At the Crease</div>
              {(match.currentBatters || []).length === 0 ? (
                <div className="text-xs text-slate-500">Waiting for batters...</div>
              ) : (
                match.currentBatters.map((b) => (
                  <div key={b.id} className="flex items-center justify-between text-sm">
                    <span className="font-medium text-white truncate">
                      {b.name}
                      {b.isOnStrike && <span className="ml-1 text-live-400">*</span>}
                    </span>
                    <span className="font-mono text-xs text-slate-300 shrink-0 ml-2">
                      <strong className="text-white text-sm">{b.runs}</strong> ({b.balls}) · SR {b.strikeRate}
                    </span>
                  </div>
                ))
              )}
            </div>

            <div className="rounded-xl border border-navy-700/80 bg-navy-950/70 p-4 space-y-1.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Current Bowler</div>
              {match.currentBowler ? (
                <div className="flex items-center justify-between text-sm">
                  <span className="font-medium text-white truncate">{match.currentBowler.name}</span>
                  <span className="font-mono text-xs text-slate-300 shrink-0 ml-2">
                    <strong className="text-white">{match.currentBowler.wickets}/{match.currentBowler.runsConceded}</strong>{' '}
                    ({match.currentBowler.overs}) · Econ {match.currentBowler.economy}
                  </span>
                </div>
              ) : (
                <div className="text-xs text-slate-500">Waiting for bowler...</div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Bonus 3: AI Innings Summary Highlights */}
      {latestHighlights && latestHighlights.length > 0 && (
        <section className="kb-card border-live-500/30 bg-gradient-to-r from-live-500/10 to-navy-900/90 p-5">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-live-400 mb-3">
            <Sparkles className="h-4 w-4" /> AI Innings Highlights (Verified Stats)
          </div>
          <div className="grid gap-3 md:grid-cols-3">
            {latestHighlights.map((h, i) => (
              <div key={i} className="rounded-xl border border-navy-700/70 bg-navy-950/70 p-3 text-xs leading-relaxed text-slate-200">
                {h}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Recent Deliveries Strip */}
      <section className="kb-card px-5 py-4 flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400 shrink-0">
          <Activity className="h-4 w-4 text-live-400" />
          Recent Balls
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {(match.recentDeliveries || []).length === 0 ? (
            <span className="text-xs text-slate-500">First ball coming right up...</span>
          ) : (
            match.recentDeliveries.map((ball) => <BallBadge key={ball.seq} ball={ball} />)
          )}
        </div>
        <Link to={`/ask-ai`} className="shrink-0 inline-flex items-center gap-1.5 text-xs font-semibold text-live-400 hover:underline">
          <Sparkles className="h-3.5 w-3.5" /> Ask AI about match →
        </Link>
      </section>

      {/* Main Split Layout */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-8 space-y-6">
          {/* Tabs */}
          <div className="flex gap-2 border-b border-navy-800 pb-2 overflow-x-auto" role="tablist">
            {[
              { id: 'commentary', label: 'Ball-by-Ball Commentary' },
              { id: 'scorecard', label: 'Full Scorecard' },
              { id: 'charts', label: 'Match Analytics' },
            ].map((tab) => (
              <button
                key={tab.id}
                role="tab"
                aria-selected={activeTab === tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`rounded-lg px-4 py-2 text-sm font-medium whitespace-nowrap transition-colors ${
                  activeTab === tab.id
                    ? 'bg-live-500/15 text-live-400 border border-live-500/30'
                    : 'text-slate-400 hover:bg-navy-800 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {activeTab === 'commentary' && (
            <div className="kb-card divide-y divide-navy-800">
              {(match.commentaryFeed || []).length === 0 ? (
                <div className="p-10 text-center text-sm text-slate-400">
                  Deliveries and AI commentary will stream here automatically every 3 seconds.
                </div>
              ) : (
                match.commentaryFeed.map((ball) => (
                  <div key={ball.seq} className="flex items-start gap-4 p-4 hover:bg-navy-850/60 transition-colors">
                    <div className="flex flex-col items-center gap-1.5 shrink-0 w-12">
                      <span className="font-mono text-xs font-semibold text-slate-400">
                        {ball.over - 1}.{ball.ball}
                      </span>
                      <BallBadge ball={ball} size="sm" />
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-slate-200">
                          {ball.bowlerName} to {ball.batterName}
                        </span>
                        <span className="font-mono text-slate-500">
                          seq #{ball.seq} · {ball.totalRuns}/{ball.totalWickets}
                        </span>
                      </div>
                      <p className="text-sm leading-relaxed text-slate-300">
                        {ball.commentary ||
                          `${ball.wicket ? 'WICKET!' : `${ball.runs} run${ball.runs === 1 ? '' : 's'}`} — ${ball.batterName} off ${ball.bowlerName}.`}
                      </p>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {activeTab === 'scorecard' && (
            <div className="space-y-6">
              {/* Batting Table */}
              <div className="kb-card overflow-hidden">
                <div className="border-b border-navy-800 px-5 py-3.5 flex items-center justify-between">
                  <h3 className="font-display text-sm font-bold text-white">
                    Batting — {cs?.battingTeam || 'Current Innings'}
                  </h3>
                  {cs && (
                    <span className="text-xs text-slate-400">
                      Extras: {cs.extras} (wd {cs.wides}, nb {cs.noBalls}, b {cs.byes}, lb {cs.legByes})
                    </span>
                  )}
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-navy-950/60 text-xs uppercase text-slate-400">
                      <tr>
                        <th className="px-5 py-3">Batter</th>
                        <th className="px-3 py-3 text-right">R</th>
                        <th className="px-3 py-3 text-right">B</th>
                        <th className="px-3 py-3 text-right">4s</th>
                        <th className="px-3 py-3 text-right">6s</th>
                        <th className="px-5 py-3 text-right">SR</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-navy-800/80">
                      {(match.battingTable || []).map((b) => (
                        <tr key={b.id} className="hover:bg-navy-850/40">
                          <td className="px-5 py-3">
                            <div className="font-medium text-white">
                              {b.name}
                              {b.isAtCrease && b.isOnStrike && <span className="ml-1 text-live-400">*</span>}
                              {b.isAtCrease && !b.isOnStrike && (
                                <span className="ml-1.5 text-[10px] text-slate-400">(not out)</span>
                              )}
                            </div>
                            <div className="text-xs text-slate-500">
                              {b.isOut ? b.dismissal || 'out' : b.isAtCrease ? 'batting' : ''}
                            </div>
                          </td>
                          <td className="px-3 py-3 text-right font-mono font-bold text-white">{b.runs}</td>
                          <td className="px-3 py-3 text-right font-mono text-slate-300">{b.balls}</td>
                          <td className="px-3 py-3 text-right font-mono text-slate-300">{b.fours}</td>
                          <td className="px-3 py-3 text-right font-mono text-slate-300">{b.sixes}</td>
                          <td className="px-5 py-3 text-right font-mono text-slate-300">{b.strikeRate}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Bowling Table */}
              <div className="kb-card overflow-hidden">
                <div className="border-b border-navy-800 px-5 py-3.5">
                  <h3 className="font-display text-sm font-bold text-white">
                    Bowling — {cs?.bowlingTeam || 'Bowling Side'}
                  </h3>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-navy-950/60 text-xs uppercase text-slate-400">
                      <tr>
                        <th className="px-5 py-3">Bowler</th>
                        <th className="px-3 py-3 text-right">O</th>
                        <th className="px-3 py-3 text-right">M</th>
                        <th className="px-3 py-3 text-right">R</th>
                        <th className="px-3 py-3 text-right">W</th>
                        <th className="px-5 py-3 text-right">Econ</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-navy-800/80">
                      {(match.bowlingTable || []).map((bw) => (
                        <tr key={bw.id} className="hover:bg-navy-850/40">
                          <td className="px-5 py-3 font-medium text-white">
                            {bw.name}
                            {bw.isBowling && <span className="ml-1.5 text-live-400">•</span>}
                          </td>
                          <td className="px-3 py-3 text-right font-mono text-slate-300">{bw.overs}</td>
                          <td className="px-3 py-3 text-right font-mono text-slate-300">{bw.maidens}</td>
                          <td className="px-3 py-3 text-right font-mono text-slate-300">{bw.runsConceded}</td>
                          <td className="px-3 py-3 text-right font-mono font-bold text-live-400">{bw.wickets}</td>
                          <td className="px-5 py-3 text-right font-mono text-slate-300">{bw.economy}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'charts' && <MatchCharts charts={match.charts} />}
        </div>

        {/* Right Sidebar: Predictions & Fan Chat */}
        <div className="lg:col-span-4 space-y-6">
          <PredictionPanel matchId={id} match={match} compact />
          <FanChatPanel matchId={id} messages={chatMessages} setMessages={setChatMessages} heightClass="h-80" />
        </div>
      </div>
    </div>
  );
};

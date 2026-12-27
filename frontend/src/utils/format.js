export const formatTime = (iso) => {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  } catch {
    return '';
  }
};

export const formatShortTime = (iso) => {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
};

export const getBallBadgeLabel = (ball) => {
  if (!ball) return '';
  if (ball.wicket) return 'W';
  if (ball.extraType === 'wide') return ball.runs > 1 ? `Wd+${ball.runs - 1}` : 'Wd';
  if (ball.extraType === 'no_ball') return ball.batterRuns > 0 ? `Nb+${ball.batterRuns}` : 'Nb';
  if (ball.extraType === 'bye') return `B${ball.extraRuns}`;
  if (ball.extraType === 'leg_bye') return `Lb${ball.extraRuns}`;
  return String(ball.runs);
};

export const getBallBadgeStyle = (ball) => {
  if (!ball) return 'bg-navy-800 text-slate-300 border-navy-700';
  if (ball.wicket) return 'bg-red-500/20 text-red-300 border-red-500/50 ring-1 ring-red-500/20';
  if (ball.isSix || ball.batterRuns === 6) return 'bg-purple-500/25 text-purple-200 border-purple-400/50';
  if (ball.isBoundary || ball.batterRuns === 4) return 'bg-live-500/20 text-live-400 border-live-500/50';
  if (ball.extraType && ball.extraType !== 'none') return 'bg-amber-500/20 text-amber-300 border-amber-500/40';
  if (ball.runs === 0) return 'bg-navy-800 text-slate-400 border-navy-700';
  return 'bg-sky-500/15 text-sky-300 border-sky-500/35';
};

export const getTeamColors = (team = '') => {
  const lower = team.toLowerCase();
  if (lower.includes('india')) {
    return { bg: 'from-blue-600/30 to-sky-500/10', border: 'border-blue-500/40', text: 'text-sky-300', badge: 'IND' };
  }
  if (lower.includes('australia')) {
    return { bg: 'from-amber-500/30 to-yellow-500/10', border: 'border-amber-500/40', text: 'text-amber-300', badge: 'AUS' };
  }
  return { bg: 'from-live-500/25 to-emerald-500/10', border: 'border-live-500/40', text: 'text-live-400', badge: team.slice(0, 3).toUpperCase() || 'T' };
};

export const cacheScorecardOffline = (matchId, data) => {
  try {
    localStorage.setItem(`krikbuzz_offline_match_${matchId}`, JSON.stringify({ savedAt: Date.now(), data }));
  } catch {
    // ignore
  }
};

export const loadCachedScorecard = (matchId) => {
  try {
    const raw = localStorage.getItem(`krikbuzz_offline_match_${matchId}`);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
};

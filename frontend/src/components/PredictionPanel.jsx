import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Target, Lock, CheckCircle2, Clock, AlertCircle } from 'lucide-react';
import toast from 'react-hot-toast';
import { matchApi, extractErrorMessage } from '../services/api';
import { useAuth } from '../context/AuthContext';

const BUCKETS = [
  { value: '0-5', label: '0–5 Runs', desc: 'Tight over / wicket threat' },
  { value: '6-10', label: '6–10 Runs', desc: 'Steady T20 momentum' },
  { value: '11+', label: '11+ Runs', desc: 'Big hitting over!' },
];

export const PredictionPanel = ({ matchId = 'demo', match, compact = false }) => {
  const { isAuthenticated, refreshUser } = useAuth();
  const [selectedBucket, setSelectedBucket] = useState('6-10');
  const [selectedOver, setSelectedOver] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [myPredictions, setMyPredictions] = useState([]);
  const [loadingPreds, setLoadingPreds] = useState(false);

  const innings = match?.currentInnings || 1;
  const suggestedOver = match?.nextPredictableOver || (match ? Math.min(match.oversLimit, (match.currentOver || 1) + 1) : 2);

  useEffect(() => {
    if (!selectedOver && suggestedOver) {
      setSelectedOver(String(suggestedOver));
    }
  }, [suggestedOver, selectedOver]);

  const loadPredictions = useCallback(async () => {
    if (!isAuthenticated) {
      setMyPredictions([]);
      return;
    }
    try {
      setLoadingPreds(true);
      const data = await matchApi.myPredictions(matchId);
      setMyPredictions(data.predictions || []);
    } catch {
      // ignore silently
    } finally {
      setLoadingPreds(false);
    }
  }, [isAuthenticated, matchId]);

  useEffect(() => {
    loadPredictions();
  }, [loadPredictions, match?.currentOver]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!isAuthenticated) {
      toast.error('Please log in to submit a prediction.');
      return;
    }
    const overNum = parseInt(selectedOver, 10);
    if (!overNum || overNum < 1) {
      toast.error('Select a valid upcoming over.');
      return;
    }

    try {
      setSubmitting(true);
      await matchApi.submitPrediction(matchId, {
        innings,
        over: overNum,
        bucket: selectedBucket,
      });
      toast.success(`Prediction locked: Innings ${innings}, Over ${overNum} → ${selectedBucket} runs!`);
      await loadPredictions();
      refreshUser();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Could not submit prediction.'));
    } finally {
      setSubmitting(false);
    }
  };

  const upcomingOptions = [];
  if (match && match.status !== 'completed') {
    const startOver = match.nextPredictableOver || (match.currentOver || 1) + 1;
    for (let ov = startOver; ov <= match.oversLimit; ov += 1) {
      upcomingOptions.push(ov);
    }
  }

  return (
    <div className="kb-card p-5 space-y-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 font-display text-base font-bold text-white">
            <Target className="h-4 w-4 text-live-400" />
            Predict Upcoming Over
          </h3>
          <p className="mt-1 text-xs text-slate-400">
            Exact: <span className="font-semibold text-live-400">10 pts</span> · Adjacent:{' '}
            <span className="font-semibold text-amber-300">3 pts</span> · Miss:{' '}
            <span className="text-slate-300">0 pts</span>
          </p>
        </div>
        {match && (
          <span className="rounded-full border border-navy-600 bg-navy-800 px-2.5 py-1 text-xs font-mono text-slate-300">
            Inn {innings}
          </span>
        )}
      </div>

      {!isAuthenticated ? (
        <div className="rounded-xl border border-navy-700 bg-navy-950/60 p-4 text-center space-y-3">
          <p className="text-sm text-slate-300">Sign in to predict runs and climb the leaderboard.</p>
          <div className="flex justify-center gap-2">
            <Link to="/login" className="kb-btn-secondary py-1.5 text-xs">Login</Link>
            <Link to="/signup" className="kb-btn-primary py-1.5 text-xs">Sign Up</Link>
          </div>
        </div>
      ) : upcomingOptions.length === 0 ? (
        <div className="flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
          <AlertCircle className="h-4 w-4 shrink-0" />
          No upcoming overs available to predict right now. Wait for the next innings or match cycle!
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="predict-over" className="block text-xs font-medium text-slate-400 mb-1.5">
              Select Upcoming Over (locks when the over begins)
            </label>
            <select
              id="predict-over"
              value={selectedOver}
              onChange={(e) => setSelectedOver(e.target.value)}
              className="kb-input"
            >
              {upcomingOptions.map((ov) => (
                <option key={ov} value={ov}>
                  Innings {innings} — Over {ov}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            {BUCKETS.map((b) => {
              const active = selectedBucket === b.value;
              return (
                <button
                  key={b.value}
                  type="button"
                  onClick={() => setSelectedBucket(b.value)}
                  className={`rounded-xl border p-3 text-center transition-all focus:outline-none focus:ring-2 focus:ring-live-400/50 ${
                    active
                      ? 'border-live-500 bg-live-500/15 text-white shadow-glow'
                      : 'border-navy-700 bg-navy-950/60 text-slate-300 hover:border-navy-600'
                  }`}
                >
                  <div className="font-mono text-sm font-bold">{b.value}</div>
                  {!compact && <div className="mt-0.5 text-[11px] text-slate-400">{b.desc}</div>}
                </button>
              );
            })}
          </div>

          <button type="submit" disabled={submitting} className="kb-btn-primary w-full">
            {submitting ? 'Submitting...' : `Submit Prediction for Over ${selectedOver || suggestedOver}`}
          </button>
        </form>
      )}

      {isAuthenticated && (
        <div className="border-t border-navy-800 pt-4 space-y-2.5">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Your Predictions
          </h4>
          {loadingPreds && myPredictions.length === 0 ? (
            <p className="text-xs text-slate-500">Loading predictions...</p>
          ) : myPredictions.length === 0 ? (
            <p className="text-xs text-slate-500">No predictions yet. Pick an upcoming over above!</p>
          ) : (
            <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
              {myPredictions.slice(0, compact ? 5 : 15).map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between rounded-xl border border-navy-800 bg-navy-950/60 px-3 py-2 text-xs"
                >
                  <div>
                    <div className="font-medium text-slate-200">
                      Inn {p.innings} · Over {p.over}{' '}
                      <span className="ml-1 rounded bg-navy-800 px-1.5 py-0.5 font-mono text-live-400">
                        {p.bucket}
                      </span>
                    </div>
                    {p.result && (
                      <div className="mt-0.5 text-[11px] text-slate-400">
                        Actual: {p.result.actualRuns} runs ({p.result.actualBucket})
                      </div>
                    )}
                  </div>
                  {p.result ? (
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono font-bold ${
                        p.result.outcome === 'exact'
                          ? 'bg-live-500/20 text-live-400'
                          : p.result.outcome === 'adjacent'
                            ? 'bg-amber-500/20 text-amber-300'
                            : 'bg-navy-800 text-slate-400'
                      }`}
                    >
                      <CheckCircle2 className="h-3 w-3" />+{p.result.points} pts
                    </span>
                  ) : p.locked ? (
                    <span className="inline-flex items-center gap-1 text-amber-300">
                      <Lock className="h-3 w-3" /> Locked
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-sky-300">
                      <Clock className="h-3 w-3" /> Open
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

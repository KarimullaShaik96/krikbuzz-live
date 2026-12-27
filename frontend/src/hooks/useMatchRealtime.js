import { useEffect, useRef, useState, useCallback } from 'react';
import { createMatchSocket } from '../services/socket';
import { matchApi } from '../services/api';
import { cacheScorecardOffline, loadCachedScorecard } from '../utils/format';
import toast from 'react-hot-toast';

/**
 * Manages live match state synchronized with:
 *  - Initial REST snapshot (/api/matches/:id)
 *  - Ordered Socket.IO stream (/ws?matchId=...&since=...)
 *  - Automatic zero-gap replay on reconnect
 *  - Offline scorecard caching (Bonus 1)
 *  - Browser wicket notifications (Bonus 2)
 */
export const useMatchRealtime = (matchId = 'demo') => {
  const [match, setMatch] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [wsStatus, setWsStatus] = useState('connecting');
  const [isOfflineCache, setIsOfflineCache] = useState(false);
  const [chatMessages, setChatMessages] = useState([]);
  const [leaderboardVersion, setLeaderboardVersion] = useState(0);
  const [inningsSummary, setInningsSummary] = useState(null);

  const lastSeqRef = useRef(0);
  const socketRef = useRef(null);
  const refreshTimerRef = useRef(null);
  const mountedRef = useRef(true);

  const fetchSnapshot = useCallback(async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      const data = await matchApi.detail(matchId);
      if (!mountedRef.current) return;
      setMatch(data);
      setError(null);
      setIsOfflineCache(false);
      if (typeof data.lastSeq === 'number' && data.lastSeq > lastSeqRef.current) {
        lastSeqRef.current = data.lastSeq;
      }
      cacheScorecardOffline(matchId, data);
    } catch (err) {
      if (!mountedRef.current) return;
      const cached = loadCachedScorecard(matchId);
      if (cached?.data && !match) {
        setMatch(cached.data);
        setIsOfflineCache(true);
        setError(null);
      } else if (!silent) {
        setError(err?.response?.data?.error || 'Unable to load match data.');
      }
    } finally {
      if (mountedRef.current && !silent) setLoading(false);
    }
  }, [matchId]); // eslint-disable-line react-hooks/exhaustive-deps

  const scheduleRefresh = useCallback(() => {
    if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
    refreshTimerRef.current = setTimeout(() => {
      fetchSnapshot(true);
    }, 350);
  }, [fetchSnapshot]);

  useEffect(() => {
    mountedRef.current = true;
    lastSeqRef.current = 0;

    const init = async () => {
      await fetchSnapshot(false);
      try {
        const hist = await matchApi.chatHistory(matchId, 60);
        if (mountedRef.current) setChatMessages(hist.messages || []);
      } catch {
        // Chat history optional for score viewing
      }

      if (!mountedRef.current) return;

      const socket = createMatchSocket({ matchId, since: lastSeqRef.current });
      socketRef.current = socket;

      socket.on('connect', () => {
        if (!mountedRef.current) return;
        setWsStatus('connected');
        // On reconnect, re-subscribe from our highest processed seq to replay missed balls
        socket.emit('subscribe', { matchId, since: lastSeqRef.current });
      });

      socket.on('disconnect', () => {
        if (!mountedRef.current) return;
        setWsStatus('disconnected');
      });

      socket.on('connect_error', () => {
        if (!mountedRef.current) return;
        setWsStatus('error');
      });

      socket.on('sync_complete', ({ lastSeq }) => {
        if (!mountedRef.current) return;
        if (typeof lastSeq === 'number' && lastSeq > lastSeqRef.current) {
          lastSeqRef.current = lastSeq;
        }
        setWsStatus('live');
      });

      socket.on('ball', (ball) => {
        if (!mountedRef.current) return;
        // Strict client-side monotonic sequence guard
        if (ball.seq <= lastSeqRef.current) return;
        lastSeqRef.current = ball.seq;

        setMatch((prev) => {
          if (!prev) return prev;
          const prevRecent = prev.recentDeliveries || [];
          const prevComm = prev.commentaryFeed || [];
          if (prevComm.some((b) => b.seq === ball.seq)) return prev;

          const updatedRecent = [ball, ...prevRecent].slice(0, 12);
          const updatedComm = [ball, ...prevComm].slice(0, 40);

          const updated = {
            ...prev,
            lastSeq: ball.seq,
            currentInnings: ball.innings,
            currentOver: ball.over,
            currentBall: ball.ball,
            recentDeliveries: updatedRecent,
            commentaryFeed: updatedComm,
            currentScore: prev.currentScore
              ? {
                  ...prev.currentScore,
                  runs: ball.totalRuns,
                  wickets: ball.totalWickets,
                  overs: ball.oversDisplay,
                }
              : prev.currentScore,
          };
          cacheScorecardOffline(matchId, updated);
          return updated;
        });

        // Debounced full snapshot refresh for authoritative batting/bowling/chart stats
        scheduleRefresh();
      });

      socket.on('commentary', (comm) => {
        if (!mountedRef.current) return;
        setMatch((prev) => {
          if (!prev) return prev;
          const updateList = (list = []) =>
            list.map((b) => (b.seq === comm.seq ? { ...b, commentary: comm.text } : b));
          return {
            ...prev,
            recentDeliveries: updateList(prev.recentDeliveries),
            commentaryFeed: updateList(prev.commentaryFeed),
          };
        });
      });

      socket.on('wicket', (evt) => {
        if (!mountedRef.current) return;
        toast(`WICKET! ${evt.batter} (${evt.wicketType || 'out'}) — ${evt.score}`, {
          icon: '🔥',
          duration: 4500,
          style: {
            background: '#1E1118',
            color: '#FCA5A5',
            border: '1px solid rgba(239,68,68,0.45)',
          },
        });

        // Bonus 2: Browser Notification API when permission granted
        if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
          try {
            new Notification('Krikbuzz Live — WICKET!', {
              body: `${evt.batter} dismissed (${evt.wicketType || 'out'}) off ${evt.bowler}. Score: ${evt.score} (${evt.overs} ov)`,
              icon: '/icon.svg',
            });
          } catch {
            // Ignore notification errors in restricted contexts
          }
        }
      });

      socket.on('chat_message', (msg) => {
        if (!mountedRef.current) return;
        setChatMessages((prev) => {
          if (prev.some((m) => m.id === msg.id)) return prev;
          return [...prev, msg].slice(-120);
        });
      });

      socket.on('leaderboard_updated', () => {
        if (!mountedRef.current) return;
        setLeaderboardVersion((v) => v + 1);
      });

      socket.on('innings_summary', (payload) => {
        if (!mountedRef.current) return;
        setInningsSummary(payload);
        scheduleRefresh();
      });

      socket.on('innings_complete', () => {
        if (!mountedRef.current) return;
        scheduleRefresh();
      });

      socket.on('match_reset', () => {
        if (!mountedRef.current) return;
        toast('New demo match cycle started!', { icon: '🏏' });
        setInningsSummary(null);
        fetchSnapshot(true);
      });
    };

    init();

    return () => {
      mountedRef.current = false;
      if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
      }
    };
  }, [matchId, fetchSnapshot, scheduleRefresh]);

  return {
    match,
    loading,
    error,
    wsStatus,
    isOfflineCache,
    chatMessages,
    setChatMessages,
    leaderboardVersion,
    inningsSummary,
    refreshMatch: () => fetchSnapshot(true),
  };
};

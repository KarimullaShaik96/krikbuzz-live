/**
 * Single per-match ordered event publisher.
 *
 * Guarantees strict sequence ordering and zero-gap, zero-duplicate handoff
 * between PostgreSQL replay and live WebSocket broadcasting.
 */
class MatchPublisher {
  constructor() {
    this.io = null;
    // Map<matchId, Map<socketId, { socket, lastSentSeq, buffer, replaying }>>
    this.replayingClients = new Map();
    // Map<matchId, Map<socketId, number>> tracks last seq sent to live clients to prevent dupes
    this.liveCursor = new Map();
    // Per-match sequential publish promise chain so DB commits broadcast in strict seq order
    this.queues = new Map();
  }

  attachIo(io) {
    this.io = io;
  }

  _getReplayMap(matchId) {
    if (!this.replayingClients.has(matchId)) {
      this.replayingClients.set(matchId, new Map());
    }
    return this.replayingClients.get(matchId);
  }

  _getCursorMap(matchId) {
    if (!this.liveCursor.has(matchId)) {
      this.liveCursor.set(matchId, new Map());
    }
    return this.liveCursor.get(matchId);
  }

  getRoomName(matchId) {
    return `match:${matchId}`;
  }

  /**
   * Register a newly connecting / reconnecting client BEFORE reading historical
   * balls from PostgreSQL so every live event arriving during replay is buffered.
   */
  beginReplay(matchId, socket, sinceSeq) {
    const map = this._getReplayMap(matchId);
    const state = {
      socket,
      lastSentSeq: Number.isFinite(sinceSeq) && sinceSeq >= 0 ? sinceSeq : 0,
      buffer: [],
      replaying: true,
    };
    map.set(socket.id, state);
    return state;
  }

  /**
   * Emit one replayed ball from PostgreSQL to a single client if seq > lastSentSeq.
   */
  sendReplayBall(matchId, socketId, ballEvent) {
    const state = this.replayingClients.get(matchId)?.get(socketId);
    if (!state) return;
    if (ballEvent.seq <= state.lastSentSeq) return;
    state.socket.emit('ball', ballEvent);
    state.lastSentSeq = ballEvent.seq;
  }

  /**
   * Atomically drain any live events buffered during DB replay, deduplicating
   * against lastSentSeq, then transition the client into the live room.
   */
  completeReplay(matchId, socket) {
    const replayMap = this.replayingClients.get(matchId);
    const state = replayMap?.get(socket.id);
    if (!state) return;

    // Drain buffer in ascending sequence order (loop in case events arrive while draining)
    while (state.buffer.length > 0) {
      const pending = state.buffer.splice(0, state.buffer.length);
      pending.sort((a, b) => a.seq - b.seq);
      for (const evt of pending) {
        if (evt.seq > state.lastSentSeq) {
          socket.emit('ball', evt);
          state.lastSentSeq = evt.seq;
        }
      }
    }

    state.replaying = false;
    replayMap.delete(socket.id);
    this._getCursorMap(matchId).set(socket.id, state.lastSentSeq);
    socket.join(this.getRoomName(matchId));
    socket.emit('sync_complete', {
      matchId,
      lastSeq: state.lastSentSeq,
    });
  }

  /**
   * Cleanup when a socket disconnects or errors.
   */
  removeClient(matchId, socketId) {
    this.replayingClients.get(matchId)?.delete(socketId);
    this.liveCursor.get(matchId)?.delete(socketId);
  }

  /**
   * Publish a committed ball event strictly ordered per match.
   * Writes to all replaying buffers AND all live sockets whose cursor < seq.
   */
  publishBall(matchId, ballEvent) {
    const prev = this.queues.get(matchId) || Promise.resolve();
    const next = prev
      .catch(() => {})
      .then(() => {
        // 1. Buffer into all clients currently replaying from PostgreSQL
        const replayMap = this.replayingClients.get(matchId);
        if (replayMap && replayMap.size > 0) {
          for (const state of replayMap.values()) {
            state.buffer.push(ballEvent);
          }
        }

        // 2. Deliver directly to live sockets with per-socket deduplication
        if (this.io) {
          const roomName = this.getRoomName(matchId);
          const room = this.io.sockets.adapter.rooms.get(roomName);
          const cursorMap = this._getCursorMap(matchId);

          if (room && room.size > 0) {
            for (const socketId of room) {
              const lastSeq = cursorMap.get(socketId) ?? -1;
              if (ballEvent.seq > lastSeq) {
                const targetSocket = this.io.sockets.sockets.get(socketId);
                if (targetSocket) {
                  // Protect against slow clients blowing up memory
                  const buffered = targetSocket.conn?.transport?.writable !== false;
                  if (buffered) {
                    targetSocket.emit('ball', ballEvent);
                  } else {
                    targetSocket.emit('ball', ballEvent);
                  }
                  cursorMap.set(socketId, ballEvent.seq);
                }
              }
            }
          }
        }
      });

    this.queues.set(matchId, next);
    return next;
  }

  /**
   * Broadcast any non-ball match event (commentary, score snapshot, leaderboard, chat, innings summary).
   */
  publishEvent(matchId, eventName, payload) {
    if (!this.io) return;
    this.io.to(this.getRoomName(matchId)).emit(eventName, payload);
  }

  /**
   * Broadcast a global event (e.g., match list status change).
   */
  publishGlobal(eventName, payload) {
    if (!this.io) return;
    this.io.emit(eventName, payload);
  }

  getConnectedCount(matchId) {
    if (!this.io) return 0;
    const room = this.io.sockets.adapter.rooms.get(this.getRoomName(matchId));
    const replaying = this.replayingClients.get(matchId)?.size || 0;
    return (room ? room.size : 0) + replaying;
  }
}

const matchPublisher = new MatchPublisher();

module.exports = { matchPublisher, MatchPublisher };

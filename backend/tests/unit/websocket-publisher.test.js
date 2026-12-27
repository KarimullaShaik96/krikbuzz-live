import { describe, it, expect } from 'vitest';
import { MatchPublisher } from '../../src/websocket/matchPublisher.js';

const createMockSocket = (id) => {
  const events = [];
  const rooms = new Set();
  return {
    id,
    connected: true,
    events,
    rooms,
    conn: { transport: { writable: true } },
    emit: (event, data) => events.push({ event, data }),
    join: (room) => rooms.add(room),
    leave: (room) => rooms.delete(room),
  };
};

const createMockIo = (sockets) => {
  const roomMap = new Map();
  const socketMap = new Map(sockets.map((s) => [s.id, s]));

  // Intercept join to update roomMap
  for (const s of sockets) {
    const origJoin = s.join;
    s.join = (room) => {
      origJoin(room);
      if (!roomMap.has(room)) roomMap.set(room, new Set());
      roomMap.get(room).add(s.id);
    };
  }

  return {
    sockets: {
      sockets: socketMap,
      adapter: { rooms: roomMap },
    },
    to: (room) => ({
      emit: (event, data) => {
        const ids = roomMap.get(room) || new Set();
        for (const id of ids) socketMap.get(id)?.emit(event, data);
      },
    }),
  };
};

describe('MatchPublisher ordered replay/live handoff', () => {
  it('delivers zero gaps and zero duplicates when live balls arrive during replay', async () => {
    const publisher = new MatchPublisher();
    const s1 = createMockSocket('sock-1');
    const io = createMockIo([s1]);
    publisher.attachIo(io);

    // Client reconnects with since=2 while DB has balls 3,4,5
    publisher.beginReplay('demo', s1, 2);

    // Replay sends balls 3 and 4
    publisher.sendReplayBall('demo', s1.id, { seq: 3, runs: 1 });
    publisher.sendReplayBall('demo', s1.id, { seq: 4, runs: 4 });

    // RACE: Live balls 5 and 6 arrive BEFORE replay completes! (5 overlaps DB replay!)
    await publisher.publishBall('demo', { seq: 5, runs: 0 });
    await publisher.publishBall('demo', { seq: 6, runs: 6 });

    // DB replay finishes with ball 5
    publisher.sendReplayBall('demo', s1.id, { seq: 5, runs: 0 });

    // Atomic drain & switch to live room
    publisher.completeReplay('demo', s1);

    // Subsequent live ball 7 arrives
    await publisher.publishBall('demo', { seq: 7, runs: 2 });

    const receivedSeqs = s1.events.filter((e) => e.event === 'ball').map((e) => e.data.seq);
    expect(receivedSeqs).toEqual([3, 4, 5, 6, 7]);
  });

  it('prevents duplicate broadcasts across multiple live sockets', async () => {
    const publisher = new MatchPublisher();
    const s1 = createMockSocket('sock-1');
    const s2 = createMockSocket('sock-2');
    publisher.attachIo(createMockIo([s1, s2]));

    publisher.beginReplay('demo', s1, 0);
    publisher.completeReplay('demo', s1);
    publisher.beginReplay('demo', s2, 0);
    publisher.completeReplay('demo', s2);

    await publisher.publishBall('demo', { seq: 1, runs: 1 });
    await publisher.publishBall('demo', { seq: 2, runs: 4 });
    // Duplicate publish attempt should be ignored
    await publisher.publishBall('demo', { seq: 2, runs: 4 });
    await publisher.publishBall('demo', { seq: 3, runs: 6 });

    expect(s1.events.filter((e) => e.event === 'ball').map((e) => e.data.seq)).toEqual([1, 2, 3]);
    expect(s2.events.filter((e) => e.event === 'ball').map((e) => e.data.seq)).toEqual([1, 2, 3]);
  });
});

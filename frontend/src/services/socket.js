import { io } from 'socket.io-client';
import { getStoredToken } from './api';

const WS_URL = import.meta.env.VITE_WS_URL || undefined;

/**
 * Creates a Socket.IO client connecting to the required `/ws` path.
 * Authenticates via HttpOnly cookie OR handshake `auth.token` (never in URL).
 */
export const createMatchSocket = ({ matchId, since = 0 }) => {
  const token = getStoredToken();

  return io(WS_URL, {
    path: '/ws',
    withCredentials: true,
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 5000,
    auth: token ? { token } : undefined,
    query: {
      matchId,
      since: String(since),
    },
  });
};

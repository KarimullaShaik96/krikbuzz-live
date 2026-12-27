import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { MessageSquare, Send, ShieldCheck } from 'lucide-react';
import toast from 'react-hot-toast';
import { matchApi, extractErrorMessage } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { formatShortTime } from '../utils/format';

export const FanChatPanel = ({ matchId = 'demo', messages = [], setMessages, heightClass = 'h-80' }) => {
  const { isAuthenticated, user } = useAuth();
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState(null);
  const bottomRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [messages.length]);

  const handleSend = async (e) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed) return;
    if (!isAuthenticated) {
      toast.error('Please log in to join the live fan chat.');
      return;
    }

    setErrorMsg(null);
    try {
      setSending(true);
      const res = await matchApi.sendChat(matchId, trimmed);
      setText('');
      if (res?.message && setMessages) {
        setMessages((prev) => {
          if (prev.some((m) => m.id === res.message.id)) return prev;
          return [...prev, res.message].slice(-120);
        });
      }
    } catch (err) {
      const msg = extractErrorMessage(err, 'Failed to send message.');
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="kb-card flex flex-col overflow-hidden">
      <div className="flex items-center justify-between border-b border-navy-800 px-5 py-3.5">
        <h3 className="flex items-center gap-2 font-display text-base font-bold text-white">
          <MessageSquare className="h-4 w-4 text-live-400" />
          Live Fan Chat
        </h3>
        <span className="inline-flex items-center gap-1 rounded-full bg-live-500/10 px-2.5 py-0.5 text-[11px] font-medium text-live-400">
          <ShieldCheck className="h-3 w-3" /> AI Moderated
        </span>
      </div>

      <div className={`flex-1 overflow-y-auto px-4 py-3 space-y-2.5 ${heightClass}`} role="log" aria-live="polite">
        {messages.length === 0 ? (
          <div className="flex h-full items-center justify-center text-center text-xs text-slate-500">
            Be the first fan to cheer in this match!
          </div>
        ) : (
          messages.map((msg) => {
            const isMine = user && msg.userId === user.id;
            return (
              <div
                key={msg.id}
                className={`rounded-xl border px-3 py-2 text-sm ${
                  isMine
                    ? 'ml-6 border-live-500/30 bg-live-500/10'
                    : 'mr-6 border-navy-800 bg-navy-950/70'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-semibold text-slate-200">
                    {msg.username}
                    {msg.role === 'admin' && (
                      <span className="ml-1.5 rounded bg-amber-500/20 px-1 py-0.2 text-[10px] font-bold text-amber-300">
                        ADMIN
                      </span>
                    )}
                  </span>
                  <span className="text-slate-500">{formatShortTime(msg.createdAt)}</span>
                </div>
                <p className="mt-1 break-words text-xs leading-relaxed text-slate-300">{msg.text}</p>
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      <div className="border-t border-navy-800 bg-navy-950/50 p-3">
        {errorMsg && (
          <div className="mb-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-1.5 text-xs text-red-300">
            {errorMsg}
          </div>
        )}
        {isAuthenticated ? (
          <form onSubmit={handleSend} className="flex items-center gap-2">
            <input
              type="text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={300}
              placeholder="Cheer for your team... (max 5 msgs / 10s)"
              aria-label="Chat message"
              className="kb-input flex-1 py-2"
            />
            <button
              type="submit"
              disabled={sending || !text.trim()}
              aria-label="Send message"
              className="kb-btn-primary px-3.5 py-2"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        ) : (
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Log in to chat with other fans</span>
            <Link to="/login" className="font-semibold text-live-400 hover:underline">
              Sign in →
            </Link>
          </div>
        )}
      </div>
    </div>
  );
};

import React from 'react';
import { MessageSquare, ShieldCheck } from 'lucide-react';
import { useMatchRealtime } from '../hooks/useMatchRealtime';
import { FanChatPanel } from '../components/FanChatPanel';

export const FanChatPage = () => {
  const { match, chatMessages, setChatMessages } = useMatchRealtime('demo');

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-live-400">
            <MessageSquare className="h-3.5 w-3.5" /> Fan Community
          </p>
          <h1 className="font-display text-3xl font-bold text-white">Live Match Chat</h1>
          <p className="mt-1 text-sm text-slate-400">
            React to every boundary and wicket with fans watching {match?.title || 'India vs Australia'}.
          </p>
        </div>
        <div className="inline-flex items-center gap-1.5 rounded-full border border-live-500/30 bg-live-500/10 px-3 py-1 text-xs text-live-400">
          <ShieldCheck className="h-3.5 w-3.5" /> Max 5 msgs / 10s · AI Moderated
        </div>
      </div>

      <FanChatPanel
        matchId="demo"
        messages={chatMessages}
        setMessages={setChatMessages}
        heightClass="h-[28rem]"
      />
    </div>
  );
};

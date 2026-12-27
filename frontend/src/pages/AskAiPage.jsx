import React from 'react';
import { Sparkles } from 'lucide-react';
import { AskMatchPanel } from '../components/AskMatchPanel';

export const AskAiPage = () => (
  <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
    <div className="text-center space-y-2 py-2">
      <div className="inline-flex items-center gap-1.5 rounded-full border border-live-500/30 bg-live-500/10 px-3 py-1 text-xs font-semibold text-live-400">
        <Sparkles className="h-3.5 w-3.5" /> AI Match Intelligence
      </div>
      <h1 className="font-display text-4xl font-bold tracking-tight text-white">ASK THE MATCH</h1>
      <p className="mx-auto max-w-xl text-sm text-slate-400 sm:text-base">
        Your intelligent cricket companion. Ask questions and get answers based on actual match data.
      </p>
    </div>

    <AskMatchPanel matchId="demo" />
  </div>
);

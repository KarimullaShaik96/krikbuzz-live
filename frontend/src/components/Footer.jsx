import React from 'react';
import { Link } from 'react-router-dom';
import { Logo } from './Logo';

export const Footer = () => (
  <footer className="mt-20 border-t border-navy-800/80 bg-navy-950/90">
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="grid gap-8 md:grid-cols-4">
        <div className="md:col-span-2 space-y-3">
          <Logo />
          <p className="max-w-md text-sm text-slate-400">
            Every Ball. Every Fan. Every Moment. Powered by AI. A real-time cricket match centre
            with persistent PostgreSQL scoring, ordered WebSocket streaming, live predictions, and
            database-grounded AI insights.
          </p>
        </div>

        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-300">Platform</h3>
          <ul className="mt-3 space-y-2 text-sm text-slate-400">
            <li><Link to="/match/demo" className="hover:text-live-400 transition-colors">Live Match Centre</Link></li>
            <li><Link to="/predictions" className="hover:text-live-400 transition-colors">Smart Predictions</Link></li>
            <li><Link to="/leaderboard" className="hover:text-live-400 transition-colors">Leaderboard</Link></li>
            <li><Link to="/ask-ai" className="hover:text-live-400 transition-colors">Ask the Match AI</Link></li>
          </ul>
        </div>

        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-300">Company</h3>
          <ul className="mt-3 space-y-2 text-sm text-slate-400">
            <li><Link to="/#features" className="hover:text-live-400 transition-colors">About &amp; Features</Link></li>
            <li><a href="mailto:support@krikbuzz.live" className="hover:text-live-400 transition-colors">Contact</a></li>
            <li><Link to="/privacy" className="hover:text-live-400 transition-colors">Privacy Policy</Link></li>
            <li><Link to="/terms" className="hover:text-live-400 transition-colors">Terms &amp; Conditions</Link></li>
          </ul>
        </div>
      </div>

      <div className="mt-10 flex flex-col items-center justify-between gap-4 border-t border-navy-800 pt-6 text-xs text-slate-500 sm:flex-row">
        <span>&copy; {new Date().getFullYear()} Krikbuzz Live. All rights reserved.</span>
        <span>Built with React, Node.js, Socket.IO, PostgreSQL, Prisma &amp; Google Gemini</span>
      </div>
    </div>
  </footer>
);

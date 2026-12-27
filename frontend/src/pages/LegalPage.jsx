import React from 'react';

export const LegalPage = ({ type = 'privacy' }) => {
  const isPrivacy = type === 'privacy';
  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="kb-card p-8 space-y-4">
        <h1 className="font-display text-3xl font-bold text-white">
          {isPrivacy ? 'Privacy Policy' : 'Terms & Conditions'}
        </h1>
        <p className="text-sm leading-relaxed text-slate-300">
          {isPrivacy
            ? 'Krikbuzz Live stores only the account details required for authentication, prediction scoring, leaderboard rankings, and moderated fan chat. Passwords are hashed using bcrypt. API keys and database credentials are kept strictly server-side.'
            : 'By using Krikbuzz Live, fans agree to follow respectful community standards in live chat. Automated AI moderation blocks abusive, threatening, or spam messages. Predictions are for entertainment and leaderboard competition only—no real-money wagering is offered.'}
        </p>
        <p className="text-xs text-slate-500">Last updated: {new Date().getFullYear()}</p>
      </div>
    </div>
  );
};

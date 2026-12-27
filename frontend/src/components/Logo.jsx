import React from 'react';
import { Link } from 'react-router-dom';

export const Logo = ({ size = 'md', to = '/' }) => {
  const iconSize = size === 'lg' ? 'h-10 w-10' : 'h-8 w-8';
  const textSize = size === 'lg' ? 'text-xl' : 'text-lg';

  const content = (
    <span className="inline-flex items-center gap-2.5 select-none">
      <svg className={iconSize} viewBox="0 0 64 64" fill="none" aria-hidden="true">
        <rect width="64" height="64" rx="16" fill="#101828" />
        <rect x="2" y="2" width="60" height="60" rx="14" stroke="#22C55E" strokeOpacity="0.45" strokeWidth="2.5" />
        <circle cx="32" cy="32" r="17" fill="#16A34A" />
        <path d="M22 20C28 25 28 39 22 44" stroke="#FFFFFF" strokeWidth="2.6" strokeLinecap="round" />
        <path d="M42 20C36 25 36 39 42 44" stroke="#FFFFFF" strokeWidth="2.6" strokeLinecap="round" />
        <circle cx="48" cy="15" r="5" fill="#4ADE80" />
      </svg>
      <span className={`font-display font-bold tracking-tight text-white ${textSize}`}>
        KRIKBUZZ <span className="text-live-400">LIVE</span>
      </span>
    </span>
  );

  if (!to) return content;
  return (
    <Link to={to} className="focus:outline-none focus:ring-2 focus:ring-live-400/50 rounded-lg">
      {content}
    </Link>
  );
};

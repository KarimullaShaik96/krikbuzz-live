import React from 'react';
import { getBallBadgeLabel, getBallBadgeStyle } from '../utils/format';

export const BallBadge = ({ ball, size = 'md' }) => {
  const dims = size === 'sm' ? 'h-7 min-w-[28px] px-1.5 text-xs' : 'h-9 min-w-[36px] px-2 text-xs';
  const label = getBallBadgeLabel(ball);
  const style = getBallBadgeStyle(ball);

  return (
    <span
      title={`Over ${ball.over}.${ball.ball} — ${ball.batterName} vs ${ball.bowlerName} (${ball.runs} run${ball.runs === 1 ? '' : 's'}${ball.wicket ? ', WICKET' : ''})`}
      aria-label={`Over ${ball.over}.${ball.ball}: ${ball.wicket ? 'Wicket' : `${ball.runs} runs`}`}
      className={`inline-flex items-center justify-center rounded-full border font-mono font-bold transition-transform duration-150 ${dims} ${style}`}
    >
      {label}
    </span>
  );
};

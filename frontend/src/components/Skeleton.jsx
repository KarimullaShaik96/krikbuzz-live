import React from 'react';

export const Skeleton = ({ className = '' }) => (
  <div className={`animate-pulse rounded-xl bg-navy-800/80 ${className}`} aria-hidden="true" />
);

export const MatchCentreSkeleton = () => (
  <div className="space-y-6" aria-busy="true" aria-label="Loading live match data">
    <Skeleton className="h-44 w-full rounded-2xl" />
    <div className="grid gap-6 lg:grid-cols-3">
      <div className="space-y-6 lg:col-span-2">
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-56 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
      <div className="space-y-6">
        <Skeleton className="h-72 w-full" />
        <Skeleton className="h-72 w-full" />
      </div>
    </div>
  </div>
);

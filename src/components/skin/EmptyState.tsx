'use client';

import { ReactNode } from 'react';

// K5b V1 · Empty-state contract per D316 clause 5.
// Centered icon · primary title · secondary hint · optional CTA slot.

type Props = {
  icon?: ReactNode;
  title: string;
  hint?: string;
  cta?: ReactNode;
  className?: string;
};

export default function EmptyState({ icon, title, hint, cta, className }: Props) {
  return (
    <div
      role="status"
      className={`flex flex-col items-center justify-center text-center px-4 py-8 gap-3 ${className ?? ''}`}
    >
      {icon && (
        <div aria-hidden="true" className="text-secondary opacity-70">
          {icon}
        </div>
      )}
      <p className="text-primary text-base font-medium">{title}</p>
      {hint && <p className="text-secondary text-xs max-w-md">{hint}</p>}
      {cta && <div className="mt-2">{cta}</div>}
    </div>
  );
}

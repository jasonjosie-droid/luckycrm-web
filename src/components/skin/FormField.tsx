'use client';

import { ReactNode, cloneElement, isValidElement, useId } from 'react';

// K5b V1 · Unified label/input/hint/error contract per D316 clause 5.
// Consumes ONLY Tier 2 semantic tokens (text-primary · text-secondary · border-input · status-bad-fg).
// `children` receives the raw input element; the field wires `id` + `aria-describedby` + `aria-invalid`.

type Props = {
  label: string;
  hint?: string;
  error?: string;
  required?: boolean;
  children: ReactNode;
  className?: string;
};

export default function FormField({ label, hint, error, required, children, className }: Props) {
  const inputId = useId();
  const hintId = hint ? `${inputId}-hint` : undefined;
  const errorId = error ? `${inputId}-err` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined;

  const child = isValidElement(children)
    ? cloneElement(children as React.ReactElement<Record<string, unknown>>, {
        id: inputId,
        'aria-describedby': describedBy,
        'aria-invalid': error ? true : undefined,
        'aria-required': required || undefined,
      })
    : children;

  return (
    <div className={'flex flex-col gap-2 ' + (className ?? '')}>
      <label htmlFor={inputId} className="text-primary text-xs font-medium">
        {label}
        {required && <span aria-hidden="true" className="text-status-bad-fg ml-0.5">*</span>}
      </label>
      {child}
      {hint && !error && (
        <p id={hintId} className="text-secondary text-xs">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} role="alert" className="text-status-bad-fg text-xs">
          {error}
        </p>
      )}
    </div>
  );
}

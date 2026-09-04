'use client';

import { useEffect, useRef, useState, KeyboardEvent } from 'react';

type Props = {
  value: string | null | undefined;
  disabled: boolean;
  onCommit: (newValue: string) => void | Promise<void>;
  format?: (raw: string | null | undefined) => string;
  className?: string;
  inputType?: 'text' | 'number';
};

export default function EditableCell({
  value,
  disabled,
  onCommit,
  format,
  className,
  inputType = 'text',
}: Props) {
  const [editing, setEditing] = useState(false);
  const [local, setLocal] = useState<string>(value == null ? '' : String(value));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!editing) setLocal(value == null ? '' : String(value));
  }, [value, editing]);

  useEffect(() => {
    if (editing && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [editing]);

  function beginEdit() {
    if (disabled || saving) return;
    setError(null);
    setLocal(value == null ? '' : String(value));
    setEditing(true);
  }

  function cancel() {
    setLocal(value == null ? '' : String(value));
    setEditing(false);
    setError(null);
  }

  async function commit() {
    const original = value == null ? '' : String(value);
    if (local === original) {
      setEditing(false);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onCommit(local);
      setEditing(false);
    } catch (e) {
      setError(String((e as Error)?.message || e));
      setLocal(original);
    } finally {
      setSaving(false);
    }
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter') {
      e.preventDefault();
      void commit();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      cancel();
    }
  }

  const display = format ? format(value) : value == null ? '' : String(value);

  if (editing) {
    return (
      <span className={className} style={{ display: 'inline-flex', alignItems: 'center', gap: 4, width: '100%' }}>
        <input
          ref={inputRef}
          type={inputType}
          value={local}
          onChange={(e) => setLocal(e.target.value)}
          onKeyDown={onKeyDown}
          onBlur={() => void commit()}
          disabled={saving}
          style={{
            width: '100%',
            padding: '2px 6px',
            border: '1px solid var(--action)',
            borderRadius: 'var(--radius-selector)',
            fontSize: 12,
            background: 'var(--surface-panel)',
            color: 'var(--text-primary)',
            outline: 'none',
          }}
        />
        {saving && <span style={{ fontSize: 10, opacity: 0.6 }}>…</span>}
        {error && <span title={error} style={{ fontSize: 10, color: 'var(--state-bad)' }}>!</span>}
      </span>
    );
  }

  return (
    <span
      className={className}
      onClick={beginEdit}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === 'F2') {
          e.preventDefault();
          beginEdit();
        }
      }}
      tabIndex={disabled ? -1 : 0}
      title={disabled ? undefined : 'Click hoặc Enter để sửa'}
      style={{
        display: 'inline-block',
        width: '100%',
        cursor: disabled ? 'default' : 'text',
        opacity: disabled ? 0.85 : 1,
        outline: 'none',
      }}
    >
      {display || (disabled ? '' : <span style={{ opacity: 0.4 }}>—</span>)}
    </span>
  );
}

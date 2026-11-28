import { useId, useRef } from 'react';
import type { ResponseSpec } from '../engine/types';
import { normalizeMath, parse } from '../engine/mathcore';
import { MathText, TeX } from './MathText';

export type InputValue = string | number | string[] | null;

const SYMBOLS: Record<string, { label: string; insert: string }[]> = {
  number: [
    { label: '/', insert: '/' },
    { label: '√', insert: 'sqrt(' },
    { label: 'π', insert: 'pi' },
  ],
  expression: [
    { label: 'xʸ', insert: '^' },
    { label: '( )', insert: '()' },
    { label: '/', insert: '/' },
    { label: '√', insert: 'sqrt(' },
  ],
  equation: [
    { label: '=', insert: ' = ' },
    { label: 'xʸ', insert: '^' },
    { label: '( )', insert: '()' },
    { label: '/', insert: '/' },
  ],
  inequality: [
    { label: '≤', insert: ' <= ' },
    { label: '≥', insert: ' >= ' },
    { label: '<', insert: ' < ' },
    { label: '>', insert: ' > ' },
  ],
};

function preview(spec: ResponseSpec, raw: string): string | null {
  if (!raw.trim()) return null;
  try {
    if (spec.type === 'equation' || spec.type === 'inequality') {
      const s = normalizeMath(raw);
      const parts = s.split(/(<=|>=|<|>|=)/);
      if (parts.length !== 3) return null;
      const op = { '<=': '\\le', '>=': '\\ge', '<': '<', '>': '>', '=': '=' }[parts[1]]!;
      return `${parse(parts[0]).toTex({ parenthesis: 'keep', implicit: 'hide' })} ${op} ${parse(parts[2]).toTex({ parenthesis: 'keep', implicit: 'hide' })}`;
    }
    if (spec.type === 'expression' || spec.type === 'number') {
      if (spec.type === 'number' && /^-?\d+(\.\d+)?$/.test(raw.trim())) return null;
      return parse(normalizeMath(raw.replace(/^\$/, ''))).toTex({ parenthesis: 'keep', implicit: 'hide' });
    }
  } catch {
    return null;
  }
  return null;
}

function TextMath({ spec, value, onChange, onSubmit, disabled, label }: { spec: ResponseSpec; value: string; onChange: (v: string) => void; onSubmit: () => void; disabled?: boolean; label: string }) {
  const ref = useRef<HTMLInputElement>(null);
  const id = useId();
  const syms = SYMBOLS[spec.type] ?? [];
  const tex = preview(spec, value);
  const insert = (t: string) => {
    const el = ref.current;
    if (!el) return;
    const a = el.selectionStart ?? value.length;
    const b = el.selectionEnd ?? value.length;
    const next = value.slice(0, a) + t + value.slice(b);
    onChange(next);
    requestAnimationFrame(() => {
      el.focus();
      const pos = a + (t === '()' ? 1 : t.length);
      el.setSelectionRange(pos, pos);
    });
  };
  const placeholder = {
    number: 'e.g. 12, 3/4, 0.75',
    expression: 'e.g. 3x + 2',
    equation: 'e.g. 2x + 3 = 11',
    inequality: 'e.g. 4x + 1 <= 9',
    ratio: 'e.g. 4:5',
    set: 'e.g. 1, 2, 3',
  }[spec.type as string];
  return (
    <div className="math-input">
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <div className="math-input-row">
        <input
          id={id}
          ref={ref}
          value={value}
          disabled={disabled}
          placeholder={placeholder}
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          inputMode={spec.type === 'number' ? 'decimal' : 'text'}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && !disabled && onSubmit()}
        />
        {spec.type === 'number' && spec.unit && <span className="unit">{spec.unit}</span>}
      </div>
      {!disabled && syms.length > 0 && (
        <div className="symbol-bar" aria-label="Insert symbol">
          {syms.map((s) => (
            <button type="button" key={s.label} className="sym" onClick={() => insert(s.insert)} tabIndex={-1}>
              {s.label}
            </button>
          ))}
        </div>
      )}
      {tex && (
        <div className="preview" aria-live="polite">
          <span className="muted small">Preview:</span> <TeX tex={tex} />
        </div>
      )}
    </div>
  );
}

export function ResponseInput({
  spec,
  value,
  onChange,
  onSubmit,
  disabled,
  eliminated = [],
  label = 'Your answer',
}: {
  spec: ResponseSpec;
  value: InputValue;
  onChange: (v: InputValue) => void;
  onSubmit: () => void;
  disabled?: boolean;
  eliminated?: number[];
  label?: string;
}) {
  const name = useId();
  if (spec.type === 'choice') {
    return (
      <fieldset className="choices" disabled={disabled}>
        <legend className="sr-only">{label}</legend>
        {spec.options.map((o, i) => (
          <label key={i} className={`choice ${value === i ? 'selected' : ''} ${eliminated.includes(i) ? 'eliminated' : ''}`}>
            <input type="radio" name={name} checked={value === i} disabled={eliminated.includes(i)} onChange={() => onChange(i)} />
            <MathText text={o.text} inline />
          </label>
        ))}
      </fieldset>
    );
  }
  if (spec.type === 'tuple') {
    const arr = Array.isArray(value) ? value : spec.labels.map(() => '');
    return (
      <div className="tuple">
        {spec.labels.map((l, i) => (
          <label key={i} className="tuple-cell">
            <span className="tuple-label">
              <MathText text={l} inline />
            </span>
            <input
              value={arr[i] ?? ''}
              disabled={disabled}
              autoComplete="off"
              spellCheck={false}
              inputMode="decimal"
              onChange={(e) => {
                const next = [...arr];
                next[i] = e.target.value;
                onChange(next);
              }}
              onKeyDown={(e) => e.key === 'Enter' && !disabled && onSubmit()}
            />
          </label>
        ))}
      </div>
    );
  }
  return <TextMath spec={spec} value={typeof value === 'string' ? value : ''} onChange={onChange} onSubmit={onSubmit} disabled={disabled} label={label} />;
}

export function isEmpty(spec: ResponseSpec, v: InputValue) {
  if (spec.type === 'choice') return typeof v !== 'number';
  if (spec.type === 'tuple') return !Array.isArray(v) || v.some((x) => !x?.trim());
  return typeof v !== 'string' || !v.trim();
}

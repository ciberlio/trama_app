import React, { useEffect, useRef, useState } from 'react';
import { formatEsArNumber, parseEsArNumericInput } from '../../utils/numberFormat';
import { useRegisterFlush } from './flushRegistry';

export interface FormattedNumberInputProps {
  value: number | string | null | undefined;
  readOnly: boolean;
  placeholder?: string;
  className?: string;
  style?: React.CSSProperties;
  onCommit: (nextValue: number | '') => void;
}

function normalizeNumericProp(raw: number | string | null | undefined): number | '' {
  if (raw === '' || raw === null || raw === undefined) return '';
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw)) return '';
    return Math.abs(raw) < 1e-9 ? 0 : raw;
  }
  const parsed = parseEsArNumericInput(raw);
  return parsed === null ? '' : parsed;
}

/**
 * Input numérico `es-AR` para tablas del Lienzo (`O-A1` + GEMINI.md §4.10):
 * - En reposo muestra formato legible (`2.400.000`, `0,245`) alineado a la derecha (`tabular-nums`).
 * - Al enfocar edita desde el `number` crudo (`2400000`, `0,245`) sin puntos de miles.
 * - Guarda `isDirtyRef` para que el `flush()` en desmontaje sea 100% no-op en celdas no editadas.
 */
export const FormattedNumberInput: React.FC<FormattedNumberInputProps> = ({
  value,
  readOnly,
  placeholder = '0',
  className,
  style,
  onCommit,
}) => {
  const normalized = normalizeNumericProp(value);
  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState('');
  const draftRef = useRef('');
  const isDirtyRef = useRef(false);
  const lastCommittedRef = useRef<number | ''>(normalized);
  const onCommitRef = useRef(onCommit);
  const readOnlyRef = useRef(readOnly);

  onCommitRef.current = onCommit;
  readOnlyRef.current = readOnly;

  useEffect(() => {
    if (!focused && !isDirtyRef.current) {
      lastCommittedRef.current = normalized;
    }
  }, [normalized, focused]);

  const commitDraft = () => {
    if (readOnlyRef.current || !isDirtyRef.current) return;
    isDirtyRef.current = false;
    const parsed = parseEsArNumericInput(draftRef.current);
    if (parsed === null) {
      // Texto inválido: restaurar silenciosamente al último valor válido
      return;
    }
    if (!Object.is(parsed, lastCommittedRef.current)) {
      lastCommittedRef.current = parsed;
      onCommitRef.current(parsed);
    }
  };

  useRegisterFlush(commitDraft);

  const displayValue =
    focused && !readOnly ? draft : formatEsArNumber(normalized);

  return (
    <input
      type="text"
      size={1}
      inputMode="decimal"
      className={className}
      style={{
        minWidth: 0,
        textAlign: 'right',
        fontVariantNumeric: 'tabular-nums',
        ...style,
      }}
      value={displayValue}
      readOnly={readOnly}
      placeholder={placeholder}
      onPointerDown={(e) => e.stopPropagation()}
      onFocus={() => {
        if (readOnly) return;
        const editable =
          typeof normalized === 'number' ? String(normalized).replace('.', ',') : '';
        draftRef.current = editable;
        isDirtyRef.current = false;
        setDraft(editable);
        setFocused(true);
      }}
      onChange={(e) => {
        if (readOnly) return;
        draftRef.current = e.target.value;
        isDirtyRef.current = true;
        setDraft(e.target.value);
      }}
      onBlur={() => {
        commitDraft();
        setFocused(false);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.currentTarget.blur();
        } else if (e.key === 'Escape') {
          isDirtyRef.current = false;
          setFocused(false);
          e.currentTarget.blur();
        }
      }}
    />
  );
};

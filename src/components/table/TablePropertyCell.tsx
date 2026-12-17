import React, { useState } from 'react';
import type { CardProperty, CardPropertyType, WeaveCardNode, WeaveEdge } from '../../data/store';
import { t } from '../../i18n/es';
import {
  PROPERTY_TYPE_OPTIONS,
  computeSystemPropertyDisplay,
  findCardProperty,
  isSystemPropertyType,
  upsertCardPropertyValue,
  type TablePropertyColDef,
} from '../../utils/cardProperties';
import { toSafeExternalHref } from '../../utils/urlSafety';
import { UrlQuickPreviewButton } from '../web/WebQuickPreviewContext';

const ADD_NEW_OPTION_SENTINEL = '__ADD_NEW__';

interface TablePropertyCellProps {
  node: WeaveCardNode;
  allNodes: WeaveCardNode[];
  edges: WeaveEdge[];
  colDef: TablePropertyColDef;
  onUpdateProperties: (nodeId: string, nextProps: CardProperty[]) => void;
}

export const TablePropertyCell: React.FC<TablePropertyCellProps> = ({
  node,
  allNodes,
  edges,
  colDef,
  onUpdateProperties,
}) => {
  const [addingOption, setAddingOption] = useState(false);
  const [newOptionDraft, setNewOptionDraft] = useState('');
  const prop = findCardProperty(node, colDef.name);
  const effectiveType = prop?.type ?? colDef.type;

  const commitValue = (
    nextValue: string | number | boolean | string[],
    extraOptions?: string[]
  ) => {
    const nextProps = upsertCardPropertyValue(
      node,
      { ...colDef, type: effectiveType },
      nextValue,
      extraOptions
    );
    onUpdateProperties(node.id, nextProps);
  };

  if (isSystemPropertyType(effectiveType)) {
    return (
      <td className="py-2.5 px-3 border-r border-border/40 text-[12px] text-muted-foreground">
        {computeSystemPropertyDisplay(node, edges, effectiveType)}
      </td>
    );
  }

  if (effectiveType === 'checkbox') {
    const checked = Boolean(prop?.value);
    return (
      <td className="py-2.5 px-3 border-r border-border/40 text-[12px]">
        <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={checked}
            onChange={(e) => commitValue(e.target.checked)}
            className="rounded border-border text-primary"
          />
          <span className="text-[11px] text-muted-foreground">
            {checked ? 'Sí' : 'No'}
          </span>
        </label>
      </td>
    );
  }

  if (effectiveType === 'number') {
    const strVal =
      prop?.value === undefined || prop?.value === '' ? '' : String(prop.value);
    return (
      <td className="py-2.5 px-3 border-r border-border/40 min-w-[100px]">
        <input
          type="number"
          value={strVal}
          placeholder="0"
          onChange={(e) =>
            commitValue(e.target.value === '' ? '' : Number(e.target.value))
          }
          className="w-full bg-transparent text-[12px] text-foreground outline-none focus:bg-background/70 px-1.5 py-0.5 rounded-lg"
        />
      </td>
    );
  }

  if (effectiveType === 'date') {
    const dateVal = typeof prop?.value === 'string' ? prop.value : '';
    return (
      <td className="py-2.5 px-3 border-r border-border/40">
        <input
          type="date"
          value={dateVal}
          onChange={(e) => commitValue(e.target.value)}
          className="px-2 py-0.5 rounded-lg bg-background border border-border text-[11px]"
        />
      </td>
    );
  }

  if (effectiveType === 'select') {
    const val = typeof prop?.value === 'string' ? prop.value : '';
    const options = Array.from(
      new Set([
        ...(prop?.options ?? colDef.options ?? ['Opción 1', 'Opción 2', 'Opción 3']),
        ...(val ? [val] : []),
      ])
    );
    const confirmNewOption = () => {
      const clean = newOptionDraft.trim();
      if (clean) {
        commitValue(clean, Array.from(new Set([...options, clean])));
      }
      setNewOptionDraft('');
      setAddingOption(false);
    };
    return (
      <td className="py-2.5 px-3 border-r border-border/40 min-w-[130px]">
        {addingOption ? (
          <div className="flex items-center gap-1">
            <input
              type="text"
              autoFocus
              value={newOptionDraft}
              placeholder={t('table.newOptionPlaceholder')}
              onChange={(e) => setNewOptionDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  confirmNewOption();
                } else if (e.key === 'Escape') {
                  e.preventDefault();
                  setNewOptionDraft('');
                  setAddingOption(false);
                }
              }}
              className="w-full min-w-[80px] px-1.5 py-0.5 rounded-lg bg-background border border-primary text-[11px] outline-none"
            />
            <button
              type="button"
              onClick={confirmNewOption}
              aria-label={t('common.save')}
              className="px-1.5 py-0.5 rounded-md bg-primary text-white text-[10.5px] font-bold hover:opacity-90 shrink-0"
            >
              ✓
            </button>
            <button
              type="button"
              onClick={() => {
                setNewOptionDraft('');
                setAddingOption(false);
              }}
              aria-label={t('common.cancel')}
              className="px-1 py-0.5 rounded-md text-muted-foreground hover:bg-black/5 text-[10.5px] font-bold shrink-0"
            >
              ×
            </button>
          </div>
        ) : (
          <select
            value={val}
            onChange={(e) => {
              if (e.target.value === ADD_NEW_OPTION_SENTINEL) {
                setNewOptionDraft('');
                setAddingOption(true);
                return;
              }
              commitValue(e.target.value, options);
            }}
            className="w-full px-2 py-0.5 rounded-lg bg-background border border-border text-[11px] font-medium outline-none"
          >
            <option value="">—</option>
            {options.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
            <option value={ADD_NEW_OPTION_SENTINEL}>{t('table.addSelectOption')}</option>
          </select>
        )}
      </td>
    );
  }

  if (effectiveType === 'multiselect') {
    const selected = Array.isArray(prop?.value) ? prop.value : [];
    const options = Array.from(
      new Set([
        ...(prop?.options ?? colDef.options ?? ['Opción 1', 'Opción 2', 'Opción 3']),
        ...selected,
      ])
    );
    return (
      <td className="py-2.5 px-3 border-r border-border/40 min-w-[160px]">
        <div className="flex flex-wrap gap-1">
          {options.map((opt) => {
            const active = selected.includes(opt);
            return (
              <button
                key={opt}
                type="button"
                onClick={() => {
                  const next = active
                    ? selected.filter((item) => item !== opt)
                    : [...selected, opt];
                  commitValue(next, options);
                }}
                className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border transition-colors ${
                  active
                    ? 'bg-primary/15 border-primary text-primary'
                    : 'bg-background border-border text-muted-foreground hover:text-foreground'
                }`}
              >
                {opt}
              </button>
            );
          })}
        </div>
      </td>
    );
  }

  if (effectiveType === 'relation') {
    const val = typeof prop?.value === 'string' ? prop.value : '';
    const candidates = allNodes.filter((n) => n.id !== node.id && n.kind !== 'widget');
    return (
      <td className="py-2.5 px-3 border-r border-border/40 min-w-[150px]">
        <select
          value={val}
          onChange={(e) => commitValue(e.target.value)}
          className="w-full px-2 py-0.5 rounded-lg bg-background border border-border text-[11px] font-medium outline-none"
        >
          <option value="">—</option>
          {candidates.map((cand) => (
            <option key={cand.id} value={cand.title}>
              {cand.title}
            </option>
          ))}
        </select>
      </td>
    );
  }

  if (effectiveType === 'url') {
    const val = typeof prop?.value === 'string' ? prop.value : '';
    const safeHref = toSafeExternalHref(val);
    return (
      <td className="py-2.5 px-3 border-r border-border/40 min-w-[160px]">
        <div className="flex items-center gap-1">
          <input
            type="url"
            value={val}
            placeholder="https://..."
            onChange={(e) => commitValue(e.target.value)}
            className="flex-1 min-w-0 bg-transparent text-[12px] text-[#3b7a9e] underline-offset-2 outline-none focus:bg-background/70 px-1.5 py-0.5 rounded-lg"
          />
          {safeHref && (
            <>
              <UrlQuickPreviewButton url={safeHref} title={colDef.name} />
              <a
                href={safeHref}
                target="_blank"
                rel="noopener noreferrer"
                title={safeHref}
                className="inline-flex items-center justify-center shrink-0 w-6 h-6 rounded-md text-[#3b7a9e] hover:bg-[#3b7a9e]/15 font-bold text-[12px] no-underline"
              >
                ↗
              </a>
            </>
          )}
        </div>
      </td>
    );
  }

  // text / user
  const strVal =
    prop?.value === undefined || Array.isArray(prop?.value) ? '' : String(prop.value);
  return (
    <td className="py-2.5 px-3 border-r border-border/40 min-w-[140px]">
      <input
        type="text"
        value={strVal}
        placeholder={effectiveType === 'user' ? '@usuario' : 'Escribir...'}
        onChange={(e) => commitValue(e.target.value)}
        className="w-full bg-transparent text-[12px] text-foreground outline-none focus:bg-background/70 px-1.5 py-0.5 rounded-lg"
      />
    </td>
  );
};

interface NewTablePropertyFormProps {
  onCreate: (name: string, type: CardPropertyType) => void;
}

export const NewTablePropertyForm: React.FC<NewTablePropertyFormProps> = ({ onCreate }) => {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [type, setType] = useState<CardPropertyType>('text');

  if (!open) {
    return (
      <div className="pt-1.5 mt-1 border-t border-border/60">
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="w-full px-2.5 py-1.5 rounded-xl bg-primary/12 hover:bg-primary/20 text-primary text-[11px] font-bold flex items-center justify-center gap-1 transition-colors"
        >
          <span>+ Nueva propiedad</span>
        </button>
      </div>
    );
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const chosenOpt = PROPERTY_TYPE_OPTIONS.find((opt) => opt.type === type);
    const finalName = name.trim() || chosenOpt?.label || 'Propiedad';
    onCreate(finalName, type);
    setName('');
    setType('text');
    setOpen(false);
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="pt-2 mt-1.5 border-t border-border/60 space-y-1.5 px-1"
    >
      <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
        Nueva columna de propiedad
      </div>
      <input
        type="text"
        autoFocus
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="Nombre de propiedad"
        className="w-full h-7 px-2 rounded-lg bg-background border border-border text-[11.5px] outline-none focus:border-primary"
      />
      <select
        value={type}
        onChange={(e) => setType(e.target.value as CardPropertyType)}
        className="w-full h-7 px-2 rounded-lg bg-background border border-border text-[11.5px] outline-none focus:border-primary"
      >
        <optgroup label="Editables">
          {PROPERTY_TYPE_OPTIONS.filter((o) => o.group === 'type').map((opt) => (
            <option key={opt.type} value={opt.type}>
              {opt.label}
            </option>
          ))}
        </optgroup>
        <optgroup label="Sistema (solo lectura)">
          {PROPERTY_TYPE_OPTIONS.filter((o) => o.group === 'system').map((opt) => (
            <option key={opt.type} value={opt.type}>
              {opt.label}
            </option>
          ))}
        </optgroup>
      </select>
      <div className="flex items-center justify-end gap-1.5 pt-0.5">
        <button
          type="button"
          onClick={() => {
            setOpen(false);
            setName('');
          }}
          className="px-2 py-1 rounded-lg text-[11px] font-semibold text-muted-foreground hover:bg-black/5"
        >
          Cancelar
        </button>
        <button
          type="submit"
          className="px-2.5 py-1 rounded-lg bg-primary text-white text-[11px] font-semibold hover:opacity-90"
        >
          Crear
        </button>
      </div>
    </form>
  );
};

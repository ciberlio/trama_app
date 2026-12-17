import React, { useEffect, useRef, useState } from 'react';
import { isMediaUri, saveMediaBlob } from '../../data/mediaStore';
import type { CardLabelDef, WeaveCardNode, WeaveSpace } from '../../data/store';
import { useMediaUrl } from '../../hooks/useMediaUrl';
import { getLienzoTypeLabel, t } from '../../i18n/es';
import { tam } from '../../i18n/advancedMapEs';
import type { LienzoObject } from '../../types/lienzo';
import type { ResolvedNudoAction } from '../../types/nudos';
import type { LienzoNudosEvaluation } from '../../utils/nudoEngine';
import {
  computeWidgetTintColors,
  resolveDefaultObjectBorder,
} from '../../utils/lienzoStyleDefaults';
import { remapDarkColor, remapDarkColorOr } from '../../utils/paletteRemap';
import {
  buildMatrixResizePatch,
  clampSwimlaneHeaderSize,
  DEFAULT_MATRIX_2X2_TITLES,
  getDefaultSwimlaneHeaderSize,
  getMatrixSize,
} from '../../utils/lienzoEnhancements';
import { sanitizeHtml } from '../../utils/sanitizeHtml';
import { ChartWidget } from './ChartWidget';
import { DiagramWidget } from './DiagramWidget';
import { EmbedWidget } from './EmbedWidget';
import { useRegisterFlush } from './flushRegistry';
import { NudoAlertsWidget } from './nudos/NudoAlertsWidget';
import { NudoRollupWidget } from './nudos/NudoRollupWidget';
import { NudoTableWidget } from './nudos/NudoTableWidget';
import { PlanningWidget } from './PlanningWidget';
import { ProcessChartWidget } from './ProcessChartWidget';

interface CanvasObjectViewProps {
  obj: LienzoObject;
  selected: boolean;
  readOnly: boolean;
  onPointerDown: (e: React.PointerEvent, id: string) => void;
  onResizeStart?: (e: React.PointerEvent, id: string) => void;
  onUpdate: (id: string, patch: Partial<LienzoObject>) => void;
  renderLiveBlock?: (obj: LienzoObject) => React.ReactNode;
  hiloNodes?: WeaveCardNode[];
  cardLabels?: CardLabelDef[];
  allWeaves?: WeaveSpace[];
  currentHiloId?: string;
  // Nudos reactivos
  allLienzoObjects?: LienzoObject[];
  nudoEval?: LienzoNudosEvaluation;
  onUpdateCard?: (hiloId: string, cardId: string, patch: Partial<WeaveCardNode>) => void;
  onNavigateToHilo?: (hiloId: string) => void;
  onSelectObject?: (id: string) => void;
  onApplyNudoActions?: (actions: ResolvedNudoAction[]) => void;
  // Bloque I — Tarjeta Web Expandible
  isWebExpanded?: boolean;
  onToggleWebExpand?: (id: string, nextExpanded: boolean) => void;
  onOpenWebFocus?: (id: string) => void;
  onEditingWebUrlChange?: (id: string, editing: boolean) => void;
  // Bloque II — Mapa Avanzado
  onSyncAdvancedMap?: (frameId: string) => void;
}

/**
 * Helpers DOM Selection/Range sin `document.execCommand` (prohibido por GEMINI.md §5).
 */
function findClosestBlock(node: Node | null, root: HTMLElement): HTMLElement | null {
  let cur: Node | null = node;
  while (cur && cur !== root) {
    if (
      cur instanceof HTMLElement &&
      /^(P|DIV|H1|H2|H3|H4|H5|H6|LI|BLOCKQUOTE)$/.test(cur.tagName)
    ) {
      return cur;
    }
    cur = cur.parentNode;
  }
  return null;
}

function applyInlineWrap(
  root: HTMLElement,
  tagName: string,
  styleProp?: { key: 'color' | 'backgroundColor'; value: string }
): void {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0) return;
  const range = sel.getRangeAt(0);
  if (!root.contains(range.commonAncestorContainer)) return;

  const wrapper = document.createElement(tagName);
  if (styleProp) {
    wrapper.style[styleProp.key] = styleProp.value;
  }

  if (range.collapsed) {
    wrapper.textContent = '\u200B';
    range.insertNode(wrapper);
    const nextRange = document.createRange();
    nextRange.selectNodeContents(wrapper);
    nextRange.collapse(false);
    sel.removeAllRanges();
    sel.addRange(nextRange);
    return;
  }

  const fragment = range.extractContents();
  wrapper.appendChild(fragment);
  range.insertNode(wrapper);

  const nextRange = document.createRange();
  nextRange.selectNodeContents(wrapper);
  sel.removeAllRanges();
  sel.addRange(nextRange);
}

function applyBlockTag(root: HTMLElement, tagName: 'H2' | 'H3' | 'P'): void {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0) return;
  const range = sel.getRangeAt(0);
  if (!root.contains(range.commonAncestorContainer)) return;

  const block = findClosestBlock(range.startContainer, root);
  const nextEl = document.createElement(tagName);

  if (block && block.parentNode) {
    while (block.firstChild) {
      nextEl.appendChild(block.firstChild);
    }
    block.parentNode.replaceChild(nextEl, block);
  } else {
    const content = range.collapsed ? document.createTextNode('Título') : range.extractContents();
    nextEl.appendChild(content);
    range.insertNode(nextEl);
  }

  const nextRange = document.createRange();
  nextRange.selectNodeContents(nextEl);
  nextRange.collapse(false);
  sel.removeAllRanges();
  sel.addRange(nextRange);
}

function applyList(root: HTMLElement, listTag: 'UL' | 'OL'): void {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0) return;
  const range = sel.getRangeAt(0);
  if (!root.contains(range.commonAncestorContainer)) return;

  const list = document.createElement(listTag);
  const li = document.createElement('li');
  if (range.collapsed) {
    const block = findClosestBlock(range.startContainer, root);
    if (block && block.parentNode && block.tagName !== 'LI') {
      while (block.firstChild) li.appendChild(block.firstChild);
      list.appendChild(li);
      block.parentNode.replaceChild(list, block);
    } else {
      li.textContent = 'Elemento';
      list.appendChild(li);
      range.insertNode(list);
    }
  } else {
    li.appendChild(range.extractContents());
    list.appendChild(li);
    range.insertNode(list);
  }

  const nextRange = document.createRange();
  nextRange.selectNodeContents(li);
  nextRange.collapse(false);
  sel.removeAllRanges();
  sel.addRange(nextRange);
}

function applyTextAlign(root: HTMLElement, align: 'left' | 'center' | 'right'): void {
  const sel = window.getSelection();
  if (sel && sel.rangeCount > 0) {
    const range = sel.getRangeAt(0);
    if (root.contains(range.commonAncestorContainer)) {
      const block = findClosestBlock(range.startContainer, root);
      if (block) {
        block.style.textAlign = align;
        return;
      }
    }
  }
  root.style.textAlign = align;
}

const RichTextBody: React.FC<{
  obj: LienzoObject;
  readOnly: boolean;
  onUpdate: (id: string, patch: Partial<LienzoObject>) => void;
}> = ({ obj, readOnly, onUpdate }) => {
  const editorRef = useRef<HTMLDivElement>(null);
  const defaultHtml = t('lienzo.rt.defaultHtml');
  const lastCommittedRef = useRef<string>(sanitizeHtml(obj.text || defaultHtml));
  const dirtyRef = useRef(false);

  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    const cleanExternal = sanitizeHtml(obj.text || defaultHtml);
    if (document.activeElement !== el && el.innerHTML !== cleanExternal) {
      el.innerHTML = cleanExternal;
      lastCommittedRef.current = cleanExternal;
      dirtyRef.current = false;
    }
  }, [obj.text, defaultHtml]);

  const commit = () => {
    const el = editorRef.current;
    if (!el || !dirtyRef.current) return;
    const clean = sanitizeHtml(el.innerHTML);
    dirtyRef.current = false;
    if (clean !== lastCommittedRef.current) {
      lastCommittedRef.current = clean;
      if (document.activeElement !== el && el.innerHTML !== clean) {
        el.innerHTML = clean;
      }
      onUpdate(obj.id, { text: clean });
    }
  };

  useRegisterFlush(commit);

  const runFormat = (action: () => void) => {
    if (readOnly || !editorRef.current) return;
    editorRef.current.focus();
    action();
    dirtyRef.current = true;
    commit();
  };

  return (
    <div
      style={{ display: 'flex', flexDirection: 'column', height: '100%', gap: 6 }}
      onPointerDown={(e) => e.stopPropagation()}
    >
      {!readOnly && (
        <div className="rt-toolbar">
          <button
            type="button"
            className="rt-btn"
            title={t('lienzo.rt.bold')}
            onMouseDown={(e) => {
              e.preventDefault();
              runFormat(() => editorRef.current && applyInlineWrap(editorRef.current, 'strong'));
            }}
          >
            <b>B</b>
          </button>
          <button
            type="button"
            className="rt-btn"
            title={t('lienzo.rt.italic')}
            onMouseDown={(e) => {
              e.preventDefault();
              runFormat(() => editorRef.current && applyInlineWrap(editorRef.current, 'em'));
            }}
          >
            <i>I</i>
          </button>
          <button
            type="button"
            className="rt-btn"
            title={t('lienzo.rt.underline')}
            onMouseDown={(e) => {
              e.preventDefault();
              runFormat(() => editorRef.current && applyInlineWrap(editorRef.current, 'u'));
            }}
          >
            <u>U</u>
          </button>
          <button
            type="button"
            className="rt-btn"
            title={t('lienzo.rt.strike')}
            onMouseDown={(e) => {
              e.preventDefault();
              runFormat(() => editorRef.current && applyInlineWrap(editorRef.current, 's'));
            }}
          >
            <s>S</s>
          </button>
          <span className="rt-sep" />
          <button
            type="button"
            className="rt-btn"
            title={t('lienzo.rt.h1')}
            onMouseDown={(e) => {
              e.preventDefault();
              runFormat(() => editorRef.current && applyBlockTag(editorRef.current, 'H2'));
            }}
          >
            H1
          </button>
          <button
            type="button"
            className="rt-btn"
            title={t('lienzo.rt.h2')}
            onMouseDown={(e) => {
              e.preventDefault();
              runFormat(() => editorRef.current && applyBlockTag(editorRef.current, 'H3'));
            }}
          >
            H2
          </button>
          <button
            type="button"
            className="rt-btn"
            title={t('lienzo.rt.paragraph')}
            onMouseDown={(e) => {
              e.preventDefault();
              runFormat(() => editorRef.current && applyBlockTag(editorRef.current, 'P'));
            }}
          >
            P
          </button>
          <span className="rt-sep" />
          <button
            type="button"
            className="rt-btn"
            title={t('lienzo.rt.bulletList')}
            onMouseDown={(e) => {
              e.preventDefault();
              runFormat(() => editorRef.current && applyList(editorRef.current, 'UL'));
            }}
          >
            {t('lienzo.rt.bulletLabel')}
          </button>
          <button
            type="button"
            className="rt-btn"
            title={t('lienzo.rt.numberedList')}
            onMouseDown={(e) => {
              e.preventDefault();
              runFormat(() => editorRef.current && applyList(editorRef.current, 'OL'));
            }}
          >
            {t('lienzo.rt.numberedLabel')}
          </button>
          <span className="rt-sep" />
          <button
            type="button"
            className="rt-btn"
            title={t('lienzo.rt.alignLeft')}
            onMouseDown={(e) => {
              e.preventDefault();
              runFormat(() => editorRef.current && applyTextAlign(editorRef.current, 'left'));
            }}
          >
            I
          </button>
          <button
            type="button"
            className="rt-btn"
            title={t('lienzo.rt.alignCenter')}
            onMouseDown={(e) => {
              e.preventDefault();
              runFormat(() => editorRef.current && applyTextAlign(editorRef.current, 'center'));
            }}
          >
            C
          </button>
          <button
            type="button"
            className="rt-btn"
            title={t('lienzo.rt.alignRight')}
            onMouseDown={(e) => {
              e.preventDefault();
              runFormat(() => editorRef.current && applyTextAlign(editorRef.current, 'right'));
            }}
          >
            D
          </button>
          <span className="rt-sep" />
          <input
            type="color"
            className="rt-color"
            title={t('lienzo.rt.textColor')}
            defaultValue="#463f39"
            onChange={(e) => {
              const color = e.target.value;
              runFormat(
                () =>
                  editorRef.current &&
                  applyInlineWrap(editorRef.current, 'span', { key: 'color', value: color })
              );
            }}
          />
          <input
            type="color"
            className="rt-color"
            title={t('lienzo.rt.highlightColor')}
            defaultValue="#f6d57a"
            onChange={(e) => {
              const bg = e.target.value;
              runFormat(
                () =>
                  editorRef.current &&
                  applyInlineWrap(editorRef.current, 'span', { key: 'backgroundColor', value: bg })
              );
            }}
          />
        </div>
      )}
      <div
        ref={editorRef}
        className="rt-editor"
        contentEditable={!readOnly}
        suppressContentEditableWarning
        onInput={() => {
          dirtyRef.current = true;
        }}
        onBlur={commit}
      />
    </div>
  );
};

const DraftTextarea: React.FC<{
  objId: string;
  committedValue: string;
  readOnly: boolean;
  placeholder?: string;
  spellCheck?: boolean;
  style?: React.CSSProperties;
  onCommit: (id: string, value: string) => void;
}> = ({ objId, committedValue, readOnly, placeholder, spellCheck, style, onCommit }) => {
  const [draft, setDraft] = useState(committedValue);
  const draftRef = useRef(draft);
  const committedRef = useRef(committedValue);
  draftRef.current = draft;
  committedRef.current = committedValue;

  useEffect(() => {
    setDraft(committedValue);
  }, [committedValue]);

  const flush = () => {
    if (draftRef.current !== committedRef.current) {
      committedRef.current = draftRef.current;
      onCommit(objId, draftRef.current);
    }
  };

  useRegisterFlush(flush);

  return (
    <textarea
      value={draft}
      readOnly={readOnly}
      spellCheck={spellCheck}
      style={style}
      placeholder={placeholder}
      onPointerDown={(e) => e.stopPropagation()}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={flush}
    />
  );
};

const SwimlanesBody: React.FC<{
  obj: LienzoObject;
  readOnly: boolean;
  onUpdate: (id: string, patch: Partial<LienzoObject>) => void;
}> = ({ obj, readOnly, onUpdate }) => {
  const lanes = obj.rows?.[0] || [
    'Carril 1 — Entrada',
    'Carril 2 — Desarrollo',
    'Carril 3 — Revisión',
  ];
  const orientation = obj.swimlaneOrientation || 'horizontal';
  const committedHeaderSize = clampSwimlaneHeaderSize(
    obj.swimlaneHeaderSize ?? getDefaultSwimlaneHeaderSize(orientation),
    orientation
  );

  const [dragHeaderSize, setDragHeaderSize] = useState<number | null>(null);
  const splitterRef = useRef<{
    pointerId: number;
    startClient: number;
    origSize: number;
    lastSize: number;
    scale: number;
  } | null>(null);

  const activeHeaderSize = dragHeaderSize ?? committedHeaderSize;

  const updateLane = (idx: number, val: string) => {
    onUpdate(obj.id, { rows: [lanes.map((l, i) => (i === idx ? val : l))] });
  };

  const addLane = () => {
    onUpdate(obj.id, { rows: [[...lanes, `Carril ${lanes.length + 1}`]] });
  };

  const removeLane = () => {
    if (lanes.length <= 1) return;
    onUpdate(obj.id, { rows: [lanes.slice(0, -1)] });
  };

  const setOrientation = (next: 'horizontal' | 'vertical') => {
    if (next === orientation) return;
    onUpdate(obj.id, {
      swimlaneOrientation: next,
      swimlaneHeaderSize: getDefaultSwimlaneHeaderSize(next),
    });
  };

  const handleSplitterDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (readOnly || e.button !== 0) return;
    e.stopPropagation();
    const parent = e.currentTarget.parentElement;
    let scale = 1;
    if (parent && parent.offsetWidth > 0) {
      const rect = parent.getBoundingClientRect();
      if (rect.width > 0) scale = rect.width / parent.offsetWidth;
    }
    splitterRef.current = {
      pointerId: e.pointerId,
      startClient: orientation === 'vertical' ? e.clientY : e.clientX,
      origSize: committedHeaderSize,
      lastSize: committedHeaderSize,
      scale: scale || 1,
    };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignorar
    }
  };

  const handleSplitterMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = splitterRef.current;
    if (!st || st.pointerId !== e.pointerId) return;
    e.stopPropagation();
    const curClient = orientation === 'vertical' ? e.clientY : e.clientX;
    const delta = (curClient - st.startClient) / st.scale;
    const nextSize = clampSwimlaneHeaderSize(st.origSize + delta, orientation);
    st.lastSize = nextSize;
    setDragHeaderSize(nextSize);
  };

  const handleSplitterUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = splitterRef.current;
    if (!st || st.pointerId !== e.pointerId) return;
    e.stopPropagation();
    splitterRef.current = null;
    setDragHeaderSize(null);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignorar
    }
    if (st.lastSize !== committedHeaderSize) {
      onUpdate(obj.id, { swimlaneHeaderSize: st.lastSize });
    }
  };

  const isVertical = orientation === 'vertical';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, height: '100%' }}>
      {!readOnly && (
        <div
          style={{
            display: 'flex',
            gap: 4,
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
          onPointerDown={(e) => e.stopPropagation()}
        >
          <div style={{ display: 'flex', gap: 4 }}>
            <button type="button" className="icon-btn-sm" onClick={addLane}>
              {t('lienzo.obj.addLane')}
            </button>
            <button
              type="button"
              className="icon-btn-sm"
              onClick={removeLane}
              disabled={lanes.length <= 1}
            >
              {t('lienzo.obj.removeLane')}
            </button>
          </div>
          <div style={{ display: 'flex', gap: 3 }}>
            <button
              type="button"
              className="icon-btn-sm"
              style={
                !isVertical
                  ? {
                      background: 'var(--action-primary-bg)',
                      color: 'var(--action-primary-text)',
                      borderColor: 'var(--action-primary-bg)',
                    }
                  : undefined
              }
              onClick={() => setOrientation('horizontal')}
            >
              {t('lienzo.swimlanes.horizontal')}
            </button>
            <button
              type="button"
              className="icon-btn-sm"
              style={
                isVertical
                  ? {
                      background: 'var(--action-primary-bg)',
                      color: 'var(--action-primary-text)',
                      borderColor: 'var(--action-primary-bg)',
                    }
                  : undefined
              }
              onClick={() => setOrientation('vertical')}
            >
              {t('lienzo.swimlanes.vertical')}
            </button>
          </div>
        </div>
      )}
      <div
        style={{
          flex: 1,
          minHeight: 0,
          display: 'flex',
          flexDirection: isVertical ? 'row' : 'column',
          gap: 6,
        }}
      >
        {lanes.map((lane, i) => (
          <div
            key={i}
            style={{
              flex: 1,
              minWidth: isVertical ? 96 : 0,
              minHeight: isVertical ? 0 : 42,
              display: 'flex',
              flexDirection: isVertical ? 'column' : 'row',
              border: '1px solid var(--border-subtle)',
              borderRadius: 6,
              overflow: 'hidden',
              background: 'rgba(255, 250, 242, 0.58)',
            }}
          >
            <div
              style={{
                position: 'relative',
                flexShrink: 0,
                width: isVertical ? '100%' : activeHeaderSize,
                height: isVertical ? activeHeaderSize : '100%',
                padding: '6px 8px',
                background: 'var(--bg-surface-2)',
                borderRight: isVertical ? undefined : '1px solid var(--border-subtle)',
                borderBottom: isVertical ? '1px solid var(--border-subtle)' : undefined,
                display: 'flex',
                alignItems: 'stretch',
              }}
              onPointerDown={(e) => e.stopPropagation()}
            >
              <DraftTextarea
                objId={obj.id}
                committedValue={lane}
                readOnly={readOnly}
                placeholder={`Carril ${i + 1}`}
                onCommit={(_id, val) => updateLane(i, val)}
                style={{
                  width: '100%',
                  height: '100%',
                  border: 'none',
                  background: 'transparent',
                  resize: 'none',
                  outline: 'none',
                  color: 'var(--text-primary)',
                  fontSize: 11.5,
                  fontWeight: 600,
                  lineHeight: 1.35,
                  whiteSpace: 'pre-wrap',
                  overflowWrap: 'break-word',
                  wordBreak: 'break-word',
                  overflowY: 'auto',
                  textAlign: isVertical ? 'center' : 'left',
                }}
              />
              {!readOnly && (
                <div
                  className={`swimlane-splitter ${isVertical ? 'vertical' : 'horizontal'}`}
                  title={t('lienzo.swimlanes.resizeHeaderHint')}
                  onPointerDown={handleSplitterDown}
                  onPointerMove={handleSplitterMove}
                  onPointerUp={handleSplitterUp}
                  onPointerCancel={handleSplitterUp}
                />
              )}
            </div>
            <div style={{ flex: 1, pointerEvents: 'none' }} />
          </div>
        ))}
      </div>
    </div>
  );
};

const ShapeEditableBody: React.FC<{
  obj: LienzoObject;
  readOnly: boolean;
  onUpdate: (id: string, patch: Partial<LienzoObject>) => void;
}> = ({ obj, readOnly, onUpdate }) => {
  const committed = obj.text || t('lienzo.add.shape');
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(committed);
  const draftRef = useRef(draft);
  const committedRef = useRef(committed);
  const editingRef = useRef(editing);
  draftRef.current = draft;
  committedRef.current = committed;
  editingRef.current = editing;

  useEffect(() => {
    setDraft(committed);
  }, [committed]);

  const flush = () => {
    if (editingRef.current && draftRef.current !== committedRef.current) {
      committedRef.current = draftRef.current;
      onUpdate(obj.id, { text: draftRef.current });
    }
  };

  useRegisterFlush(flush);

  if (editing && !readOnly) {
    return (
      <input
        type="text"
        autoFocus
        className="obj-shape-input"
        value={draft}
        onPointerDown={(e) => e.stopPropagation()}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => {
          flush();
          setEditing(false);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            flush();
            setEditing(false);
          } else if (e.key === 'Escape') {
            setDraft(committedRef.current);
            setEditing(false);
          }
        }}
      />
    );
  }

  return (
    <span
      style={{ width: '100%', wordBreak: 'break-word' }}
      onDoubleClick={(e) => {
        if (readOnly) return;
        e.stopPropagation();
        setDraft(obj.text || '');
        setEditing(true);
      }}
    >
      {obj.text || t('lienzo.add.shape')}
    </span>
  );
};

const ImageBody: React.FC<{
  obj: LienzoObject;
  readOnly: boolean;
  onUpdate: (id: string, patch: Partial<LienzoObject>) => void;
}> = ({ obj, readOnly, onUpdate }) => {
  const [urlInput, setUrlInput] = useState(
    obj.url &&
      !obj.url.startsWith('data:') &&
      !isMediaUri(obj.url) &&
      obj.url !== 'Local image placeholder'
      ? obj.url
      : ''
  );
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const mediaResolved = useMediaUrl(obj.url);
  const resolvedSrc = isMediaUri(obj.url) ? mediaResolved.url : obj.url;
  const hasImage = Boolean(
    resolvedSrc &&
      (resolvedSrc.startsWith('blob:') ||
        resolvedSrc.startsWith('data:image') ||
        resolvedSrc.startsWith('http://') ||
        resolvedSrc.startsWith('https://'))
  );

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploading(true);
    setUploadError(null);
    try {
      const stored = await saveMediaBlob(file);
      onUpdate(obj.id, { url: stored.uri, title: file.name });
    } catch {
      setUploadError(t('lienzo.img.saveError'));
    } finally {
      setUploading(false);
    }
  };

  return (
    <div
      style={{ display: 'flex', flexDirection: 'column', height: '100%', gap: 6 }}
      onPointerDown={(e) => e.stopPropagation()}
    >
      {isMediaUri(obj.url) && mediaResolved.loading ? (
        <div style={{ padding: 10, fontSize: 11.5, color: 'var(--text-secondary)' }}>
          {t('lienzo.img.loading')}
        </div>
      ) : isMediaUri(obj.url) && mediaResolved.missing ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: 8 }}>
          <div style={{ fontSize: 11.5, color: 'var(--danger-color)' }}>
            {t('lienzo.img.missing')}
          </div>
          {!readOnly && (
            <button type="button" className="icon-btn-sm" onClick={() => onUpdate(obj.id, { url: '' })}>
              {t('lienzo.embed.replace')}
            </button>
          )}
        </div>
      ) : hasImage ? (
        <div style={{ position: 'relative', flex: 1, display: 'flex', flexDirection: 'column', gap: 6 }}>
          <img
            src={resolvedSrc}
            alt={obj.title || t('lienzo.add.image')}
            style={{ width: '100%', height: '100%', objectFit: 'contain', borderRadius: 4, maxHeight: '100%' }}
          />
          {!readOnly && (
            <button
              type="button"
              className="icon-btn-sm"
              style={{ position: 'absolute', top: 4, right: 4 }}
              onClick={() => onUpdate(obj.id, { url: '' })}
            >
              {t('lienzo.embed.replace')}
            </button>
          )}
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: 6 }}>
          <button
            type="button"
            className="tool-btn primary-fill"
            disabled={readOnly || uploading}
            onClick={() => fileRef.current?.click()}
          >
            {uploading ? t('lienzo.img.saving') : t('lienzo.img.upload')}
          </button>
          {uploadError && <div style={{ fontSize: 11, color: 'var(--danger-color)' }}>{uploadError}</div>}
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            style={{ display: 'none' }}
            onChange={handleFile}
          />
          <div style={{ display: 'flex', gap: 4 }}>
            <input
              type="url"
              className="board-title-input"
              placeholder={t('lienzo.img.urlPlaceholder')}
              value={urlInput}
              readOnly={readOnly}
              onChange={(e) => setUrlInput(e.target.value)}
            />
            <button
              type="button"
              className="icon-btn-sm"
              disabled={readOnly || !urlInput.trim()}
              onClick={() => onUpdate(obj.id, { url: urlInput.trim() })}
            >
              {t('lienzo.embed.load')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export const CanvasObjectView: React.FC<CanvasObjectViewProps> = ({
  obj,
  selected,
  readOnly,
  onPointerDown,
  onResizeStart,
  onUpdate,
  renderLiveBlock,
  hiloNodes,
  cardLabels,
  allWeaves,
  currentHiloId,
  allLienzoObjects,
  nudoEval,
  onUpdateCard,
  onNavigateToHilo,
  onSelectObject,
  onApplyNudoActions,
  isWebExpanded = false,
  onToggleWebExpand,
  onOpenWebFocus,
  onEditingWebUrlChange,
  onSyncAdvancedMap,
}) => {
  const isContainer = obj.type === 'frame' || obj.type === 'swimlanes' || obj.type === 'matrix';
  const effectiveReadOnly = readOnly || Boolean(obj.locked);
  const typeLabel = getLienzoTypeLabel(obj.type);
  const hasIncomingNudoData = Boolean(
    nudoEval?.incomingByTargetId[obj.id]?.some(
      (c) => c.kind === 'nudo' && c.nudo?.mode === 'data'
    )
  );
  const defaultBorder = resolveDefaultObjectBorder(obj, hasIncomingNudoData);
  const effectiveBorderColor = remapDarkColor(obj.borderColor) ?? defaultBorder.color;
  const effectiveBorderWidth =
    obj.borderWidth !== undefined ? obj.borderWidth : defaultBorder.width;
  const effectiveBorderStyle =
    obj.borderStyle ||
    ((effectiveBorderWidth !== undefined && effectiveBorderWidth > 0) || effectiveBorderColor
      ? 'solid'
      : undefined);

  const baseStyle: React.CSSProperties = {
    left: obj.x,
    top: obj.y,
    width: obj.width,
    height: obj.height,
    opacity: obj.opacity !== undefined ? obj.opacity / 100 : 1,
    transform: obj.rotation ? `rotate(${obj.rotation}deg)` : undefined,
    borderColor: effectiveBorderColor || undefined,
    borderWidth: effectiveBorderWidth !== undefined ? effectiveBorderWidth : undefined,
    borderStyle: effectiveBorderStyle,
  };
  const textStyle: React.CSSProperties = {
    color: remapDarkColor(obj.textColor) || undefined,
    fontSize: obj.fontSize || undefined,
    textAlign: obj.textAlign || undefined,
    fontWeight: obj.fontWeight || undefined,
  };

  if (obj.type === 'sticky') {
    return (
      <div
        className={`canvas-obj obj-sticky ${selected ? 'selected' : ''}`}
        style={{ ...baseStyle, backgroundColor: remapDarkColorOr(obj.color, '#f6d57a') }}
        onPointerDown={(e) => onPointerDown(e, obj.id)}
      >
        <DraftTextarea
          objId={obj.id}
          committedValue={obj.text || ''}
          readOnly={effectiveReadOnly}
          style={textStyle}
          placeholder={t('lienzo.obj.stickyPlaceholder')}
          onCommit={(id, text) => onUpdate(id, { text })}
        />
        {!effectiveReadOnly && onResizeStart && (
          <div
            className="obj-resize-handle"
            title={t('lienzo.props.resizeSticky')}
            onPointerDown={(e) => onResizeStart(e, obj.id)}
          />
        )}
      </div>
    );
  }

  if (obj.type === 'text') {
    return (
      <div
        className={`canvas-obj obj-text ${selected ? 'selected' : ''}`}
        style={{ ...baseStyle, backgroundColor: remapDarkColor(obj.color) || undefined }}
        onPointerDown={(e) => onPointerDown(e, obj.id)}
      >
        <DraftTextarea
          objId={obj.id}
          committedValue={obj.text || ''}
          readOnly={effectiveReadOnly}
          style={textStyle}
          placeholder={t('lienzo.obj.textPlaceholder')}
          onCommit={(id, text) => onUpdate(id, { text })}
        />
        {!effectiveReadOnly && onResizeStart && (
          <div
            className="obj-resize-handle"
            title={t('lienzo.props.resizeText')}
            onPointerDown={(e) => onResizeStart(e, obj.id)}
          />
        )}
      </div>
    );
  }

  if (obj.type === 'shape') {
    const borderRadius =
      obj.shapeKind === 'ellipse' ? '999px' : obj.shapeKind === 'rounded' ? '14px' : '6px';
    return (
      <div
        className={`canvas-obj obj-shape ${selected ? 'selected' : ''}`}
        style={{
          ...baseStyle,
          ...textStyle,
          backgroundColor: remapDarkColorOr(obj.color, '#f4e8d0'),
          borderRadius,
          clipPath:
            obj.shapeKind === 'diamond'
              ? 'polygon(50% 0%, 100% 50%, 50% 100%, 0% 50%)'
              : undefined,
        }}
        onPointerDown={(e) => onPointerDown(e, obj.id)}
      >
        <ShapeEditableBody obj={obj} readOnly={effectiveReadOnly} onUpdate={onUpdate} />
        {!effectiveReadOnly && onResizeStart && (
          <div
            className="obj-resize-handle"
            title={t('lienzo.props.resizeShape')}
            onPointerDown={(e) => onResizeStart(e, obj.id)}
          />
        )}
      </div>
    );
  }

  if (obj.type === 'frame') {
    const frameBorderColor =
      remapDarkColor(obj.borderColor) ?? remapDarkColor(obj.color) ?? defaultBorder.color ?? '#2a9d8f';
    const frameTint = computeWidgetTintColors(obj.color);
    return (
      <div
        className={`canvas-obj is-container obj-frame-card ${selected ? 'selected' : ''}`}
        style={{
          ...baseStyle,
          borderColor: frameBorderColor,
          borderStyle: obj.borderStyle || 'solid',
        }}
        onPointerDown={(e) => onPointerDown(e, obj.id)}
      >
        <div
          className="obj-widget-head"
          style={
            frameTint.headBg
              ? { backgroundColor: frameTint.headBg, borderBottomColor: frameTint.headBorder }
              : undefined
          }
        >
          <input
            type="text"
            className="container-title-input"
            value={obj.title || t('lienzo.add.frame')}
            readOnly={effectiveReadOnly}
            onPointerDown={(e) => e.stopPropagation()}
            onChange={(e) => onUpdate(obj.id, { title: e.target.value })}
            aria-label={t('lienzo.obj.frameTitleAria')}
          />
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 5, flexShrink: 0 }}>
            {obj.advancedMapFrame && (
              <span className="amap-frame-badge">{tam('amap.frame.badge')}</span>
            )}
            {obj.advancedMapFrame && !effectiveReadOnly && onSyncAdvancedMap && (
              <button
                type="button"
                className="icon-btn-sm amap-frame-sync-btn"
                title={tam('amap.frame.syncTitle')}
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  onSyncAdvancedMap(obj.id);
                }}
              >
                ↻ {tam('amap.frame.syncBtn')}
              </button>
            )}
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--text-muted)' }}>
              {obj.locked ? t('lienzo.lockedTag') : ''}
              {typeLabel}
            </span>
          </div>
        </div>
        <div style={{ flex: 1, pointerEvents: 'none' }} />
        {!effectiveReadOnly && onResizeStart && (
          <div
            className="obj-resize-handle"
            title={t('lienzo.props.resizeFrame')}
            onPointerDown={(e) => onResizeStart(e, obj.id)}
          />
        )}
      </div>
    );
  }

  if (obj.type === 'drawing' && obj.points && obj.points.length > 1) {
    const d = obj.points
      .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x} ${p.y}`)
      .join(' ');
    return (
      <svg
        className={`canvas-obj ${selected ? 'selected' : ''}`}
        style={{ ...baseStyle, boxShadow: 'none', overflow: 'visible' }}
        onPointerDown={(e) => onPointerDown(e, obj.id)}
      >
        <path
          d={d}
          fill="none"
          stroke={remapDarkColorOr(obj.color, '#ee7c2b')}
          strokeWidth={3}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  const isLiveBlock =
    obj.type === 'hilo-view' || obj.type === 'hilo-card' || obj.type === 'hilo-ref';
  const widgetTint = computeWidgetTintColors(obj.color);

  // A-2: en hilo-card mostrar título y etiqueta vivos de la tarjeta (sin texto estático duplicado/obsoleto)
  const liveCardHead = (() => {
    if (obj.type !== 'hilo-card' || !obj.targetCardId) return null;
    const isExt = Boolean(obj.sourceHiloId && obj.sourceHiloId !== currentHiloId);
    const pool = isExt
      ? allWeaves?.find((w) => w.id === obj.sourceHiloId)?.nodes ?? []
      : hiloNodes ?? [];
    return pool.find((n) => n.id === obj.targetCardId && n.kind !== 'widget') ?? null;
  })();

  return (
    <div
      className={`canvas-obj ${isContainer ? 'is-container obj-frame-card' : 'obj-widget'} ${selected ? 'selected' : ''}`}
      style={{
        ...baseStyle,
        ...(!isContainer && widgetTint.surfaceBg ? { backgroundColor: widgetTint.surfaceBg } : {}),
      }}
      onPointerDown={(e) => onPointerDown(e, obj.id)}
    >
      <div
        className="obj-widget-head"
        style={
          widgetTint.headBg
            ? { backgroundColor: widgetTint.headBg, borderBottomColor: widgetTint.headBorder }
            : undefined
        }
      >
        {isContainer ? (
          <input
            type="text"
            className="container-title-input"
            value={obj.title || typeLabel}
            readOnly={effectiveReadOnly}
            onPointerDown={(e) => e.stopPropagation()}
            onChange={(e) => onUpdate(obj.id, { title: e.target.value })}
            aria-label={t('lienzo.obj.containerTitleAria', { type: typeLabel })}
          />
        ) : (
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {liveCardHead?.title || obj.title || typeLabel}
          </span>
        )}
        <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--text-muted)', flexShrink: 0 }}>
          {obj.locked ? t('lienzo.lockedTag') : ''}
          {liveCardHead?.label || typeLabel}
        </span>
      </div>
      <div className="obj-widget-body">
        {isLiveBlock &&
          (renderLiveBlock ? (
            renderLiveBlock(obj)
          ) : (
            <div className="lienzo-stub-banner" onPointerDown={(e) => e.stopPropagation()}>
              <strong>{t('lienzo.obj.liveStubTitle', { type: typeLabel })}</strong>
              <span>
                {obj.type === 'hilo-view' &&
                  t('lienzo.obj.liveStubView', { view: obj.viewKind || 'table' })}
                {obj.type === 'hilo-card' &&
                  t('lienzo.obj.liveStubCard', {
                    id: obj.targetCardId || t('lienzo.obj.unassigned'),
                  })}
                {obj.type === 'hilo-ref' &&
                  t('lienzo.obj.liveStubHilo', {
                    id: obj.targetHiloId || t('lienzo.obj.unassigned'),
                  })}
              </span>
              <span style={{ fontSize: 10.5, opacity: 0.8 }}>{t('lienzo.obj.liveStubNote')}</span>
            </div>
          ))}

        {(obj.type === 'spreadsheet' || obj.type === 'table') && (() => {
          const rows =
            obj.rows && obj.rows.length > 0
              ? obj.rows
              : [
                  ['Col A', 'Col B', 'Col C'],
                  ['Fila 1', '100', 'Activo'],
                ];
          const colCount = rows[0]?.length || 3;
          const updateCell = (rIdx: number, cIdx: number, val: string) => {
            const next = rows.map((row, ri) =>
              ri === rIdx ? row.map((cell, ci) => (ci === cIdx ? val : cell)) : row
            );
            onUpdate(obj.id, { rows: next });
          };
          const addRow = () => {
            onUpdate(obj.id, { rows: [...rows, Array.from({ length: colCount }, () => '')] });
          };
          const removeRow = () => {
            if (rows.length <= 2) return;
            onUpdate(obj.id, { rows: rows.slice(0, -1) });
          };
          const addCol = () => {
            const next = rows.map((row, ri) => [...row, ri === 0 ? `Col ${colCount + 1}` : '']);
            onUpdate(obj.id, { rows: next });
          };
          const removeCol = () => {
            if (colCount <= 1) return;
            onUpdate(obj.id, { rows: rows.map((row) => row.slice(0, -1)) });
          };

          return (
            <div
              style={{ display: 'flex', flexDirection: 'column', gap: 6, height: '100%' }}
              onPointerDown={(e) => e.stopPropagation()}
            >
              {!effectiveReadOnly && (
                <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                  <button type="button" className="icon-btn-sm" onClick={addRow}>
                    {t('lienzo.obj.addRow')}
                  </button>
                  <button type="button" className="icon-btn-sm" onClick={addCol}>
                    {t('lienzo.obj.addCol')}
                  </button>
                  <button type="button" className="icon-btn-sm" onClick={removeRow} disabled={rows.length <= 2}>
                    {t('lienzo.obj.removeRow')}
                  </button>
                  <button type="button" className="icon-btn-sm" onClick={removeCol} disabled={colCount <= 1}>
                    {t('lienzo.obj.removeCol')}
                  </button>
                </div>
              )}
              <table className="mini-table">
                <thead>
                  <tr>
                    {rows[0].map((h, ci) => (
                      <th key={ci}>
                        <input
                          type="text"
                          className="table-cell-input header"
                          value={h}
                          readOnly={effectiveReadOnly}
                          onChange={(e) => updateCell(0, ci, e.target.value)}
                        />
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.slice(1).map((row, ri) => (
                    <tr key={ri}>
                      {row.map((cell, ci) => (
                        <td key={ci}>
                          <input
                            type="text"
                            className="table-cell-input"
                            value={cell}
                            readOnly={effectiveReadOnly}
                            onChange={(e) => updateCell(ri + 1, ci, e.target.value)}
                          />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        })()}

        {obj.type === 'richtext' && (
          <RichTextBody obj={obj} readOnly={effectiveReadOnly} onUpdate={onUpdate} />
        )}

        {(obj.type === 'hub' ||
          obj.type === 'kanban' ||
          obj.type === 'gantt' ||
          obj.type === 'calendar' ||
          obj.type === 'equation') && (
          <PlanningWidget obj={obj} readOnly={effectiveReadOnly} onUpdate={onUpdate} />
        )}

        {obj.type === 'image' && (
          <ImageBody obj={obj} readOnly={effectiveReadOnly} onUpdate={onUpdate} />
        )}

        {(obj.type === 'video' || obj.type === 'webpage' || obj.type === 'pdf' || obj.type === 'html') && (
          <EmbedWidget
            obj={obj}
            readOnly={effectiveReadOnly}
            onUpdate={onUpdate}
            isSelected={selected}
            isWebExpanded={isWebExpanded}
            onToggleWebExpand={onToggleWebExpand}
            onOpenWebFocus={onOpenWebFocus}
            onEditingWebUrlChange={onEditingWebUrlChange}
          />
        )}

        {obj.type === 'markdown' && (
          /* Regla H2 (Caso 2): fuente Markdown como texto plano, nunca sanitizada */
          <DraftTextarea
            objId={obj.id}
            committedValue={obj.text || ''}
            readOnly={effectiveReadOnly}
            onCommit={(id, text) => onUpdate(id, { text })}
            style={{
              width: '100%',
              height: '100%',
              border: 'none',
              background: 'transparent',
              resize: 'none',
              outline: 'none',
              fontSize: 12,
              lineHeight: 1.5,
            }}
          />
        )}

        {obj.type === 'code-snippet' && (
          /* Regla H2 (Caso 2): código fuente como texto plano, nunca sanitizado */
          <div
            style={{ display: 'flex', flexDirection: 'column', height: '100%', gap: 6 }}
            onPointerDown={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
              <select
                className="dash-select"
                style={{ padding: '2px 6px', fontSize: 10.5 }}
                value={obj.language || 'javascript'}
                disabled={effectiveReadOnly}
                onChange={(e) => onUpdate(obj.id, { language: e.target.value })}
              >
                <option value="javascript">JavaScript</option>
                <option value="typescript">TypeScript</option>
                <option value="python">Python</option>
                <option value="html">HTML</option>
                <option value="css">CSS</option>
                <option value="sql">SQL</option>
                <option value="json">JSON</option>
              </select>
              <button
                type="button"
                className="icon-btn-sm"
                onClick={() => navigator.clipboard?.writeText(obj.text || '')}
              >
                {t('lienzo.obj.copy')}
              </button>
            </div>
            <DraftTextarea
              objId={obj.id}
              committedValue={obj.text || ''}
              readOnly={effectiveReadOnly}
              spellCheck={false}
              placeholder={t('lienzo.obj.codePlaceholder')}
              onCommit={(id, text) => onUpdate(id, { text })}
              style={{
                flex: 1,
                width: '100%',
                padding: 8,
                background: 'var(--bg-input)',
                border: '1px solid var(--border-subtle)',
                borderRadius: 6,
                fontFamily: 'var(--font-mono)',
                fontSize: 11.5,
                lineHeight: 1.5,
                color: '#3b7a9e',
                resize: 'none',
                outline: 'none',
              }}
            />
          </div>
        )}

        {obj.type === 'swimlanes' && (
          <SwimlanesBody obj={obj} readOnly={effectiveReadOnly} onUpdate={onUpdate} />
        )}

        {obj.type === 'matrix' && (() => {
          const size = getMatrixSize(obj);
          const cellCount = size * size;
          const storedTitles = obj.rows?.[0] || DEFAULT_MATRIX_2X2_TITLES;
          const storedBodies = obj.rows?.[1] || ['', '', '', ''];
          const visibleTitles = Array.from({ length: cellCount }, (_, i) => {
            const existing = storedTitles[i];
            if (existing !== undefined) return existing;
            return DEFAULT_MATRIX_2X2_TITLES[i] ?? `Cuadrante ${i + 1}`;
          });
          const updateTitle = (idx: number, val: string) => {
            const totalLen = Math.max(storedTitles.length, cellCount);
            const nextTitles = Array.from({ length: totalLen }, (_, i) =>
              i === idx ? val : storedTitles[i] ?? DEFAULT_MATRIX_2X2_TITLES[i] ?? `Cuadrante ${i + 1}`
            );
            const nextBodies = Array.from({ length: totalLen }, (_, i) => storedBodies[i] ?? '');
            onUpdate(obj.id, { rows: [nextTitles, nextBodies] });
          };
          const updateBody = (idx: number, val: string) => {
            const totalLen = Math.max(storedTitles.length, cellCount);
            const nextTitles = Array.from(
              { length: totalLen },
              (_, i) => storedTitles[i] ?? DEFAULT_MATRIX_2X2_TITLES[i] ?? `Cuadrante ${i + 1}`
            );
            const nextBodies = Array.from({ length: totalLen }, (_, i) =>
              i === idx ? val : storedBodies[i] ?? ''
            );
            onUpdate(obj.id, { rows: [nextTitles, nextBodies] });
          };
          return (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, height: '100%' }}>
              {!effectiveReadOnly && (
                <div
                  style={{ display: 'flex', justifyContent: 'flex-end', gap: 4 }}
                  onPointerDown={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    className="icon-btn-sm"
                    style={
                      size === 2
                        ? {
                            background: 'var(--action-primary-bg)',
                            color: 'var(--action-primary-text)',
                            borderColor: 'var(--action-primary-bg)',
                          }
                        : undefined
                    }
                    onClick={() => size !== 2 && onUpdate(obj.id, buildMatrixResizePatch(obj, 2))}
                  >
                    2×2
                  </button>
                  <button
                    type="button"
                    className="icon-btn-sm"
                    style={
                      size === 3
                        ? {
                            background: 'var(--action-primary-bg)',
                            color: 'var(--action-primary-text)',
                            borderColor: 'var(--action-primary-bg)',
                          }
                        : undefined
                    }
                    onClick={() => size !== 3 && onUpdate(obj.id, buildMatrixResizePatch(obj, 3))}
                  >
                    3×3
                  </button>
                </div>
              )}
              <div
                className="matrix-grid"
                style={{
                  flex: 1,
                  minHeight: 0,
                  gridTemplateColumns: `repeat(${size}, 1fr)`,
                  gridTemplateRows: `repeat(${size}, 1fr)`,
                }}
              >
                {visibleTitles.map((q, i) => (
                  <div key={i} className="matrix-cell" onPointerDown={(e) => e.stopPropagation()}>
                    <input
                      type="text"
                      className="matrix-cell-title"
                      value={q}
                      readOnly={effectiveReadOnly}
                      onChange={(e) => updateTitle(i, e.target.value)}
                    />
                    <textarea
                      className="matrix-cell-body"
                      value={storedBodies[i] || ''}
                      readOnly={effectiveReadOnly}
                      placeholder={t('lienzo.obj.matrixPlaceholder')}
                      onChange={(e) => updateBody(i, e.target.value)}
                    />
                  </div>
                ))}
              </div>
            </div>
          );
        })()}

        {obj.type === 'process' && (
          <ProcessChartWidget obj={obj} readOnly={effectiveReadOnly} onUpdate={onUpdate} />
        )}

        {(obj.type === 'smartart' ||
          obj.type === 'flowchart' ||
          obj.type === 'hierarchy' ||
          obj.type === 'fishbone' ||
          obj.type === 'erd' ||
          obj.type === 'sequence' ||
          obj.type === 'venn' ||
          obj.type === 'timeline') && (
          <DiagramWidget obj={obj} readOnly={effectiveReadOnly} onUpdate={onUpdate} />
        )}

        {obj.type === 'nudo-table' && (
          <NudoTableWidget
            obj={obj}
            evalResult={nudoEval?.tableResults[obj.id]}
            allObjects={allLienzoObjects ?? []}
            readOnly={effectiveReadOnly}
            onUpdateCard={onUpdateCard}
            onUpdateObject={onUpdate}
            onNavigateToHilo={onNavigateToHilo}
            onSelectObject={onSelectObject}
          />
        )}

        {obj.type === 'nudo-rollup' && (
          <NudoRollupWidget evalResult={nudoEval?.rollupResults[obj.id]} />
        )}

        {obj.type === 'nudo-alerts' && (
          <NudoAlertsWidget
            evalResult={nudoEval?.alertsResults[obj.id]}
            readOnly={effectiveReadOnly}
            onApplyActions={onApplyNudoActions}
            onNavigateToHilo={onNavigateToHilo}
            onSelectObject={onSelectObject}
          />
        )}

        {obj.type === 'chart' && (
          <ChartWidget
            obj={obj}
            readOnly={effectiveReadOnly}
            onUpdate={onUpdate}
            hiloNodes={hiloNodes}
            cardLabels={cardLabels}
            allWeaves={allWeaves}
            currentHiloId={currentHiloId}
            nudoChartEval={nudoEval?.chartResults[obj.id]}
          />
        )}
      </div>
      {!effectiveReadOnly &&
        onResizeStart &&
        !(obj.type === 'webpage' && (!isWebExpanded || Boolean(obj.webBookmarkOnly))) && (
          <div
            className="obj-resize-handle"
            title={t('lienzo.props.resize')}
            onPointerDown={(e) => onResizeStart(e, obj.id)}
          />
        )}
    </div>
  );
};

import React, { useEffect, useRef, useState } from 'react';
import { isMediaUri, saveMediaBlob } from '../../data/mediaStore';
import { useMediaUrl } from '../../hooks/useMediaUrl';
import type { LienzoObject } from '../../types/lienzo';
import { sanitizeHtml } from '../../utils/sanitizeHtml';
import { ChartWidget } from './ChartWidget';
import { DiagramWidget } from './DiagramWidget';
import { EmbedWidget } from './EmbedWidget';
import { useRegisterFlush } from './flushRegistry';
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
    const content = range.collapsed ? document.createTextNode('Heading') : range.extractContents();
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
      li.textContent = 'List item';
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
  const defaultHtml = '<p>Start typing rich text...</p>';
  const lastCommittedRef = useRef<string>(sanitizeHtml(obj.text || defaultHtml));
  const dirtyRef = useRef(false);

  // Sync sanitized HTML on mount or external updates without touching active caret
  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    const cleanExternal = sanitizeHtml(obj.text || defaultHtml);
    if (document.activeElement !== el && el.innerHTML !== cleanExternal) {
      el.innerHTML = cleanExternal;
      lastCommittedRef.current = cleanExternal;
      dirtyRef.current = false;
    }
  }, [obj.text]);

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
            title="Bold"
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
            title="Italic"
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
            title="Underline"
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
            title="Strikethrough"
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
            title="Heading 1"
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
            title="Heading 2"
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
            title="Paragraph"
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
            title="Bullet list"
            onMouseDown={(e) => {
              e.preventDefault();
              runFormat(() => editorRef.current && applyList(editorRef.current, 'UL'));
            }}
          >
            • List
          </button>
          <button
            type="button"
            className="rt-btn"
            title="Numbered list"
            onMouseDown={(e) => {
              e.preventDefault();
              runFormat(() => editorRef.current && applyList(editorRef.current, 'OL'));
            }}
          >
            1. List
          </button>
          <span className="rt-sep" />
          <button
            type="button"
            className="rt-btn"
            title="Align left"
            onMouseDown={(e) => {
              e.preventDefault();
              runFormat(() => editorRef.current && applyTextAlign(editorRef.current, 'left'));
            }}
          >
            L
          </button>
          <button
            type="button"
            className="rt-btn"
            title="Align center"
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
            title="Align right"
            onMouseDown={(e) => {
              e.preventDefault();
              runFormat(() => editorRef.current && applyTextAlign(editorRef.current, 'right'));
            }}
          >
            R
          </button>
          <span className="rt-sep" />
          <input
            type="color"
            className="rt-color"
            title="Text color"
            defaultValue="#eef2f7"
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
            title="Highlight color"
            defaultValue="#ffce47"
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

const ShapeEditableBody: React.FC<{
  obj: LienzoObject;
  readOnly: boolean;
  onUpdate: (id: string, patch: Partial<LienzoObject>) => void;
}> = ({ obj, readOnly, onUpdate }) => {
  const committed = obj.text || 'Shape';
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
      {obj.text || 'Shape'}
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
      setUploadError('Could not save image to local IndexedDB.');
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
          Loading local image...
        </div>
      ) : isMediaUri(obj.url) && mediaResolved.missing ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: 8 }}>
          <div style={{ fontSize: 11.5, color: '#f87171' }}>
            Local image is missing from IndexedDB.
          </div>
          {!readOnly && (
            <button type="button" className="icon-btn-sm" onClick={() => onUpdate(obj.id, { url: '' })}>
              Replace
            </button>
          )}
        </div>
      ) : hasImage ? (
        <div style={{ position: 'relative', flex: 1, display: 'flex', flexDirection: 'column', gap: 6 }}>
          <img
            src={resolvedSrc}
            alt={obj.title || 'Board image'}
            style={{ width: '100%', height: '100%', objectFit: 'contain', borderRadius: 3, maxHeight: '100%' }}
          />
          {!readOnly && (
            <button
              type="button"
              className="icon-btn-sm"
              style={{ position: 'absolute', top: 4, right: 4 }}
              onClick={() => onUpdate(obj.id, { url: '' })}
            >
              Replace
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
            {uploading ? 'Saving image...' : 'Upload image file'}
          </button>
          {uploadError && <div style={{ fontSize: 11, color: '#f87171' }}>{uploadError}</div>}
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
              placeholder="Or paste image URL (https://...)"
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
              Load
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
}) => {
  const isContainer = obj.type === 'frame' || obj.type === 'swimlanes' || obj.type === 'matrix';
  const effectiveReadOnly = readOnly || Boolean(obj.locked);
  const baseStyle: React.CSSProperties = {
    left: obj.x,
    top: obj.y,
    width: obj.width,
    height: obj.height,
    opacity: obj.opacity !== undefined ? obj.opacity / 100 : 1,
    transform: obj.rotation ? `rotate(${obj.rotation}deg)` : undefined,
    borderColor: obj.borderColor || undefined,
    borderWidth: obj.borderWidth !== undefined ? obj.borderWidth : undefined,
    borderStyle: obj.borderStyle || undefined,
  };
  const textStyle: React.CSSProperties = {
    color: obj.textColor || undefined,
    fontSize: obj.fontSize || undefined,
    textAlign: obj.textAlign || undefined,
    fontWeight: obj.fontWeight || undefined,
  };

  if (obj.type === 'sticky') {
    return (
      <div
        className={`canvas-obj obj-sticky ${selected ? 'selected' : ''}`}
        style={{ ...baseStyle, backgroundColor: obj.color || '#ffce47' }}
        onPointerDown={(e) => onPointerDown(e, obj.id)}
      >
        <DraftTextarea
          objId={obj.id}
          committedValue={obj.text || ''}
          readOnly={effectiveReadOnly}
          style={textStyle}
          placeholder="Double-click to edit..."
          onCommit={(id, text) => onUpdate(id, { text })}
        />
        {!effectiveReadOnly && onResizeStart && (
          <div
            className="obj-resize-handle"
            title="Resize sticky note"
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
        style={{ ...baseStyle, backgroundColor: obj.color || undefined }}
        onPointerDown={(e) => onPointerDown(e, obj.id)}
      >
        <DraftTextarea
          objId={obj.id}
          committedValue={obj.text || ''}
          readOnly={effectiveReadOnly}
          style={textStyle}
          placeholder="Type text..."
          onCommit={(id, text) => onUpdate(id, { text })}
        />
        {!effectiveReadOnly && onResizeStart && (
          <div
            className="obj-resize-handle"
            title="Resize text"
            onPointerDown={(e) => onResizeStart(e, obj.id)}
          />
        )}
      </div>
    );
  }

  if (obj.type === 'shape') {
    const borderRadius =
      obj.shapeKind === 'ellipse' ? '999px' : obj.shapeKind === 'rounded' ? '14px' : '4px';
    return (
      <div
        className={`canvas-obj obj-shape ${selected ? 'selected' : ''}`}
        style={{
          ...baseStyle,
          ...textStyle,
          backgroundColor: obj.color || '#1e293b',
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
            title="Resize shape"
            onPointerDown={(e) => onResizeStart(e, obj.id)}
          />
        )}
      </div>
    );
  }

  if (obj.type === 'frame') {
    return (
      <div
        className={`canvas-obj is-container obj-frame-card ${selected ? 'selected' : ''}`}
        style={{ ...baseStyle, backgroundColor: obj.color || undefined }}
        onPointerDown={(e) => onPointerDown(e, obj.id)}
      >
        <div className="obj-widget-head">
          <input
            type="text"
            className="container-title-input"
            value={obj.title || 'Frame'}
            readOnly={effectiveReadOnly}
            onPointerDown={(e) => e.stopPropagation()}
            onChange={(e) => onUpdate(obj.id, { title: e.target.value })}
            aria-label="Frame title"
          />
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--text-muted)' }}>
            {obj.locked ? 'locked · ' : ''}frame
          </span>
        </div>
        <div style={{ flex: 1, pointerEvents: 'none' }} />
        {!effectiveReadOnly && onResizeStart && (
          <div
            className="obj-resize-handle"
            title="Resize frame"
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
          stroke={obj.color || '#74afff'}
          strokeWidth={3}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  const isLiveBlock =
    obj.type === 'hilo-view' || obj.type === 'hilo-card' || obj.type === 'hilo-ref';

  return (
    <div
      className={`canvas-obj ${isContainer ? 'is-container obj-frame-card' : 'obj-widget'} ${selected ? 'selected' : ''}`}
      style={baseStyle}
      onPointerDown={(e) => onPointerDown(e, obj.id)}
    >
      <div className="obj-widget-head">
        {isContainer ? (
          <input
            type="text"
            className="container-title-input"
            value={obj.title || obj.type}
            readOnly={effectiveReadOnly}
            onPointerDown={(e) => e.stopPropagation()}
            onChange={(e) => onUpdate(obj.id, { title: e.target.value })}
            aria-label={`${obj.type} title`}
          />
        ) : (
          <span>{obj.title || obj.type.toUpperCase()}</span>
        )}
        <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--text-muted)' }}>
          {obj.locked ? 'locked · ' : ''}
          {obj.type}
        </span>
      </div>
      <div className="obj-widget-body">
        {isLiveBlock && (
          renderLiveBlock ? (
            renderLiveBlock(obj)
          ) : (
            <div className="lienzo-stub-banner" onPointerDown={(e) => e.stopPropagation()}>
              <strong>Live block stub ({obj.type})</strong>
              <span>
                {obj.type === 'hilo-view' && `View: ${obj.viewKind || 'table'}`}
                {obj.type === 'hilo-card' && `Card ID: ${obj.targetCardId || 'unassigned'}`}
                {obj.type === 'hilo-ref' && `Target Hilo: ${obj.targetHiloId || 'unassigned'}`}
              </span>
              <span style={{ fontSize: 10.5, opacity: 0.8 }}>
                Live synchronization connects in Etapa 3a.
              </span>
            </div>
          )
        )}

        {(obj.type === 'spreadsheet' || obj.type === 'table') && (() => {
          const rows =
            obj.rows && obj.rows.length > 0
              ? obj.rows
              : [
                  ['Col A', 'Col B', 'Col C'],
                  ['Row 1', '100', 'Active'],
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
                  <button type="button" className="icon-btn-sm" onClick={addRow}>+ Row</button>
                  <button type="button" className="icon-btn-sm" onClick={addCol}>+ Col</button>
                  <button type="button" className="icon-btn-sm" onClick={removeRow} disabled={rows.length <= 2}>- Row</button>
                  <button type="button" className="icon-btn-sm" onClick={removeCol} disabled={colCount <= 1}>- Col</button>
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
          <EmbedWidget obj={obj} readOnly={effectiveReadOnly} onUpdate={onUpdate} />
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
                Copy
              </button>
            </div>
            <DraftTextarea
              objId={obj.id}
              committedValue={obj.text || ''}
              readOnly={effectiveReadOnly}
              spellCheck={false}
              placeholder="// Paste or write code here..."
              onCommit={(id, text) => onUpdate(id, { text })}
              style={{
                flex: 1,
                width: '100%',
                padding: 8,
                background: 'var(--bg-input)',
                border: '1px solid var(--border-subtle)',
                borderRadius: 4,
                fontFamily: 'var(--font-mono)',
                fontSize: 11.5,
                lineHeight: 1.5,
                color: '#93c5fd',
                resize: 'none',
                outline: 'none',
              }}
            />
          </div>
        )}

        {obj.type === 'swimlanes' && (() => {
          const lanes = obj.rows?.[0] || ['Lane 1 — Intake', 'Lane 2 — Build', 'Lane 3 — Review'];
          const updateLane = (idx: number, val: string) => {
            onUpdate(obj.id, { rows: [lanes.map((l, i) => (i === idx ? val : l))] });
          };
          const addLane = () => {
            onUpdate(obj.id, { rows: [[...lanes, `Lane ${lanes.length + 1}`]] });
          };
          const removeLane = () => {
            if (lanes.length <= 1) return;
            onUpdate(obj.id, { rows: [lanes.slice(0, -1)] });
          };
          return (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, height: '100%' }}>
              {!effectiveReadOnly && (
                <div style={{ display: 'flex', gap: 4 }} onPointerDown={(e) => e.stopPropagation()}>
                  <button type="button" className="icon-btn-sm" onClick={addLane}>+ Lane</button>
                  <button type="button" className="icon-btn-sm" onClick={removeLane} disabled={lanes.length <= 1}>- Lane</button>
                </div>
              )}
              {lanes.map((lane, i) => (
                <div
                  key={i}
                  style={{
                    flex: 1,
                    display: 'flex',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: 4,
                    overflow: 'hidden',
                    background: 'rgba(17, 22, 32, 0.5)',
                  }}
                >
                  <div
                    style={{
                      width: 112,
                      padding: '6px 8px',
                      background: 'var(--bg-surface-2)',
                      borderRight: '1px solid var(--border-subtle)',
                    }}
                    onPointerDown={(e) => e.stopPropagation()}
                  >
                    <input
                      type="text"
                      className="matrix-cell-title"
                      value={lane}
                      readOnly={effectiveReadOnly}
                      onChange={(e) => updateLane(i, e.target.value)}
                    />
                  </div>
                  <div style={{ flex: 1, pointerEvents: 'none' }} />
                </div>
              ))}
            </div>
          );
        })()}

        {obj.type === 'matrix' && (() => {
          const titles = obj.rows?.[0] || [
            'High Impact / Low Effort',
            'High Impact / High Effort',
            'Low Impact / Low Effort',
            'Low Impact / High Effort',
          ];
          const bodies = obj.rows?.[1] || ['', '', '', ''];
          const updateTitle = (idx: number, val: string) => {
            const nextTitles = titles.map((t, i) => (i === idx ? val : t));
            onUpdate(obj.id, { rows: [nextTitles, bodies] });
          };
          const updateBody = (idx: number, val: string) => {
            const nextBodies = titles.map((_, i) => (i === idx ? val : bodies[i] || ''));
            onUpdate(obj.id, { rows: [titles, nextBodies] });
          };
          return (
            <div className="matrix-grid">
              {titles.map((q, i) => (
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
                    value={bodies[i] || ''}
                    readOnly={effectiveReadOnly}
                    placeholder="Add items or drop objects here..."
                    onChange={(e) => updateBody(i, e.target.value)}
                  />
                </div>
              ))}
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

        {obj.type === 'chart' && (
          <ChartWidget obj={obj} readOnly={effectiveReadOnly} onUpdate={onUpdate} />
        )}
      </div>
      {!effectiveReadOnly && onResizeStart && (
        <div
          className="obj-resize-handle"
          title="Resize"
          onPointerDown={(e) => onResizeStart(e, obj.id)}
        />
      )}
    </div>
  );
};

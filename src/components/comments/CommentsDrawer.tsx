import React, { useMemo, useState } from 'react';
import { formatRelativeTimeEs, t } from '../../i18n/es';
import type { WorkspaceComment } from '../../types/lienzo';
import {
  countOpenComments,
  filterComments,
  type CommentFilter,
  type ResolvedCommentPin,
} from '../../utils/commentsOps';

export interface CommentsDrawerProps {
  pins: ResolvedCommentPin[];
  activeCommentId: string | null;
  pinMode?: boolean;
  readOnly?: boolean;
  canPlacePin?: boolean;
  quickAnchorLabel?: string | null;
  onClearQuickAnchor?: () => void;
  onTogglePinMode?: () => void;
  onClose: () => void;
  onCreateComment: (text: string) => void;
  onFocusComment: (pin: ResolvedCommentPin) => void;
  onEditComment: (id: string, text: string) => void;
  onToggleResolve: (id: string) => void;
  onDeleteComment: (id: string) => void;
  onAddReply: (commentId: string, text: string) => void;
  onDeleteReply: (commentId: string, replyId: string) => void;
  className?: string;
  style?: React.CSSProperties;
}

export const CommentsDrawer: React.FC<CommentsDrawerProps> = ({
  pins,
  activeCommentId,
  pinMode = false,
  readOnly = false,
  canPlacePin = true,
  quickAnchorLabel = null,
  onClearQuickAnchor,
  onTogglePinMode,
  onClose,
  onCreateComment,
  onFocusComment,
  onEditComment,
  onToggleResolve,
  onDeleteComment,
  onAddReply,
  onDeleteReply,
  className,
  style,
}) => {
  const [filter, setFilter] = useState<CommentFilter>('all');
  const [newInput, setNewInput] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [replyOpenId, setReplyOpenId] = useState<string | null>(null);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});

  const allComments = useMemo(() => pins.map((p) => p.comment), [pins]);
  const openCount = useMemo(() => countOpenComments(allComments), [allComments]);
  const resolvedCount = allComments.length - openCount;

  const visiblePins = useMemo(() => {
    const allowed = new Set(filterComments(allComments, filter).map((c) => c.id));
    return pins.filter((p) => allowed.has(p.comment.id));
  }, [pins, allComments, filter]);

  const handleSubmitNew = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newInput.trim();
    if (!clean || readOnly) return;
    onCreateComment(clean);
    setNewInput('');
  };

  return (
    <aside
      data-menu-root
      onPointerDown={(e) => e.stopPropagation()}
      className={className}
      style={{
        width: 320,
        maxWidth: 'calc(100vw - 24px)',
        maxHeight: 'min(76vh, 620px)',
        display: 'flex',
        flexDirection: 'column',
        gap: 10,
        padding: 12,
        borderRadius: 16,
        background: '#fffaf2',
        border: '1px solid #d7be98',
        boxShadow: '0 14px 36px rgba(70, 52, 34, 0.2)',
        color: '#2f2419',
        fontSize: 12,
        ...style,
      }}
    >
      {/* Cabecera */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span style={{ fontWeight: 800, fontSize: 13.5 }}>{t('comments.title')}</span>
          <span
            style={{
              padding: '1px 7px',
              borderRadius: 999,
              background: openCount > 0 ? 'rgba(238, 124, 43, 0.16)' : '#f4e8d0',
              color: openCount > 0 ? '#c45b12' : '#7a6855',
              fontSize: 10.5,
              fontWeight: 700,
            }}
          >
            {t('comments.openCount', { count: openCount })}
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={t('common.close')}
          style={{
            padding: '2px 8px',
            borderRadius: 8,
            border: '1px solid #e2cfb0',
            background: '#f4e8d0',
            color: '#463f39',
            fontSize: 11,
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          {t('common.close')}
        </button>
      </div>

      {/* Filtros + Botón Colocar Pin */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, flexWrap: 'wrap' }}>
        <div
          style={{
            display: 'inline-flex',
            background: '#f4e8d0',
            padding: 2,
            borderRadius: 10,
            gap: 2,
          }}
        >
          {(
            [
              { id: 'all', label: `${t('comments.filter.all')} (${allComments.length})` },
              { id: 'open', label: `${t('comments.filter.open')} (${openCount})` },
              { id: 'resolved', label: `${t('comments.filter.resolved')} (${resolvedCount})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              style={{
                padding: '3px 7px',
                borderRadius: 8,
                border: 'none',
                fontSize: 10.5,
                fontWeight: 700,
                cursor: 'pointer',
                background: filter === tab.id ? '#fffaf2' : 'transparent',
                color: filter === tab.id ? '#2f2419' : '#7a6855',
                boxShadow: filter === tab.id ? '0 1px 3px rgba(0,0,0,0.08)' : 'none',
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {canPlacePin && !readOnly && onTogglePinMode && (
          <button
            type="button"
            onClick={onTogglePinMode}
            style={{
              padding: '4px 9px',
              borderRadius: 999,
              border: pinMode ? '1px solid #ee7c2b' : '1px solid #d7be98',
              background: pinMode ? '#ee7c2b' : '#ffffff',
              color: pinMode ? '#ffffff' : '#463f39',
              fontSize: 11,
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            {pinMode ? t('comments.pinModeActive') : t('comments.placePin')}
          </button>
        )}
      </div>

      {pinMode && (
        <div
          style={{
            padding: '6px 9px',
            borderRadius: 10,
            background: 'rgba(238, 124, 43, 0.12)',
            border: '1px solid rgba(238, 124, 43, 0.35)',
            color: '#9a4308',
            fontSize: 11,
            fontWeight: 600,
          }}
        >
          {t('comments.pinModeHint')}
        </div>
      )}

      {/* Compositor rápido desde el panel */}
      {!readOnly && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
          {quickAnchorLabel && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 6,
                padding: '4px 8px',
                borderRadius: 8,
                background: 'rgba(42, 157, 143, 0.12)',
                border: '1px solid rgba(42, 157, 143, 0.3)',
                color: '#1d786d',
                fontSize: 10.5,
                fontWeight: 700,
              }}
            >
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {t('comments.newPinOn', { label: quickAnchorLabel })}
              </span>
              {onClearQuickAnchor && (
                <button
                  type="button"
                  onClick={onClearQuickAnchor}
                  aria-label={t('common.cancel')}
                  style={{
                    border: 'none',
                    background: 'transparent',
                    color: '#1d786d',
                    cursor: 'pointer',
                    fontWeight: 800,
                    padding: '0 2px',
                  }}
                >
                  ×
                </button>
              )}
            </div>
          )}
          <form onSubmit={handleSubmitNew} style={{ display: 'flex', gap: 6 }}>
            <input
              type="text"
              value={newInput}
              onChange={(e) => setNewInput(e.target.value)}
              placeholder={t('comments.placeholder')}
              style={{
                flex: 1,
                minWidth: 0,
                height: 32,
                padding: '0 10px',
                borderRadius: 10,
                border: '1px solid #d7be98',
                background: '#ffffff',
                fontSize: 12,
                outline: 'none',
              }}
            />
            <button
              type="submit"
              disabled={!newInput.trim()}
              style={{
                padding: '0 12px',
                height: 32,
                borderRadius: 10,
                border: 'none',
                background: '#ee7c2b',
                color: '#ffffff',
                fontSize: 11.5,
                fontWeight: 700,
                cursor: 'pointer',
                opacity: newInput.trim() ? 1 : 0.45,
              }}
            >
              {t('lienzo.drawer.add')}
            </button>
          </form>
        </div>
      )}

      {/* Lista de comentarios */}
      <div
        style={{
          flex: 1,
          minHeight: 0,
          overflowY: 'auto',
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
          paddingRight: 2,
        }}
      >
        {visiblePins.length === 0 ? (
          <div
            style={{
              padding: '18px 10px',
              textAlign: 'center',
              color: '#8a7768',
              fontSize: 11.5,
              borderRadius: 12,
              border: '1px dashed #e2cfb0',
              background: '#f7efe2',
            }}
          >
            {allComments.length === 0
              ? t('lienzo.drawer.noComments')
              : t('comments.emptyFiltered')}
          </div>
        ) : (
          visiblePins.map((pin) => {
            const c: WorkspaceComment = pin.comment;
            const isSelected = activeCommentId === c.id;
            const isEditing = editingId === c.id;
            const replies = c.replies ?? [];
            const showReplyForm = replyOpenId === c.id;
            const replyValue = replyDrafts[c.id] ?? '';

            return (
              <div
                key={c.id}
                onClick={() => onFocusComment(pin)}
                style={{
                  padding: 9,
                  borderRadius: 12,
                  background: isSelected ? '#fff2e2' : '#f7efe2',
                  border: isSelected ? '1.5px solid #ee7c2b' : '1px solid #e2cfb0',
                  cursor: 'pointer',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 5, minWidth: 0 }}>
                    <span
                      style={{
                        minWidth: 20,
                        height: 20,
                        padding: '0 5px',
                        borderRadius: 999,
                        background: c.resolved ? '#2a9d8f' : '#ee7c2b',
                        color: '#ffffff',
                        fontSize: 10,
                        fontWeight: 800,
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                      }}
                    >
                      {c.resolved ? '✓' : pin.index}
                    </span>
                    <span
                      style={{
                        fontSize: 10.5,
                        fontWeight: 700,
                        color: pin.attached ? '#463f39' : '#b45309',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {c.anchor
                        ? pin.attached
                          ? pin.targetLabel || c.anchor.targetId
                          : t('comments.detachedAnchor')
                        : t('comments.freePinLabel')}
                    </span>
                  </div>
                  <span style={{ fontSize: 10, color: '#8a7768', flexShrink: 0 }}>
                    {formatRelativeTimeEs(c.createdAt)}
                  </span>
                </div>

                {isEditing ? (
                  <form
                    onClick={(e) => e.stopPropagation()}
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!editDraft.trim()) return;
                      onEditComment(c.id, editDraft.trim());
                      setEditingId(null);
                    }}
                    style={{ display: 'flex', flexDirection: 'column', gap: 5 }}
                  >
                    <textarea
                      rows={2}
                      autoFocus
                      value={editDraft}
                      onChange={(e) => setEditDraft(e.target.value)}
                      style={{
                        width: '100%',
                        borderRadius: 8,
                        border: '1px solid #d7be98',
                        background: '#ffffff',
                        padding: '5px 7px',
                        fontSize: 11.5,
                        outline: 'none',
                      }}
                    />
                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 5 }}>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        style={{
                          padding: '3px 8px',
                          borderRadius: 7,
                          border: '1px solid #e2cfb0',
                          background: '#f4e8d0',
                          fontSize: 10.5,
                          fontWeight: 600,
                          cursor: 'pointer',
                        }}
                      >
                        {t('common.cancel')}
                      </button>
                      <button
                        type="submit"
                        style={{
                          padding: '3px 9px',
                          borderRadius: 7,
                          border: 'none',
                          background: '#ee7c2b',
                          color: '#ffffff',
                          fontSize: 10.5,
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        {t('comments.save')}
                      </button>
                    </div>
                  </form>
                ) : (
                  <div
                    style={{
                      fontSize: 12,
                      lineHeight: 1.4,
                      whiteSpace: 'pre-wrap',
                      color: c.resolved ? '#7a6855' : '#2f2419',
                      textDecoration: c.resolved ? 'line-through' : 'none',
                    }}
                  >
                    {c.text}
                  </div>
                )}

                {/* Respuestas */}
                {replies.length > 0 && (
                  <div
                    onClick={(e) => e.stopPropagation()}
                    style={{
                      paddingLeft: 8,
                      borderLeft: '2px solid #d7be98',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 4,
                    }}
                  >
                    {replies.map((r) => (
                      <div
                        key={r.id}
                        style={{
                          padding: '4px 7px',
                          borderRadius: 8,
                          background: '#fffaf2',
                          border: '1px solid #ebd9be',
                          fontSize: 11,
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <span style={{ fontSize: 9.5, color: '#8a7768' }}>
                            {formatRelativeTimeEs(r.createdAt)}
                          </span>
                          {!readOnly && (
                            <button
                              type="button"
                              onClick={() => onDeleteReply(c.id, r.id)}
                              aria-label={t('comments.deleteReply')}
                              style={{
                                border: 'none',
                                background: 'transparent',
                                color: '#c84b31',
                                fontWeight: 700,
                                cursor: 'pointer',
                                padding: '0 2px',
                              }}
                            >
                              ×
                            </button>
                          )}
                        </div>
                        <div style={{ whiteSpace: 'pre-wrap', lineHeight: 1.35 }}>{r.text}</div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Acciones */}
                {!readOnly && !isEditing && (
                  <div
                    onClick={(e) => e.stopPropagation()}
                    style={{ display: 'flex', flexWrap: 'wrap', gap: 4, paddingTop: 2 }}
                  >
                    <button
                      type="button"
                      onClick={() => setReplyOpenId(showReplyForm ? null : c.id)}
                      style={{
                        padding: '2px 7px',
                        borderRadius: 7,
                        border: '1px solid #e2cfb0',
                        background: '#fffaf2',
                        color: '#463f39',
                        fontSize: 10.5,
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      {t('comments.reply')}
                      {replies.length > 0 ? ` (${replies.length})` : ''}
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleResolve(c.id)}
                      style={{
                        padding: '2px 7px',
                        borderRadius: 7,
                        border: '1px solid #d7be98',
                        background: c.resolved ? '#f4e8d0' : 'rgba(42,157,143,0.14)',
                        color: c.resolved ? '#463f39' : '#1d786d',
                        fontSize: 10.5,
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      {c.resolved ? t('comments.reopen') : t('comments.resolve')}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(c.id);
                        setEditDraft(c.text);
                      }}
                      style={{
                        padding: '2px 7px',
                        borderRadius: 7,
                        border: '1px solid #e2cfb0',
                        background: '#fffaf2',
                        color: '#463f39',
                        fontSize: 10.5,
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      {t('comments.edit')}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteComment(c.id)}
                      style={{
                        padding: '2px 7px',
                        borderRadius: 7,
                        border: '1px solid rgba(200,75,49,0.28)',
                        background: 'rgba(200,75,49,0.08)',
                        color: '#c84b31',
                        fontSize: 10.5,
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      {t('comments.delete')}
                    </button>
                  </div>
                )}

                {showReplyForm && !readOnly && (
                  <form
                    onClick={(e) => e.stopPropagation()}
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!replyValue.trim()) return;
                      onAddReply(c.id, replyValue.trim());
                      setReplyDrafts((prev) => ({ ...prev, [c.id]: '' }));
                    }}
                    style={{ display: 'flex', gap: 5 }}
                  >
                    <input
                      type="text"
                      autoFocus
                      value={replyValue}
                      onChange={(e) =>
                        setReplyDrafts((prev) => ({ ...prev, [c.id]: e.target.value }))
                      }
                      placeholder={t('comments.replyPlaceholder')}
                      style={{
                        flex: 1,
                        minWidth: 0,
                        height: 28,
                        borderRadius: 8,
                        border: '1px solid #d7be98',
                        background: '#ffffff',
                        padding: '0 8px',
                        fontSize: 11.5,
                        outline: 'none',
                      }}
                    />
                    <button
                      type="submit"
                      disabled={!replyValue.trim()}
                      style={{
                        padding: '0 9px',
                        height: 28,
                        borderRadius: 8,
                        border: 'none',
                        background: '#2a9d8f',
                        color: '#ffffff',
                        fontSize: 11,
                        fontWeight: 700,
                        cursor: 'pointer',
                        opacity: replyValue.trim() ? 1 : 0.45,
                      }}
                    >
                      {t('comments.replySend')}
                    </button>
                  </form>
                )}
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
};

import React, { useEffect, useRef, useState } from 'react';
import { formatRelativeTimeEs, t } from '../../i18n/es';
import type { CommentAnchorTarget, WorkspaceComment } from '../../types/lienzo';
import type { ResolvedCommentPin } from '../../utils/commentsOps';

export interface PendingCommentPin {
  x: number;
  y: number;
  anchor?: CommentAnchorTarget;
  targetLabel?: string;
}

export interface CommentPinLayerProps {
  pins: ResolvedCommentPin[];
  activeCommentId: string | null;
  pendingPin?: PendingCommentPin | null;
  zoom: number;
  readOnly?: boolean;
  onSelectPin: (id: string | null) => void;
  onSubmitPendingPin?: (text: string) => void;
  onCancelPendingPin?: () => void;
  onEditComment: (id: string, text: string) => void;
  onToggleResolve: (id: string) => void;
  onDeleteComment: (id: string) => void;
  onAddReply: (commentId: string, text: string) => void;
  onDeleteReply: (commentId: string, replyId: string) => void;
}

export const CommentPinLayer: React.FC<CommentPinLayerProps> = ({
  pins,
  activeCommentId,
  pendingPin,
  zoom,
  readOnly = false,
  onSelectPin,
  onSubmitPendingPin,
  onCancelPendingPin,
  onEditComment,
  onToggleResolve,
  onDeleteComment,
  onAddReply,
  onDeleteReply,
}) => {
  const [pendingText, setPendingText] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [replyDraft, setReplyDraft] = useState('');
  const pendingInputRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (pendingPin) {
      setPendingText('');
      setTimeout(() => pendingInputRef.current?.focus(), 0);
    }
  }, [pendingPin]);

  useEffect(() => {
    setEditingId(null);
    setEditDraft('');
    setReplyDraft('');
  }, [activeCommentId]);

  const invScale = 1 / Math.max(0.45, Math.min(1.6, zoom || 1));

  const submitPending = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = pendingText.trim();
    if (!clean || !onSubmitPendingPin) return;
    onSubmitPendingPin(clean);
    setPendingText('');
  };

  const renderPopover = (pin: ResolvedCommentPin) => {
    const c: WorkspaceComment = pin.comment;
    const replies = c.replies ?? [];
    const isEditing = editingId === c.id;

    return (
      <div
        data-menu-root
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
        style={{
          position: 'absolute',
          left: 22,
          top: -8,
          width: 280,
          zIndex: 80,
          background: '#fffaf2',
          border: '1px solid #d7be98',
          borderRadius: 14,
          boxShadow: '0 14px 36px rgba(70, 52, 34, 0.22)',
          padding: 10,
          color: '#2f2419',
          fontSize: 12,
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
            <span
              style={{
                padding: '1px 7px',
                borderRadius: 999,
                fontSize: 10,
                fontWeight: 800,
                background: c.resolved ? 'rgba(42, 157, 143, 0.16)' : 'rgba(238, 124, 43, 0.16)',
                color: c.resolved ? '#1d786d' : '#c45b12',
              }}
            >
              #{pin.index} · {c.resolved ? t('comments.status.resolved') : t('comments.status.open')}
            </span>
            <span style={{ fontSize: 10, color: '#8a7768', whiteSpace: 'nowrap' }}>
              {formatRelativeTimeEs(c.createdAt)}
            </span>
          </div>
          <button
            type="button"
            onClick={() => onSelectPin(null)}
            aria-label={t('common.close')}
            style={{
              width: 22,
              height: 22,
              borderRadius: 6,
              border: 'none',
              background: 'transparent',
              color: '#7a6855',
              cursor: 'pointer',
              fontWeight: 700,
            }}
          >
            ×
          </button>
        </div>

        {c.anchor && (
          <div
            style={{
              fontSize: 10.5,
              fontWeight: 600,
              color: pin.attached ? '#1d786d' : '#b45309',
              background: pin.attached ? 'rgba(42,157,143,0.1)' : 'rgba(245,158,11,0.14)',
              borderRadius: 8,
              padding: '3px 7px',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {pin.attached
              ? t('comments.anchoredTo', { label: pin.targetLabel || c.anchor.targetId })
              : t('comments.detachedAnchor')}
          </div>
        )}

        {isEditing ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!editDraft.trim()) return;
              onEditComment(c.id, editDraft.trim());
              setEditingId(null);
            }}
            style={{ display: 'flex', flexDirection: 'column', gap: 6 }}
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
                padding: '6px 8px',
                fontSize: 12,
                outline: 'none',
                resize: 'vertical',
              }}
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6 }}>
              <button
                type="button"
                onClick={() => setEditingId(null)}
                style={{
                  padding: '4px 9px',
                  borderRadius: 8,
                  border: '1px solid #e2cfb0',
                  background: '#f4e8d0',
                  fontSize: 11,
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                {t('common.cancel')}
              </button>
              <button
                type="submit"
                style={{
                  padding: '4px 10px',
                  borderRadius: 8,
                  border: 'none',
                  background: '#ee7c2b',
                  color: '#ffffff',
                  fontSize: 11,
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                {t('comments.save')}
              </button>
            </div>
          </form>
        ) : (
          <div style={{ whiteSpace: 'pre-wrap', lineHeight: 1.45, color: '#2f2419' }}>
            {c.text}
          </div>
        )}

        {!readOnly && !isEditing && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
            <button
              type="button"
              onClick={() => onToggleResolve(c.id)}
              style={{
                padding: '3px 8px',
                borderRadius: 8,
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
                padding: '3px 8px',
                borderRadius: 8,
                border: '1px solid #e2cfb0',
                background: '#ffffff',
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
              onClick={() => {
                onDeleteComment(c.id);
                onSelectPin(null);
              }}
              style={{
                padding: '3px 8px',
                borderRadius: 8,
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

        {/* Hilo de respuestas */}
        {replies.length > 0 && (
          <div
            style={{
              borderTop: '1px solid #ebd9be',
              paddingTop: 6,
              display: 'flex',
              flexDirection: 'column',
              gap: 5,
              maxHeight: 140,
              overflowY: 'auto',
            }}
          >
            {replies.map((r) => (
              <div
                key={r.id}
                style={{
                  padding: '5px 7px',
                  borderRadius: 8,
                  background: '#f4e8d0',
                  fontSize: 11,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 2,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 4 }}>
                  <span style={{ fontSize: 9.5, color: '#7a6855' }}>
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
                        color: '#9c4030',
                        cursor: 'pointer',
                        fontSize: 11,
                        fontWeight: 700,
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

        {!readOnly && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!replyDraft.trim()) return;
              onAddReply(c.id, replyDraft.trim());
              setReplyDraft('');
            }}
            style={{ display: 'flex', gap: 5, borderTop: '1px solid #ebd9be', paddingTop: 6 }}
          >
            <input
              type="text"
              value={replyDraft}
              onChange={(e) => setReplyDraft(e.target.value)}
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
              disabled={!replyDraft.trim()}
              style={{
                padding: '0 10px',
                height: 28,
                borderRadius: 8,
                border: 'none',
                background: '#2a9d8f',
                color: '#ffffff',
                fontSize: 11,
                fontWeight: 700,
                cursor: 'pointer',
                opacity: replyDraft.trim() ? 1 : 0.45,
              }}
            >
              {t('comments.replySend')}
            </button>
          </form>
        )}
      </div>
    );
  };

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        pointerEvents: 'none',
        zIndex: 60,
      }}
    >
      {pins.map((pin) => {
        const isActive = activeCommentId === pin.comment.id;
        const resolved = Boolean(pin.comment.resolved);
        const replyCount = pin.comment.replies?.length ?? 0;

        return (
          <div
            key={pin.comment.id}
            style={{
              position: 'absolute',
              left: pin.x,
              top: pin.y,
              transform: `translate(-50%, -100%) scale(${invScale})`,
              transformOrigin: '50% 100%',
              pointerEvents: 'auto',
              zIndex: isActive ? 75 : 62,
            }}
          >
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                onSelectPin(isActive ? null : pin.comment.id);
              }}
              title={pin.comment.text}
              style={{
                position: 'relative',
                minWidth: 28,
                height: 28,
                padding: '0 7px',
                borderRadius: '14px 14px 14px 3px',
                border: isActive ? '2.5px solid #2f2419' : '2px solid #fffaf2',
                background: resolved ? '#2a9d8f' : '#ee7c2b',
                color: '#ffffff',
                fontSize: 11,
                fontWeight: 800,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 3,
                cursor: 'pointer',
                boxShadow: isActive
                  ? '0 6px 18px rgba(47, 36, 25, 0.34)'
                  : '0 4px 12px rgba(70, 52, 34, 0.24)',
                opacity: resolved && !isActive ? 0.78 : 1,
                transition: 'transform 0.12s ease',
              }}
            >
              <span>{resolved ? '✓' : pin.index}</span>
              {replyCount > 0 && (
                <span
                  style={{
                    fontSize: 9,
                    fontWeight: 700,
                    background: 'rgba(255,255,255,0.26)',
                    borderRadius: 999,
                    padding: '0 4px',
                  }}
                >
                  +{replyCount}
                </span>
              )}
            </button>

            {isActive && renderPopover(pin)}
          </div>
        );
      })}

      {/* Compositor flotante para pin nuevo recién ubicado */}
      {pendingPin && !readOnly && (
        <div
          data-menu-root
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
          style={{
            position: 'absolute',
            left: pendingPin.x,
            top: pendingPin.y,
            transform: `translate(-14px, -14px) scale(${invScale})`,
            transformOrigin: '14px 14px',
            pointerEvents: 'auto',
            zIndex: 85,
            display: 'flex',
            alignItems: 'flex-start',
            gap: 8,
          }}
        >
          <div
            style={{
              width: 28,
              height: 28,
              borderRadius: '14px 14px 14px 3px',
              background: '#ee7c2b',
              border: '2px solid #fffaf2',
              color: '#ffffff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 13,
              fontWeight: 800,
              boxShadow: '0 6px 18px rgba(238, 124, 43, 0.42)',
              flexShrink: 0,
            }}
          >
            +
          </div>
          <form
            onSubmit={submitPending}
            style={{
              width: 264,
              background: '#fffaf2',
              border: '1.5px solid #ee7c2b',
              borderRadius: 14,
              boxShadow: '0 14px 36px rgba(70, 52, 34, 0.25)',
              padding: 10,
              display: 'flex',
              flexDirection: 'column',
              gap: 7,
            }}
          >
            <div style={{ fontSize: 11, fontWeight: 700, color: '#7a6855' }}>
              {pendingPin.targetLabel
                ? t('comments.newPinOn', { label: pendingPin.targetLabel })
                : t('comments.newPinFree')}
            </div>
            <textarea
              ref={pendingInputRef}
              rows={2}
              value={pendingText}
              onChange={(e) => setPendingText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  e.stopPropagation();
                  onCancelPendingPin?.();
                } else if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  submitPending(e);
                }
              }}
              placeholder={t('comments.placeholder')}
              style={{
                width: '100%',
                borderRadius: 8,
                border: '1px solid #d7be98',
                background: '#ffffff',
                padding: '6px 8px',
                fontSize: 12,
                color: '#2f2419',
                outline: 'none',
                resize: 'vertical',
              }}
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6 }}>
              <button
                type="button"
                onClick={() => onCancelPendingPin?.()}
                style={{
                  padding: '4px 9px',
                  borderRadius: 8,
                  border: '1px solid #e2cfb0',
                  background: '#f4e8d0',
                  color: '#463f39',
                  fontSize: 11,
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                {t('common.cancel')}
              </button>
              <button
                type="submit"
                disabled={!pendingText.trim()}
                style={{
                  padding: '4px 11px',
                  borderRadius: 8,
                  border: 'none',
                  background: '#ee7c2b',
                  color: '#ffffff',
                  fontSize: 11,
                  fontWeight: 700,
                  cursor: 'pointer',
                  opacity: pendingText.trim() ? 1 : 0.45,
                }}
              >
                {t('comments.publish')}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

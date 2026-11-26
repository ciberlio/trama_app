import React from 'react';
import { Icon } from '../Icon';
import { t } from '../../i18n/es';
import type { WorkspaceComment } from '../../types/lienzo';

export interface CardCommentBadgeProps {
  cardId: string;
  cardTitle: string;
  comments: WorkspaceComment[];
  onOpenCardComments: (cardId: string, cardTitle: string) => void;
  compact?: boolean;
}

/**
 * Insignia/pin compacto de comentarios para tarjetas en vistas no espaciales
 * (Documento, Tabla, Tablero y Galería).
 */
export const CardCommentBadge: React.FC<CardCommentBadgeProps> = ({
  cardId,
  cardTitle,
  comments,
  onOpenCardComments,
  compact = false,
}) => {
  let openCount = 0;
  let totalCount = 0;
  for (const c of comments) {
    if (c.anchor?.kind === 'card' && c.anchor.targetId === cardId) {
      totalCount += 1;
      if (!c.resolved) openCount += 1;
    }
  }

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    onOpenCardComments(cardId, cardTitle);
  };

  if (openCount > 0) {
    return (
      <button
        type="button"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={handleClick}
        title={t('comments.openCount', { count: openCount })}
        aria-label={t('comments.openCount', { count: openCount })}
        className={`inline-flex items-center gap-1 rounded-full bg-[#ee7c2b] text-white font-bold shadow-sm hover:opacity-90 transition-opacity shrink-0 ${
          compact ? 'px-1.5 py-0.5 text-[10px]' : 'px-2 py-0.5 text-[10.5px]'
        }`}
      >
        <Icon name="comment" className="w-3 h-3" />
        <span>{openCount}</span>
      </button>
    );
  }

  if (totalCount > 0) {
    return (
      <button
        type="button"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={handleClick}
        title={`${totalCount} ${t('comments.filter.resolved').toLowerCase()}`}
        className={`inline-flex items-center gap-1 rounded-full bg-[#2a9d8f]/15 text-[#1d786d] font-bold hover:bg-[#2a9d8f]/25 transition-colors shrink-0 ${
          compact ? 'px-1.5 py-0.5 text-[10px]' : 'px-2 py-0.5 text-[10.5px]'
        }`}
      >
        <span>✓</span>
        <span>{totalCount}</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={handleClick}
      title={t('comments.addCardComment')}
      aria-label={t('comments.addCardComment')}
      className={`inline-flex items-center justify-center rounded-full text-muted-foreground/65 hover:text-[#c45b12] hover:bg-[#ee7c2b]/12 transition-colors shrink-0 ${
        compact ? 'w-6 h-6' : 'w-6 h-6'
      }`}
    >
      <Icon name="comment" className="w-3.5 h-3.5" />
    </button>
  );
};

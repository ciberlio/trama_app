import type {
  CommentAnchorTarget,
  CommentReply,
  LienzoViewport,
  WorkspaceComment,
} from '../types/lienzo';
import { newId } from './ids';

export type CommentFilter = 'all' | 'open' | 'resolved';

export interface CommentAnchorRect {
  x: number;
  y: number;
  width: number;
  height: number;
  label?: string;
}

export interface ResolvedCommentPin {
  comment: WorkspaceComment;
  index: number;
  x: number;
  y: number;
  attached: boolean;
  targetLabel?: string;
}

/**
 * Resuelve la posición `(x, y)` de un comentario con pin.
 * Si el comentario está anclado a un elemento presente en `rectMap`, el pin se desplaza
 * solidariamente con dicho elemento; si el elemento fue eliminado/enviado a papelera,
 * degrada limpiamente a las coordenadas guardadas (`attached: false`).
 */
export function resolveCommentPinPosition(
  comment: WorkspaceComment,
  rectMap: Map<string, CommentAnchorRect>
): { x: number; y: number; attached: boolean; targetLabel?: string } {
  if (comment.anchor) {
    const rect = rectMap.get(comment.anchor.targetId);
    if (rect) {
      const offsetX =
        typeof comment.anchor.offsetX === 'number'
          ? comment.anchor.offsetX
          : Math.max(12, rect.width - 14);
      const offsetY =
        typeof comment.anchor.offsetY === 'number' ? comment.anchor.offsetY : 14;
      return {
        x: Math.round(rect.x + offsetX),
        y: Math.round(rect.y + offsetY),
        attached: true,
        targetLabel: rect.label,
      };
    }
    return {
      x: Math.round(comment.x),
      y: Math.round(comment.y),
      attached: false,
    };
  }

  return {
    x: Math.round(comment.x),
    y: Math.round(comment.y),
    attached: true,
  };
}

export function resolveCommentPins(
  comments: WorkspaceComment[],
  rectMap: Map<string, CommentAnchorRect>
): ResolvedCommentPin[] {
  return comments.map((comment, idx) => {
    const pos = resolveCommentPinPosition(comment, rectMap);
    return {
      comment,
      index: idx + 1,
      x: pos.x,
      y: pos.y,
      attached: pos.attached,
      targetLabel: pos.targetLabel,
    };
  });
}

export function filterComments(
  comments: WorkspaceComment[],
  filter: CommentFilter
): WorkspaceComment[] {
  if (filter === 'open') return comments.filter((c) => !c.resolved);
  if (filter === 'resolved') return comments.filter((c) => Boolean(c.resolved));
  return comments;
}

export function countOpenComments(comments: WorkspaceComment[]): number {
  let count = 0;
  for (const c of comments) {
    if (!c.resolved) count += 1;
  }
  return count;
}

export function createWorkspaceComment(params: {
  x: number;
  y: number;
  text: string;
  anchor?: CommentAnchorTarget;
  now?: number;
}): WorkspaceComment {
  const now = params.now ?? Date.now();
  return {
    id: newId('cmt'),
    x: Math.round(params.x),
    y: Math.round(params.y),
    text: params.text.trim(),
    createdAt: now,
    resolved: false,
    replies: [],
    ...(params.anchor ? { anchor: params.anchor } : {}),
  };
}

export function editCommentInList(
  comments: WorkspaceComment[],
  id: string,
  text: string,
  now: number = Date.now()
): WorkspaceComment[] {
  const clean = text.trim();
  if (!clean) return comments;
  return comments.map((c) =>
    c.id === id ? { ...c, text: clean, updatedAt: now } : c
  );
}

export function toggleResolveCommentInList(
  comments: WorkspaceComment[],
  id: string,
  now: number = Date.now()
): WorkspaceComment[] {
  return comments.map((c) =>
    c.id === id ? { ...c, resolved: !c.resolved, updatedAt: now } : c
  );
}

export function addReplyInList(
  comments: WorkspaceComment[],
  commentId: string,
  text: string,
  now: number = Date.now()
): WorkspaceComment[] {
  const clean = text.trim();
  if (!clean) return comments;
  const reply: CommentReply = {
    id: newId('rpl'),
    text: clean,
    createdAt: now,
  };
  return comments.map((c) =>
    c.id === commentId
      ? { ...c, replies: [...(c.replies ?? []), reply], updatedAt: now }
      : c
  );
}

export function removeReplyInList(
  comments: WorkspaceComment[],
  commentId: string,
  replyId: string,
  now: number = Date.now()
): WorkspaceComment[] {
  return comments.map((c) =>
    c.id === commentId
      ? {
          ...c,
          replies: (c.replies ?? []).filter((r) => r.id !== replyId),
          updatedAt: now,
        }
      : c
  );
}

export function removeCommentInList(
  comments: WorkspaceComment[],
  id: string
): WorkspaceComment[] {
  return comments.filter((c) => c.id !== id);
}

/**
 * Calcula un viewport centrado sobre `(pointX, pointY)` asegurando un nivel de zoom legible.
 */
export function computeCenterViewportForPoint(
  pointX: number,
  pointY: number,
  containerWidth: number,
  containerHeight: number,
  currentZoom: number
): LienzoViewport {
  const safeZoom = Math.max(0.65, Math.min(1.4, Number.isFinite(currentZoom) ? currentZoom : 1));
  return {
    x: Math.round(containerWidth / 2 - pointX * safeZoom),
    y: Math.round(containerHeight / 2 - pointY * safeZoom),
    zoom: safeZoom,
  };
}

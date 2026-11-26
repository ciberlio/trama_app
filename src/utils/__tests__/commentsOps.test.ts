import { describe, expect, it } from 'vitest';
import {
  addReplyInList,
  computeCenterViewportForPoint,
  countOpenComments,
  createWorkspaceComment,
  editCommentInList,
  filterComments,
  removeCommentInList,
  removeReplyInList,
  resolveCommentPinPosition,
  resolveCommentPins,
  toggleResolveCommentInList,
  type CommentAnchorRect,
} from '../commentsOps';

describe('commentsOps (Etapa 6c)', () => {
  it('resuelve pines anclados siguiendo el movimiento del elemento y degrada si se borra', () => {
    const c = createWorkspaceComment({
      x: 100,
      y: 80,
      text: 'Revisar bloque',
      anchor: { kind: 'object', targetId: 'obj-1', offsetX: 40, offsetY: 25 },
      now: 1000,
    });

    const rectsBefore = new Map<string, CommentAnchorRect>([
      ['obj-1', { x: 200, y: 150, width: 220, height: 120, label: 'Nota clave' }],
    ]);
    const p1 = resolveCommentPinPosition(c, rectsBefore);
    expect(p1).toEqual({ x: 240, y: 175, attached: true, targetLabel: 'Nota clave' });

    // Si el elemento se mueve, el pin se desplaza solidariamente
    const rectsMoved = new Map<string, CommentAnchorRect>([
      ['obj-1', { x: 520, y: 310, width: 220, height: 120, label: 'Nota clave' }],
    ]);
    const p2 = resolveCommentPinPosition(c, rectsMoved);
    expect(p2).toEqual({ x: 560, y: 335, attached: true, targetLabel: 'Nota clave' });

    // Si el elemento desaparece, degrada limpiamente a las coordenadas guardadas
    const pDetached = resolveCommentPinPosition(c, new Map());
    expect(pDetached).toEqual({ x: 100, y: 80, attached: false });
  });

  it('soporta editar, responder en hilo, resolver/reabrir, filtrar y eliminar', () => {
    const c1 = createWorkspaceComment({ x: 10, y: 20, text: 'Inicial', now: 1000 });
    const c2 = createWorkspaceComment({ x: 30, y: 40, text: 'Segundo', now: 1100 });
    let list = [c1, c2];

    list = editCommentInList(list, c1.id, 'Editado', 1200);
    expect(list[0].text).toBe('Editado');
    expect(list[0].updatedAt).toBe(1200);

    list = addReplyInList(list, c1.id, 'Primera respuesta', 1300);
    expect(list[0].replies).toHaveLength(1);
    const replyId = list[0].replies![0].id;

    list = toggleResolveCommentInList(list, c1.id, 1400);
    expect(countOpenComments(list)).toBe(1);
    expect(filterComments(list, 'open').map((c) => c.id)).toEqual([c2.id]);
    expect(filterComments(list, 'resolved').map((c) => c.id)).toEqual([c1.id]);

    list = removeReplyInList(list, c1.id, replyId, 1500);
    expect(list[0].replies).toHaveLength(0);

    const pins = resolveCommentPins(list, new Map());
    expect(pins.map((p) => p.index)).toEqual([1, 2]);

    list = removeCommentInList(list, c2.id);
    expect(list).toHaveLength(1);
  });

  it('calcula viewport centrado sobre un pin manteniendo un zoom legible', () => {
    const vp = computeCenterViewportForPoint(500, 300, 1000, 600, 0.3);
    expect(vp.zoom).toBe(0.65);
    expect(Math.round(500 * vp.zoom + vp.x)).toBe(500);
    expect(Math.round(300 * vp.zoom + vp.y)).toBe(300);
  });
});

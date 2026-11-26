import { useEffect, useRef } from 'react';

export function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (target.isContentEditable) return true;
  return Boolean(target.closest('[contenteditable="true"]'));
}

export interface UseWorkspaceShortcutsOptions {
  enabled?: boolean;
  onDelete?: () => void;
  onEscape?: () => void;
  onUndo?: () => void;
  onRedo?: () => void;
}

/**
 * Atajos globales seguros para los tableros de TRAMA (Vistas, Lienzo y Entramado):
 * - Supr (`Delete`): borra el elemento seleccionado solo fuera de campos de texto.
 * - `Escape`: si el foco está en un campo editable lo desenfoca; fuera de edición ejecuta `onEscape`.
 * - `Ctrl/Cmd+Z` y `Ctrl/Cmd+Y` / `Ctrl/Cmd+Shift+Z`: deshacer y rehacer solo fuera de campos editables
 *   para preservar el Undo nativo del navegador en `<input>` y `<textarea>`.
 */
export function useWorkspaceShortcuts({
  enabled = true,
  onDelete,
  onEscape,
  onUndo,
  onRedo,
}: UseWorkspaceShortcutsOptions): void {
  const onDeleteRef = useRef(onDelete);
  const onEscapeRef = useRef(onEscape);
  const onUndoRef = useRef(onUndo);
  const onRedoRef = useRef(onRedo);
  onDeleteRef.current = onDelete;
  onEscapeRef.current = onEscape;
  onUndoRef.current = onUndo;
  onRedoRef.current = onRedo;

  useEffect(() => {
    if (!enabled) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      const activeEl = document.activeElement;
      const editing = isEditableTarget(e.target) || isEditableTarget(activeEl);

      if (e.key === 'Escape') {
        if (editing) {
          if (activeEl instanceof HTMLElement) {
            activeEl.blur();
          }
          return;
        }
        if (onEscapeRef.current) {
          e.preventDefault();
          onEscapeRef.current();
        }
        return;
      }

      const mod = e.ctrlKey || e.metaKey;
      if (mod && !e.altKey && !editing) {
        const lower = e.key.toLowerCase();
        if (lower === 'z' && !e.shiftKey && onUndoRef.current) {
          e.preventDefault();
          onUndoRef.current();
          return;
        }
        if (
          ((lower === 'z' && e.shiftKey) || (lower === 'y' && !e.shiftKey)) &&
          onRedoRef.current
        ) {
          e.preventDefault();
          onRedoRef.current();
          return;
        }
      }

      if (e.key === 'Delete' && !editing && onDeleteRef.current) {
        onDeleteRef.current();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [enabled]);
}

/**
 * Cierra menús desplegados al hacer clic en cualquier zona del espacio de trabajo
 * que no sea un menú, un botón o un elemento interactivo de formulario/menú.
 */
export function useOutsideMenuDismiss(enabled: boolean, onDismiss: () => void): void {
  const onDismissRef = useRef(onDismiss);
  onDismissRef.current = onDismiss;

  useEffect(() => {
    if (!enabled) return;

    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target;
      if (!(target instanceof HTMLElement)) return;
      if (
        target.closest(
          '[data-menu-root], button, a, input, select, textarea, label, [role="menu"], [role="dialog"], [role="listbox"]'
        )
      ) {
        return;
      }
      onDismissRef.current();
    };

    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, [enabled]);
}

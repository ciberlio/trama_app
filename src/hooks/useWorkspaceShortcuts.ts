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
}

/**
 * Atajos globales seguros para los tableros de TRAMA (Vistas, Lienzo y Entramado):
 * - Supr (`Delete`): borra el elemento seleccionado solo fuera de campos de texto.
 * - `Escape`: si el foco está en un campo editable lo desenfoca; fuera de edición ejecuta `onEscape`.
 */
export function useWorkspaceShortcuts({
  enabled = true,
  onDelete,
  onEscape,
}: UseWorkspaceShortcutsOptions): void {
  const onDeleteRef = useRef(onDelete);
  const onEscapeRef = useRef(onEscape);
  onDeleteRef.current = onDelete;
  onEscapeRef.current = onEscape;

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

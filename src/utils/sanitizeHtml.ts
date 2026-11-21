import DOMPurify from 'dompurify';

const FORBID_TAGS = [
  'script',
  'iframe',
  'object',
  'embed',
  'form',
  'input',
  'textarea',
  'button',
  'select',
  'style',
  'meta',
  'link',
  'base',
];

const FORBID_ATTR = [
  'onerror',
  'onload',
  'onclick',
  'onmouseover',
  'onmouseenter',
  'onfocus',
  'onblur',
  'oninput',
  'onchange',
  'onsubmit',
];

/**
 * Sanitiza HTML que se inyectará en el DOM de TRAMA (Regla H2, Caso 1).
 * Usar en commit/importación de RichTextBody y HTML renderizado de Markdown/Doc.
 * NO usar en código fuente (`code-snippet`), fuente Markdown ni widget HTML en iframe aislado.
 */
export function sanitizeHtml(dirty: string): string {
  if (!dirty) return '';
  return DOMPurify.sanitize(dirty, {
    USE_PROFILES: { html: true },
    FORBID_TAGS,
    FORBID_ATTR,
  });
}

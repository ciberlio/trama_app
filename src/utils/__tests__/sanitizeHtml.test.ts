// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { sanitizeHtml } from '../sanitizeHtml';

describe('sanitizeHtml (H2)', () => {
  it('strips script tags and inline event handlers', () => {
    const dirty = '<p>Hola</p><script>alert("xss")</script><img src="x" onerror="alert(1)" /><div onclick="evil()">Texto</div>';
    const clean = sanitizeHtml(dirty);
    expect(clean).not.toContain('<script');
    expect(clean).not.toContain('onerror');
    expect(clean).not.toContain('onclick');
    expect(clean).toContain('<p>Hola</p>');
    expect(clean).toContain('Texto');
  });

  it('neutralizes javascript: URLs and forbids embedded iframes/forms', () => {
    const dirty = '<a href="javascript:alert(1)">Link</a><iframe src="https://evil.test"></iframe><form><input /></form>';
    const clean = sanitizeHtml(dirty);
    expect(clean).not.toContain('javascript:');
    expect(clean).not.toContain('<iframe');
    expect(clean).not.toContain('<form');
    expect(clean).not.toContain('<input');
  });

  it('preserves safe rich-text formatting markup', () => {
    const html = '<h3>Título</h3><p>Texto con <strong>negrita</strong>, <em>cursiva</em> y <u>subrayado</u>.</p><ul><li>Uno</li><li>Dos</li></ul>';
    const clean = sanitizeHtml(html);
    expect(clean).toContain('<h3>Título</h3>');
    expect(clean).toContain('<strong>negrita</strong>');
    expect(clean).toContain('<em>cursiva</em>');
    expect(clean).toContain('<u>subrayado</u>');
    expect(clean).toContain('<ul><li>Uno</li><li>Dos</li></ul>');
  });

  it('returns empty string for empty input', () => {
    expect(sanitizeHtml('')).toBe('');
  });
});

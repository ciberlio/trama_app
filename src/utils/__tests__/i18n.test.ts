import { describe, expect, it } from 'vitest';
import {
  formatRelativeTimeEs,
  getPriorityLabel,
  getStatusLabel,
  getViewLabel,
  t,
} from '../../i18n/es';

describe('i18n/es', () => {
  it('interpolates parameters and translates brand & hub keys', () => {
    expect(t('brand.name')).toBe('TRAMA');
    expect(t('hub.tab.bolsillo', { count: 4 })).toBe('Bolsillo (4)');
    expect(t('hub.entramado.summary', { hilos: 3, folders: 2 })).toBe(
      '3 Hilos activos en 2 Carpetas.'
    );
  });

  it('maps internal English enums to Spanish UI labels', () => {
    expect(getStatusLabel('Backlog')).toBe('Pendiente');
    expect(getStatusLabel('In Progress')).toBe('En progreso');
    expect(getStatusLabel('Done')).toBe('Completado');

    expect(getPriorityLabel('Low')).toBe('Baja');
    expect(getPriorityLabel('Medium')).toBe('Media');
    expect(getPriorityLabel('High')).toBe('Alta');

    expect(getViewLabel('mindmap')).toBe('Mapa');
    expect(getViewLabel('kanban')).toBe('Tablero');
    expect(getViewLabel('slide')).toBe('Presentación');
    expect(getViewLabel('lienzo')).toBe('Lienzo');
  });

  it('formats relative time in Spanish', () => {
    const now = 1_700_000_000_000;
    expect(formatRelativeTimeEs(now - 10_000, now)).toBe('Ahora mismo');
    expect(formatRelativeTimeEs(now - 5 * 60_000, now)).toMatch(/hace 5 min/i);
    expect(formatRelativeTimeEs(now - 2 * 3_600_000, now)).toMatch(/hace 2 h/i);
    expect(formatRelativeTimeEs(now - 3 * 86_400_000, now)).toMatch(/hace 3 d/i);
  });
});

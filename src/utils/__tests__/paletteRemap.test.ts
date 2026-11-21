import { describe, expect, it } from 'vitest';
import type { LienzoObject } from '../../types/lienzo';
import {
  DESERT_DUNE_CHART_COLORS,
  remapDarkColor,
  remapDarkColorOr,
  remapLienzoObjectColors,
} from '../paletteRemap';

describe('paletteRemap', () => {
  it('deterministically remaps known BoardOS dark colors to Desert Dune', () => {
    expect(remapDarkColor('#1e293b')).toBe('#f4e8d0');
    expect(remapDarkColor('#1A5FBD')).toBe('#ee7c2b');
    expect(remapDarkColor('#74afff')).toBe('#3b7a9e');
    expect(remapDarkColor('#7c3aed')).toBe('#2a9d8f');
    expect(remapDarkColor('#ffce47')).toBe('#f6d57a');
    expect(remapDarkColor('#eef2f7')).toBe('#463f39');
  });

  it('preserves unknown custom colors and handles undefined safely', () => {
    expect(remapDarkColor('#123456')).toBe('#123456');
    expect(remapDarkColor('rgb(10, 20, 30)')).toBe('rgb(10, 20, 30)');
    expect(remapDarkColor(undefined)).toBeUndefined();
    expect(remapDarkColorOr(undefined, '#ee7c2b')).toBe('#ee7c2b');
  });

  it('remaps colors nested inside a LienzoObject cleanly', () => {
    const sample: LienzoObject = {
      id: 'obj-1',
      type: 'gantt',
      x: 0,
      y: 0,
      width: 400,
      height: 220,
      color: '#1e293b',
      borderColor: '#2c384e',
      ganttTasks: [
        { id: 't1', name: 'Fase 1', start: 0, duration: 2, color: '#3b82f6' },
        { id: 't2', name: 'Fase 2', start: 2, duration: 3, color: '#10b981' },
      ],
      calendarEvents: [{ id: 'e1', date: '2026-11-21', title: 'Hito', color: '#74afff' }],
    };

    const mapped = remapLienzoObjectColors(sample);
    expect(mapped.color).toBe('#f4e8d0');
    expect(mapped.borderColor).toBe('#d8c09c');
    expect(mapped.ganttTasks?.[0].color).toBe('#3b7a9e');
    expect(mapped.ganttTasks?.[1].color).toBe('#2a9d8f');
    expect(mapped.calendarEvents?.[0].color).toBe('#3b7a9e');
    expect(DESERT_DUNE_CHART_COLORS[0]).toBe('#ee7c2b');
  });
});

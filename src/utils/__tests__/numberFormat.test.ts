import { describe, expect, it } from 'vitest';
import { formatEsArNumber, parseEsArNumericInput } from '../numberFormat';

describe('numberFormat (O-A1 / R2-O1)', () => {
  it('formatea enteros grandes, negativos y decimales en es-AR preservando hasta 4 decimales', () => {
    expect(formatEsArNumber(2400000)).toBe('2.400.000');
    expect(formatEsArNumber(-950000)).toBe('-950.000');
    expect(formatEsArNumber(0)).toBe('0');
    expect(formatEsArNumber(-0)).toBe('0');
    expect(formatEsArNumber(-0.0000000001)).toBe('0');
    expect(formatEsArNumber(0.21)).toBe('0,21');
    expect(formatEsArNumber(0.245)).toBe('0,245');
    expect(formatEsArNumber(8.5)).toBe('8,5');
    expect(formatEsArNumber(1250.5)).toBe('1.250,5');
    expect(formatEsArNumber('')).toBe('');
    expect(formatEsArNumber(null)).toBe('');
    expect(formatEsArNumber(undefined)).toBe('');
  });

  it('mantiene biyección exacta parseEsArNumericInput(formatEsArNumber(x)) === x en 21 casos borde', () => {
    const samples = [
      0,
      -0,
      1,
      10,
      100,
      1000,
      1234,
      38200,
      2400000,
      -950000,
      -1500,
      0.21,
      0.245,
      0.1234,
      1.234,
      12.345,
      999.999,
      1000.001,
      8.5,
      -0.15,
      14500000.75,
    ];

    for (const x of samples) {
      const formatted = formatEsArNumber(x);
      const parsed = parseEsArNumericInput(formatted);
      expect(parsed).toBe(Object.is(x, -0) ? 0 : x);
    }
  });

  it('parsea entradas interactivas, permite vaciado y rechaza texto no numérico', () => {
    expect(parseEsArNumericInput('')).toBe('');
    expect(parseEsArNumericInput('   ')).toBe('');
    expect(parseEsArNumericInput('2.400.000')).toBe(2400000);
    expect(parseEsArNumericInput('2400000')).toBe(2400000);
    expect(parseEsArNumericInput('0.245')).toBe(0.245);
    expect(parseEsArNumericInput('0,245')).toBe(0.245);
    expect(parseEsArNumericInput('38.200')).toBe(38200);
    expect(parseEsArNumericInput('-0.15')).toBe(-0.15);
    expect(parseEsArNumericInput('1.250,50')).toBe(1250.5);
    expect(parseEsArNumericInput('texto')).toBeNull();
    expect(parseEsArNumericInput('12abc')).toBeNull();
  });
});

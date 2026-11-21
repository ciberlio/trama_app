import { describe, expect, it } from 'vitest';
import { evaluateMathExpression } from '../mathEval';

describe('mathEval', () => {
  it('evaluates standard arithmetic with precedence and parentheses', () => {
    expect(evaluateMathExpression('2 + 3 * 4')).toBe(14);
    expect(evaluateMathExpression('(2 + 3) * 4')).toBe(20);
    expect(evaluateMathExpression('2 ^ 3 ^ 2')).toBe(512);
    expect(evaluateMathExpression('-5 + 12 / 4')).toBe(-2);
  });

  it('supports math functions, constants, and variable x', () => {
    expect(evaluateMathExpression('sqrt(16) + abs(-3)')).toBe(7);
    expect(evaluateMathExpression('x^2 + 2*x + 1', { x: 3 })).toBe(16);
    expect(evaluateMathExpression('f(x) = sin(x) * 3', { x: Math.PI / 2 })).toBeCloseTo(3, 6);
    expect(evaluateMathExpression('sin(pi / 2)')).toBeCloseTo(1, 6);
  });

  it('rejects arbitrary JS code or malformed input safely', () => {
    expect(evaluateMathExpression('alert(1)')).toBeNull();
    expect(evaluateMathExpression('window.location')).toBeNull();
    expect(evaluateMathExpression('1 / 0')).toBeNull();
    expect(evaluateMathExpression('(2 + 3')).toBeNull();
  });
});

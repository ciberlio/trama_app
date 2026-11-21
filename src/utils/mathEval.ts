/**
 * Evaluador aritmético seguro mediante descenso recursivo.
 * Prohibido usar `eval` o `new Function`.
 * Soporta +, -, *, /, ^, paréntesis, signos unarios, constantes (pi, e),
 * variable opcional `x` y funciones matemáticas estándar.
 */

type Token =
  | { kind: 'num'; value: number }
  | { kind: 'id'; value: string }
  | { kind: 'op'; value: '+' | '-' | '*' | '/' | '^' }
  | { kind: 'lparen' }
  | { kind: 'rparen' };

function tokenize(input: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;

  while (i < input.length) {
    const ch = input[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if ((ch >= '0' && ch <= '9') || ch === '.') {
      let numStr = '';
      let dotCount = 0;
      while (i < input.length && ((input[i] >= '0' && input[i] <= '9') || input[i] === '.')) {
        if (input[i] === '.') dotCount++;
        if (dotCount > 1) throw new Error('Número inválido');
        numStr += input[i++];
      }
      const val = Number(numStr);
      if (!Number.isFinite(val)) throw new Error('Número inválido');
      tokens.push({ kind: 'num', value: val });
      continue;
    }
    if ((ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z') || ch === '_') {
      let id = '';
      while (i < input.length && /[a-zA-Z0-9_]/.test(input[i])) {
        id += input[i++];
      }
      tokens.push({ kind: 'id', value: id.toLowerCase() });
      continue;
    }
    if (ch === '+' || ch === '-' || ch === '*' || ch === '/' || ch === '^') {
      tokens.push({ kind: 'op', value: ch });
      i++;
      continue;
    }
    if (ch === '(') {
      tokens.push({ kind: 'lparen' });
      i++;
      continue;
    }
    if (ch === ')') {
      tokens.push({ kind: 'rparen' });
      i++;
      continue;
    }
    throw new Error(`Carácter no permitido: ${ch}`);
  }

  return tokens;
}

const MATH_FUNCS: Record<string, (v: number) => number> = {
  sin: Math.sin,
  cos: Math.cos,
  tan: Math.tan,
  sqrt: Math.sqrt,
  abs: Math.abs,
  log: Math.log10,
  ln: Math.log,
  exp: Math.exp,
  floor: Math.floor,
  ceil: Math.ceil,
  round: Math.round,
};

export function evaluateMathExpression(
  expression: string,
  variables: Record<string, number> = {}
): number | null {
  const trimmed = expression
    .trim()
    .replace(/^(?:f\s*\(\s*x\s*\)|y)\s*=\s*/i, '');
  if (!trimmed || trimmed.length > 256) return null;

  try {
    const tokens = tokenize(trimmed);
    if (tokens.length === 0) return null;

    let pos = 0;
    const peek = () => tokens[pos];
    const consume = () => tokens[pos++];

    const parseExpression = (): number => {
      let left = parseTerm();
      while (peek()?.kind === 'op' && (peek() as { value: string }).value.match(/^[+-]$/)) {
        const op = (consume() as { kind: 'op'; value: '+' | '-' }).value;
        const right = parseTerm();
        left = op === '+' ? left + right : left - right;
      }
      return left;
    };

    const parseTerm = (): number => {
      let left = parsePower();
      while (peek()?.kind === 'op' && (peek() as { value: string }).value.match(/^[*/]$/)) {
        const op = (consume() as { kind: 'op'; value: '*' | '/' }).value;
        const right = parsePower();
        left = op === '*' ? left * right : left / right;
      }
      return left;
    };

    const parsePower = (): number => {
      const base = parseUnary();
      if (peek()?.kind === 'op' && (peek() as { value: string }).value === '^') {
        consume();
        const exp = parsePower();
        return Math.pow(base, exp);
      }
      return base;
    };

    const parseUnary = (): number => {
      const tok = peek();
      if (tok?.kind === 'op' && (tok.value === '+' || tok.value === '-')) {
        consume();
        const val = parseUnary();
        return tok.value === '-' ? -val : val;
      }
      return parsePrimary();
    };

    const parsePrimary = (): number => {
      const tok = peek();
      if (!tok) throw new Error('Fin inesperado');

      if (tok.kind === 'num') {
        consume();
        return tok.value;
      }

      if (tok.kind === 'lparen') {
        consume();
        const val = parseExpression();
        if (peek()?.kind !== 'rparen') throw new Error('Falta paréntesis de cierre');
        consume();
        return val;
      }

      if (tok.kind === 'id') {
        consume();
        if (tok.value === 'pi') return Math.PI;
        if (tok.value === 'e') return Math.E;
        if (Object.prototype.hasOwnProperty.call(variables, tok.value)) {
          return variables[tok.value];
        }
        const fn = MATH_FUNCS[tok.value];
        if (fn && peek()?.kind === 'lparen') {
          consume();
          const arg = parseExpression();
          if (peek()?.kind !== 'rparen') throw new Error('Falta paréntesis de cierre');
          consume();
          return fn(arg);
        }
        throw new Error(`Identificador desconocido: ${tok.value}`);
      }

      throw new Error('Token inesperado');
    };

    const result = parseExpression();
    if (pos !== tokens.length || !Number.isFinite(result)) return null;
    return result;
  } catch {
    return null;
  }
}

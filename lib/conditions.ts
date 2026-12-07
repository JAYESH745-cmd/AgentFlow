type Scalar = string | number | boolean | null;

// Conditions deliberately support a small expression language, not JavaScript.
export function evaluateCondition(expression: string, data: unknown): boolean {
  const match = expression.trim().match(/^(!)?data((?:\.[A-Za-z_$][\w$]*)+)(?:\s*(===|!==|==|!=|>=|<=|>|<)\s*(.+))?$/);
  if (!match) throw new Error("Unsupported condition");
  const [, negate, path, operator, rawValue] = match;
  if (negate && operator) throw new Error("Unsupported condition");
  let value: unknown = data;
  for (const key of path.slice(1).split('.')) {
    if (['__proto__', 'prototype', 'constructor'].includes(key) || value === null || typeof value !== 'object' || !Object.hasOwn(value, key)) {
      throw new Error("Unknown condition field");
    }
    value = (value as Record<string, unknown>)[key];
  }
  if (!operator) return negate ? !value : Boolean(value);
  let expected: Scalar;
  try {
    const literal = rawValue.trim();
    expected = literal.startsWith("'") && literal.endsWith("'") && !literal.slice(1, -1).includes("'")
      ? literal.slice(1, -1)
      : JSON.parse(literal);
  } catch {
    throw new Error("Invalid condition value");
  }
  if ((expected !== null && !['string', 'number', 'boolean'].includes(typeof expected)) ||
      (value !== null && !['string', 'number', 'boolean'].includes(typeof value))) {
    throw new Error("Condition values must be scalar");
  }
  if (operator === '===' || operator === '==') return value === expected;
  if (operator === '!==' || operator === '!=') return value !== expected;
  if (typeof value !== typeof expected || (typeof value !== 'number' && typeof value !== 'string')) {
    throw new Error("Condition values cannot be compared");
  }
  const other = expected as typeof value;
  switch (operator) {
    case '>': return value > other;
    case '<': return value < other;
    case '>=': return value >= other;
    case '<=': return value <= other;
    default: throw new Error("Unsupported condition");
  }
}

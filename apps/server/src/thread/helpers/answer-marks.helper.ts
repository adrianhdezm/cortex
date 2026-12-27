/** The marks a model puts around a whole answer: how each opens, and how it closes. */
const MARKS: readonly (readonly [string, string])[] = [
  ['**', '**'],
  ['*', '*'],
  ['`', '`'],
  ['"', '"'],
  ["'", "'"],
  ['“', '”'],
  ['„', '“'],
  ['„', '”'],
  ['‘', '’'],
  ['«', '»'],
  ['»', '«']
];

/** An answer without the marks around the whole of it. Those of a word in it stay, also when that is its first or its last. */
export function withoutMarksAround(answer: string): string {
  const text = answer.trim();
  for (const [open, close] of MARKS) {
    const inner = text.slice(open.length, -close.length);
    const isAround = text.length > open.length + close.length && text.startsWith(open) && text.endsWith(close);
    if (isAround && !inner.includes(open) && !inner.includes(close)) {
      return withoutMarksAround(inner);
    }
  }
  return text;
}

export function stripComments(src) {
  const blank = (m) => m.replace(/[^\n]/g, ' ');
  let out = src.replace(/\{\/\*[\s\S]*?\*\/\}/g, blank);   // {/* JSX comment */}
  out = out.replace(/\/\*[\s\S]*?\*\//g, blank);           // /* block */, incl. multi-line
  out = out.replace(/(^|[^:])\/\/[^\n]*/g, (m, p) => p + blank(m.slice(p.length)));
  return out;
}
// Blanks comment CONTENT while preserving every newline, so a guard's reported line numbers
// still match the real file. The [^:] guard keeps https:// intact. Wave 6; the repo's 71
// hand-rolled copies are frozen, not unified here.

export function renderSafeMarkdown(value: string): string {
  return value
    .replace(/\*\*/g, '')
    .replace(/^\s*[-*+]\s+/gm, '')
    .replace(/^\s*\d+[.)]\s+/gm, '');
}

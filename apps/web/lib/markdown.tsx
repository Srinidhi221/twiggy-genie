import React, { type ReactNode } from 'react';

function inlineMarkdown(text: string, keyPrefix: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  const pattern = /\*\*([^*]+)\*\*/g;
  let cursor = 0;
  let match: RegExpExecArray | null;
  let index = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > cursor) nodes.push(text.slice(cursor, match.index));
    nodes.push(<strong key={`${keyPrefix}-bold-${index}`}>{match[1]}</strong>);
    cursor = match.index + match[0].length;
    index += 1;
  }

  if (cursor < text.length) nodes.push(text.slice(cursor));
  return nodes.length > 0 ? nodes : [text];
}

type ListItem = { kind: 'ul' | 'ol'; text: string };

function listItem(line: string): ListItem | null {
  const unordered = line.match(/^\s*[-*+]\s+(.+)$/);
  if (unordered) return { kind: 'ul', text: unordered[1] };
  const ordered = line.match(/^\s*\d+[.)]\s+(.+)$/);
  if (ordered) return { kind: 'ol', text: ordered[1] };
  return null;
}

export function renderSafeMarkdown(value: string): ReactNode {
  const lines = value.split(/\r?\n/);
  const output: ReactNode[] = [];
  let index = 0;

  while (index < lines.length) {
    const item = listItem(lines[index]);
    if (item) {
      const items: string[] = [];
      const kind = item.kind;
      while (index < lines.length) {
        const next = listItem(lines[index]);
        if (!next || next.kind !== kind) break;
        items.push(next.text);
        index += 1;
      }
      const List = kind;
      output.push(
        <List key={`list-${index}`}>
          {items.map((text, itemIndex) => (
            <li key={`item-${itemIndex}`}>{inlineMarkdown(text, `list-${index}-${itemIndex}`)}</li>
          ))}
        </List>,
      );
      continue;
    }

    if (lines[index]) output.push(<span key={`line-${index}`}>{inlineMarkdown(lines[index], `line-${index}`)}</span>);
    if (index < lines.length - 1) output.push(<br key={`break-${index}`} />);
    index += 1;
  }

  return output;
}

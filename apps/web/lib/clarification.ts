export type ClarificationMessage = { role?: string; parts?: unknown[]; content?: unknown };

function messageText(message: ClarificationMessage) {
  if (typeof message.content === 'string') return message.content;
  return (message.parts ?? []).map((part) => {
    if (part && typeof part === 'object' && 'text' in part && typeof part.text === 'string') return part.text;
    return '';
  }).join(' ');
}

export function needsClarification(messages: ClarificationMessage[]): string | null {
  const latest = [...messages].reverse().find((message) => message.role === 'user');
  if (!latest) return null;
  const text = messageText(latest).trim().toLowerCase().replace(/[.!?,]+/g, ' ').replace(/\s+/g, ' ');
  if (/^(make it two|make it \d+|do that|something nice|surprise me|order something|i want something)$/.test(text)) {
    return text.startsWith('make it') ? 'What dish would you like me to make that quantity of?' : 'What kind of food would you like, and what budget should I use?';
  }
  return null;
}

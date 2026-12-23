export type ConfirmationMessage = { role?: string; parts?: unknown[]; content?: unknown };

function containsConfirmation(value: unknown, confirmationId: string): boolean {
  if (typeof value === 'string') return value.includes(confirmationId);
  if (Array.isArray(value)) return value.some((item) => containsConfirmation(item, confirmationId));
  if (value && typeof value === 'object') return Object.values(value).some((item) => containsConfirmation(item, confirmationId));
  return false;
}

function messageText(message: ConfirmationMessage) {
  if (typeof message.content === 'string') return message.content;
  return (message.parts ?? []).map((part) => {
    if (typeof part === 'object' && part !== null && 'text' in part && typeof part.text === 'string') return part.text;
    return '';
  }).join(' ');
}

export function canPlaceAfterNextUserMessage(messages: ConfirmationMessage[], confirmationId: string) {
  let previewIndex = -1;
  for (let index = 0; index < messages.length; index += 1) {
    const message = messages[index];
    if ((message.parts ?? []).some((part) => typeof part === 'object' && part !== null && 'type' in part && String(part.type).includes('preview_order') && containsConfirmation(part, confirmationId))) previewIndex = index;
  }
  if (previewIndex < 0) return false;
  const userMessages = messages.slice(previewIndex + 1).filter((message) => message.role === 'user');
  if (userMessages.length !== 1) return false;
  const text = messageText(userMessages[0]).toLowerCase();
  return /\b(confirm|yes|place|proceed|go ahead|do it)\b/.test(text) && !/\b(don't|do not|no|cancel|stop)\b/.test(text);
}

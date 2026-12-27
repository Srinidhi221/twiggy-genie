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

function previewNeedsExtraConfirmation(message: ConfirmationMessage): boolean {
  return (message.parts ?? []).some((part) => {
    if (!part || typeof part !== 'object') return false;
    const output = 'output' in part ? part.output : undefined;
    return Boolean(output && typeof output === 'object' && 'requiresExtraConfirmation' in output && output.requiresExtraConfirmation === true);
  });
}

export function canPlaceAfterNextUserMessage(messages: ConfirmationMessage[], confirmationId: string) {
  let previewIndex = -1;
  for (let index = 0; index < messages.length; index += 1) {
    const message = messages[index];
    if ((message.parts ?? []).some((part) => typeof part === 'object' && part !== null && 'type' in part && String(part.type).includes('preview_order') && containsConfirmation(part, confirmationId))) previewIndex = index;
  }
  if (previewIndex < 0) return false;
  const requiresExtraConfirmation = previewNeedsExtraConfirmation(messages[previewIndex]);
  const afterPreview = messages.slice(previewIndex + 1);
  const hasCartMutation = afterPreview.some((message) => (message.parts ?? []).some((part) => {
    if (!part || typeof part !== 'object') return false;
    const type = 'type' in part ? String(part.type) : '';
    return /tool-(add_to_cart|set_cart_item_quantity|clear_cart)/.test(type);
  }));
  if (hasCartMutation) return false;
  const userMessages = afterPreview.filter((message) => message.role === 'user');
  const latest = userMessages.at(-1);
  if (!latest) return false;
  const text = messageText(latest).toLowerCase().replace(/[.!?,]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (/\b(no|don't|do not|cancel|stop|swap|change|different|make it|add|remove)\b/.test(text)) return false;
  if (requiresExtraConfirmation && !/\b(total|2000|extra confirmation|rupees|rs|₹)\b/.test(text)) return false;
  const clearConfirmation = new Set([
    'yes', 'yes please', 'yes confirm', 'yes confirm and place', 'yes confirm and place the order', 'yes confirm and place it',
    'yes place order', 'yes place the order', 'yes place this order', 'yes place my order', 'yes place it', 'confirm order', 'confirm the order', 'confirm and place order',
    'confirm and place the order', 'confirm and place this order', 'confirm and place it', 'place order', 'place the order', 'place this order', 'place it', 'proceed with order',
    'proceed with the order', 'proceed with this order', 'proceed with it', 'go ahead and place order', 'go ahead and place the order', 'go ahead and place this order', 'go ahead and place it', 'do it',
  ]).has(text);
  return clearConfirmation || (requiresExtraConfirmation && /^(yes )?(i )?confirm the total( of .+)?$/.test(text));
}

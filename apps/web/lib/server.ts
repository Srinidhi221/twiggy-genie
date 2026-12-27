import path from 'node:path';
import { config } from 'dotenv';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

config({ path: path.resolve(process.cwd(), '../../.env') });

export const apiBaseUrl = process.env.API_BASE_URL ?? 'http://localhost:3000';
export const mcpBaseUrl = process.env.MCP_BASE_URL ?? 'http://localhost:3001';
export const SERVER_WAKE_MESSAGE = 'Waking up the server, please wait...';

export function isWakeUpStatus(status: number): boolean {
  return status === 502 || status === 503 || status === 504;
}

export function isHtmlBody(body: string): boolean {
  return /^\s*(<!doctype html|<html[\s>])/i.test(body);
}

function isTransientServiceError(error: unknown): boolean {
  const value = error as { message?: unknown; status?: unknown; statusCode?: unknown; responseBody?: unknown };
  const message = `${value?.message ?? error} ${value?.responseBody ?? ''}`;
  return isWakeUpStatus(Number(value?.status ?? value?.statusCode)) || /502|503|504|fetch failed|ECONNREFUSED|ECONNRESET|waking up the server|<html/i.test(message);
}

export async function retryReadOnly<T>(
  operation: () => Promise<T>,
  shouldRetry: (value: T) => boolean,
  sleep: (milliseconds: number) => Promise<void> = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds)),
  maxDurationMs = 60_000,
): Promise<T> {
  const started = Date.now();
  let delay = 500;
  while (true) {
    try {
      const result = await operation();
      if (!shouldRetry(result) || Date.now() - started + delay > maxDurationMs) return result;
    } catch (error) {
      if (!isTransientServiceError(error)) throw error;
      if (Date.now() - started + delay > maxDurationMs) throw error;
    }
    await sleep(delay);
    delay = Math.min(delay * 2, 5_000);
  }
}

export async function readOnlyApiRequest(path: string, token: string | undefined) {
  return retryReadOnly(
    () => apiRequest(path, token),
    (response) => isWakeUpStatus(response.status) || response.headers.get('content-type')?.toLowerCase().includes('text/html') === true,
  );
}

export async function apiRequest(path: string, token: string | undefined, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  headers.set('Content-Type', 'application/json');
  if (token) headers.set('Authorization', `Bearer ${token}`);
  return fetch(`${apiBaseUrl}${path}`, { ...init, headers, cache: 'no-store' });
}

export async function readJsonResponse(response: Response): Promise<Record<string, unknown>> {
  const body = await response.text();
  if (isWakeUpStatus(response.status) || isHtmlBody(body)) return { error: SERVER_WAKE_MESSAGE };
  if (!body.trim()) return { error: `The API returned an empty response (${response.status}). Check that the API service is running.` };
  try {
    return JSON.parse(body) as Record<string, unknown>;
  } catch {
    return { error: `The API returned an invalid response (${response.status}). Check the API service logs.` };
  }
}

const READ_ONLY_MCP_TOOLS = new Set(['search_restaurants', 'get_menu', 'view_cart', 'preview_order', 'track_order']);

export function isReadOnlyMcpTool(name: string): boolean {
  return READ_ONLY_MCP_TOOLS.has(name);
}

export function retryReadOnlyMcpTool<T>(token: string, name: string, args: Record<string, unknown> = {}) {
  return retryReadOnly(
    () => callMcpTool<T>(token, name, args),
    () => false,
  );
}

export async function callMcpTool<T>(token: string, name: string, args: Record<string, unknown> = {}): Promise<T> {
  const transport = new StreamableHTTPClientTransport(new URL('/mcp', mcpBaseUrl), {
    requestInit: { headers: { Authorization: `Bearer ${token}` } },
  });
  const client = new Client({ name: 'twiggy-genie-web', version: '1.0.0' });
  try {
    await client.connect(transport);
    const result = await client.callTool({ name, arguments: args });
    const content = result.content as Array<{ type: string; text?: string }> | undefined;
    if (result.isError) {
      const text = content?.find((part) => part.type === 'text');
      const message = text && 'text' in text ? text.text : '';
      throw new Error(isHtmlBody(message ?? '') ? SERVER_WAKE_MESSAGE : message || `MCP tool ${name} failed`);
    }
    if (result.structuredContent) return result.structuredContent as T;
    const text = content?.find((part) => part.type === 'text');
    const raw = text?.text ?? '{}';
    if (isHtmlBody(raw)) throw new Error(SERVER_WAKE_MESSAGE);
    return JSON.parse(raw) as T;
  } finally {
    await client.close();
  }
}

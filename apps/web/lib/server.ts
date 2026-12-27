import path from 'node:path';
import { config } from 'dotenv';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

config({ path: path.resolve(process.cwd(), '../../.env') });

export const apiBaseUrl = process.env.API_BASE_URL ?? 'http://localhost:3000';
export const mcpBaseUrl = process.env.MCP_BASE_URL ?? 'http://localhost:3001';

export async function apiRequest(path: string, token: string | undefined, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  headers.set('Content-Type', 'application/json');
  if (token) headers.set('Authorization', `Bearer ${token}`);
  return fetch(`${apiBaseUrl}${path}`, { ...init, headers, cache: 'no-store' });
}

export async function readJsonResponse(response: Response): Promise<Record<string, unknown>> {
  const body = await response.text();
  if (!body.trim()) return { error: `The API returned an empty response (${response.status}). Check that the API service is running.` };
  try {
    return JSON.parse(body) as Record<string, unknown>;
  } catch {
    return { error: `The API returned an invalid response (${response.status}). Check the API service logs.` };
  }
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
      throw new Error(text && 'text' in text ? text.text : `MCP tool ${name} failed`);
    }
    if (result.structuredContent) return result.structuredContent as T;
    const text = content?.find((part) => part.type === 'text');
    return JSON.parse(text?.text ?? '{}') as T;
  } finally {
    await client.close();
  }
}

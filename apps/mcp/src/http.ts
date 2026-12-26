import path from 'node:path';
import { config } from 'dotenv';
import express from 'express';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { authenticateBearerToken } from '../../api/src/auth.js';
import { userRepository } from '../../api/src/repository.js';
import { createMcpServer } from './server.js';
import { corsMiddleware } from '../../api/src/cors.js';
import type { CommerceRepository } from '../../api/src/commerce-types.js';
import type { UserRepository } from '../../api/src/types.js';

config({ path: path.resolve(process.cwd(), '../../.env') });

export type McpAppOptions = { jwtSecret?: string; users?: UserRepository; commerce?: CommerceRepository; corsOrigins?: string };

export function createMcpApp(options: McpAppOptions = {}) {
  const jwtSecret = options.jwtSecret ?? process.env.JWT_SECRET;
  if (!jwtSecret || jwtSecret.length < 16) throw new Error('JWT_SECRET must be at least 16 characters');
  const users = options.users ?? userRepository;
  const app = express();
  app.use(corsMiddleware(options.corsOrigins));
  app.use(express.json({ limit: '32kb' }));
  app.all('/mcp', async (req, res) => {
    try {
      const userId = await authenticateBearerToken(req.header('authorization'), jwtSecret, users);
      const server = createMcpServer(userId, users, options.commerce);
      const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
      await server.connect(transport);
      await transport.handleRequest(req, res, req.body);
    } catch (error) {
      if (!res.headersSent) res.status(401).json({ error: error instanceof Error ? error.message : 'Unauthorized' });
    }
  });
  app.get('/health', (_req, res) => res.json({ status: 'ok' }));
  return app;
}

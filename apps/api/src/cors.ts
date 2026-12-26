import type { RequestHandler } from 'express';

export function corsMiddleware(configuredOrigins = process.env.CORS_ORIGIN ?? ''): RequestHandler {
  const origins = configuredOrigins.split(',').map((origin) => origin.trim()).filter(Boolean);
  const allowsAnyOrigin = origins.includes('*');

  return (req, res, next) => {
    const origin = req.header('origin');
    const allowed = !origin || allowsAnyOrigin || origins.includes(origin);
    if (!allowed) {
      res.status(403).json({ error: 'Origin is not allowed' });
      return;
    }
    if (origin) {
      res.setHeader('Access-Control-Allow-Origin', allowsAnyOrigin ? '*' : origin);
      res.setHeader('Vary', 'Origin');
    }
    res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type, Accept, MCP-Protocol-Version, MCP-Session-Id');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS');
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  };
}

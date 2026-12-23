import jwt from 'jsonwebtoken';
import type { NextFunction, Request, Response } from 'express';
import type { UserRepository } from './types.js';

export type AuthenticatedRequest = Request & { userId?: string };

export function signToken(userId: string, secret: string): string {
  return jwt.sign({ sub: userId }, secret, { expiresIn: '7d' });
}

export function authMiddleware(secret: string, repository: UserRepository) {
  return async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    const header = req.header('authorization');
    if (!header?.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Missing bearer token' });
      return;
    }
    try {
      const payload = jwt.verify(header.slice(7), secret);
      if (typeof payload === 'string' || !payload.sub || typeof payload.sub !== 'string') throw new Error('Invalid token');
      const user = await repository.findById(payload.sub);
      if (!user) {
        res.status(401).json({ error: 'User not found' });
        return;
      }
      req.userId = user.id;
      next();
    } catch {
      res.status(401).json({ error: 'Invalid or expired token' });
    }
  };
}

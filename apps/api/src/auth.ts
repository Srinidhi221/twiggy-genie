import jwt from 'jsonwebtoken';
import type { NextFunction, Request, Response } from 'express';
import type { UserRepository } from './types.js';

export type AuthenticatedRequest = Request & { userId?: string };

export function signToken(userId: string, secret: string): string {
  return jwt.sign({ sub: userId }, secret, { expiresIn: '7d' });
}

export async function authenticateBearerToken(header: string | undefined, secret: string, repository: UserRepository): Promise<string> {
  if (!header?.startsWith('Bearer ')) throw new Error('Missing bearer token');
  const payload = jwt.verify(header.slice(7), secret);
  if (typeof payload === 'string' || !payload.sub || typeof payload.sub !== 'string') throw new Error('Invalid token');
  const user = await repository.findById(payload.sub);
  if (!user) throw new Error('User not found');
  return user.id;
}

export function authMiddleware(secret: string, repository: UserRepository) {
  return async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      req.userId = await authenticateBearerToken(req.header('authorization'), secret, repository);
      next();
    } catch {
      res.status(401).json({ error: 'Invalid or expired token' });
    }
  };
}

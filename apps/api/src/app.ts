import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import express, { type Request, type Response } from 'express';
import { ZodError } from 'zod';
import { DEFAULT_LOCATIONS } from './locations.js';
import { authMiddleware, signToken, type AuthenticatedRequest } from './auth.js';
import { userRepository } from './repository.js';
import { commerceRepository } from './commerce-repository.js';
import { commerceErrorHandler, commerceRouter } from './commerce-routes.js';
import { corsMiddleware } from './cors.js';
import { evalTokenSchema, loginSchema, profilePatchSchema, signupSchema } from './validation.js';
import type { Profile, UserRepository } from './types.js';
import { UnknownAllergenError, normalizeAllergens } from './allergens.js';

export type AppOptions = { repository?: UserRepository; jwtSecret?: string; commerceRepository?: Parameters<typeof commerceRouter>[0]; corsOrigins?: string };

function publicUser(user: { id: string; email: string; profile: Profile }) {
  return { id: user.id, email: user.email, ...user.profile, allergens: normalizeAllergens(user.profile.allergens) };
}

function parseBody<T>(schema: { parse(input: unknown): T }, body: unknown): T {
  return schema.parse(body);
}

export function createApp(options: AppOptions = {}) {
  const repository = options.repository ?? userRepository;
  const commerce = options.commerceRepository ?? commerceRepository;
  const jwtSecret = options.jwtSecret ?? process.env.JWT_SECRET;
  if (!jwtSecret || jwtSecret.length < 16) throw new Error('JWT_SECRET must be at least 16 characters');

  const app = express();
  app.use(corsMiddleware(options.corsOrigins));
  app.use(express.json({ limit: '32kb' }));

  app.get('/', (_req, res) => {
    res.json({ name: 'Twiggy Genie API', status: 'ok' });
  });

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  app.post('/api/auth/signup', async (req: Request, res: Response, next) => {
    try {
      const input = parseBody(signupSchema, req.body);
      if (await repository.findByEmail(input.email)) {
        res.status(409).json({ error: 'Email is already registered' });
        return;
      }
      const passwordHash = await bcrypt.hash(input.password, 12);
      const { email, password: _password, ...profile } = input;
      const location = DEFAULT_LOCATIONS[input.city];
      if (!location) {
        res.status(422).json({ error: 'Unsupported city', supportedCities: Object.keys(DEFAULT_LOCATIONS) });
        return;
      }
      const user = await repository.createUser({ email, passwordHash, profile: { ...profile, ...location } });
      res.status(201).json({ token: signToken(user.id, jwtSecret), user: publicUser(user) });
    } catch (error) { next(error); }
  });

  app.post('/api/auth/login', async (req: Request, res: Response, next) => {
    try {
      const input = parseBody(loginSchema, req.body);
      const user = await repository.findByEmail(input.email);
      if (!user || !(await bcrypt.compare(input.password, user.passwordHash))) {
        res.status(401).json({ error: 'Invalid email or password' });
        return;
      }
      res.json({ token: signToken(user.id, jwtSecret), user: publicUser(user) });
    } catch (error) { next(error); }
  });

  const requireAuth = authMiddleware(jwtSecret, repository);
  app.get('/api/profile', requireAuth, async (req: AuthenticatedRequest, res: Response, next) => {
    try {
      const user = await repository.findById(req.userId!);
      if (!user) { res.status(404).json({ error: 'User not found' }); return; }
      res.json({ user: publicUser(user) });
    } catch (error) { next(error); }
  });

  app.patch('/api/profile', requireAuth, async (req: AuthenticatedRequest, res: Response, next) => {
    try {
      const patch = parseBody(profilePatchSchema, req.body);
      const location = patch.city ? DEFAULT_LOCATIONS[patch.city] : undefined;
      if (patch.city && !location) {
        res.status(422).json({ error: 'Unsupported city', supportedCities: Object.keys(DEFAULT_LOCATIONS) });
        return;
      }
      const user = await repository.updateProfile(req.userId!, { ...patch, ...(location && patch.lat === undefined && patch.lng === undefined ? location : {}) });
      if (!user) { res.status(404).json({ error: 'User not found' }); return; }
      res.json({ user: publicUser(user) });
    } catch (error) { next(error); }
  });

  app.post('/api/eval/token', async (req: Request, res: Response, next) => {
    try {
      const input = parseBody(evalTokenSchema, req.body);
      const location = DEFAULT_LOCATIONS[input.city];
      if (!location) {
        res.status(422).json({ error: 'Unsupported city', supportedCities: Object.keys(DEFAULT_LOCATIONS) });
        return;
      }
      const email = `eval-${crypto.randomUUID()}@twiggy-genie.local`;
      const passwordHash = await bcrypt.hash(crypto.randomBytes(32).toString('hex'), 12);
      const user = await repository.createUser({
        email,
        passwordHash,
        profile: { ...input, address: `${input.city} delivery address`, ...location },
      });
      res.status(201).json({ token: signToken(user.id, jwtSecret) });
    } catch (error) { next(error); }
  });

  app.use('/api', commerceRouter(commerce, repository, jwtSecret));
  app.use(commerceErrorHandler);

  app.use((error: unknown, _req: Request, res: Response, _next: unknown) => {
    if (error instanceof ZodError) {
      res.status(400).json({ error: 'Invalid input', details: error.issues.map(({ path, message }) => ({ path, message })) });
      return;
    }
    if (error instanceof UnknownAllergenError) {
      res.status(422).json({ error: error.message });
      return;
    }
    if (error instanceof SyntaxError) {
      res.status(400).json({ error: 'Malformed JSON' });
      return;
    }
    if (error instanceof Error && error.message.includes('unique')) {
      res.status(409).json({ error: 'Email is already registered' });
      return;
    }
    console.error('Unhandled API error:', error instanceof Error ? error.message : 'unknown error');
    res.status(500).json({ error: 'Internal server error' });
  });

  return app;
}

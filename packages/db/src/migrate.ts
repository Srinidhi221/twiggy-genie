import path from 'node:path';
import { config } from 'dotenv';
import { migrate } from 'drizzle-orm/neon-http/migrator';
import { db } from './db.js';

config({ path: path.resolve(process.cwd(), '../../.env') });

await migrate(db, { migrationsFolder: './drizzle' });
console.log('Database migration complete.');

import { db, eq, users } from '@twiggy-genie/db';
import type { Profile, ProfilePatch, UserRecord, UserRepository } from './types.js';
import { normalizeAllergens } from './allergens.js';

function toUser(row: typeof users.$inferSelect): UserRecord {
  return {
    id: row.id,
    email: row.email,
    passwordHash: row.passwordHash,
    profile: {
      address: row.address,
      lat: row.lat,
      lng: row.lng,
      city: row.city,
      diet: row.diet,
      allergens: normalizeAllergens(row.allergens),
      budget: row.budget,
    },
  };
}

export const userRepository: UserRepository = {
  async createUser(input) {
    const [row] = await db.insert(users).values({
      email: input.email,
      passwordHash: input.passwordHash,
      ...input.profile,
      allergens: normalizeAllergens(input.profile.allergens),
    }).returning();
    return toUser(row);
  },

  async findByEmail(email) {
    const [row] = await db.select().from(users).where(eq(users.email, email)).limit(1);
    return row ? toUser(row) : null;
  },

  async findById(id) {
    const [row] = await db.select().from(users).where(eq(users.id, id)).limit(1);
    return row ? toUser(row) : null;
  },

  async updateProfile(id, patch: ProfilePatch) {
    const [row] = await db.update(users).set({ ...patch, ...(patch.allergens ? { allergens: normalizeAllergens(patch.allergens) } : {}), updatedAt: new Date() }).where(eq(users.id, id)).returning();
    return row ? toUser(row) : null;
  },
};

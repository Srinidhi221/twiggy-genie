import type { db } from '@twiggy-genie/db';

export const DIETS = ['veg', 'jain', 'eggetarian', 'nonveg'] as const;
export type Diet = (typeof DIETS)[number];

export type Profile = {
  address: string;
  lat: number;
  lng: number;
  city: string;
  diet: Diet;
  allergens: string[];
  budget: number;
};

export type UserRecord = {
  id: string;
  email: string;
  passwordHash: string;
  profile: Profile;
};

export type ProfilePatch = Partial<Profile>;

export type UserRepository = {
  createUser(input: { email: string; passwordHash: string; profile: Profile }): Promise<UserRecord>;
  findByEmail(email: string): Promise<UserRecord | null>;
  findById(id: string): Promise<UserRecord | null>;
  updateProfile(id: string, patch: ProfilePatch): Promise<UserRecord | null>;
};

export type Database = typeof db;

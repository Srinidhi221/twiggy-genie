import { z } from 'zod';
import { DIETS } from './types.js';
import { UnknownAllergenError, normalizeAllergens } from './allergens.js';

const city = z.string().trim().min(2).max(100);
const allergens = z.array(z.string().trim().min(1).max(50)).max(30).superRefine((values, ctx) => {
  values.forEach((value, index) => {
    try { normalizeAllergens([value]); } catch (error) {
      if (error instanceof UnknownAllergenError) ctx.addIssue({ code: z.ZodIssueCode.custom, path: [index], message: error.message });
    }
  });
}).transform((values) => normalizeAllergens(values));
const profileFields = {
  address: z.string().trim().min(3).max(500),
  lat: z.number().finite().min(-90).max(90),
  lng: z.number().finite().min(-180).max(180),
  city,
  diet: z.enum(DIETS),
  allergens,
  budget: z.number().int().positive().max(1_000_000),
};

export const signupSchema = z.object({
  email: z.string().trim().email().max(320).transform((value) => value.toLowerCase()),
  password: z.string().min(8).max(200),
  ...profileFields,
}).strict();

export const loginSchema = z.object({
  email: z.string().trim().email().max(320).transform((value) => value.toLowerCase()),
  password: z.string().min(1).max(200),
}).strict();

export const profilePatchSchema = z.object(profileFields).partial().strict().refine(
  (value) => Object.keys(value).length > 0,
  'At least one profile field is required',
);

export const evalTokenSchema = z.object({
  diet: z.enum(DIETS),
  allergens,
  city,
  budget: z.number().int().positive().max(1_000_000),
}).strict();

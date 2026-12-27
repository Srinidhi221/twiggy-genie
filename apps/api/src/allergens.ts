export const ALLERGENS = ['dairy', 'egg', 'gluten', 'peanut', 'shellfish', 'soy', 'tree_nut'] as const;
export type Allergen = (typeof ALLERGENS)[number];

const aliases: Record<string, Allergen> = {
  dairy: 'dairy', milk: 'dairy', 'milk products': 'dairy', lactose: 'dairy',
  egg: 'egg', eggs: 'egg',
  gluten: 'gluten', wheat: 'gluten', barley: 'gluten', rye: 'gluten',
  peanut: 'peanut', peanuts: 'peanut', groundnut: 'peanut', groundnuts: 'peanut', arachis: 'peanut',
  shellfish: 'shellfish', shellfishes: 'shellfish', crustacean: 'shellfish', crustaceans: 'shellfish',
  soy: 'soy', soya: 'soy', soybean: 'soy', soybeans: 'soy',
  tree_nut: 'tree_nut', 'tree nut': 'tree_nut', 'tree nuts': 'tree_nut', 'tree-nut': 'tree_nut', 'tree-nuts': 'tree_nut',
  almond: 'tree_nut', almonds: 'tree_nut', cashew: 'tree_nut', cashews: 'tree_nut',
  walnut: 'tree_nut', walnuts: 'tree_nut', pistachio: 'tree_nut', pistachios: 'tree_nut',
  pecan: 'tree_nut', pecans: 'tree_nut', hazelnut: 'tree_nut', hazelnuts: 'tree_nut',
  macadamia: 'tree_nut', macadamias: 'tree_nut',
};

export class UnknownAllergenError extends Error {
  constructor(public readonly value: string) {
    super(`Unknown allergen "${value}". Supported allergens: ${ALLERGENS.join(', ')}`);
  }
}

export function normalizeAllergen(value: string): Allergen {
  const key = value.trim().toLowerCase().replace(/\s+/g, ' ');
  const normalized = aliases[key] ?? aliases[key.replace(/s$/, '')];
  if (!normalized) throw new UnknownAllergenError(value);
  return normalized;
}

export function normalizeAllergens(values: readonly string[]): Allergen[] {
  return [...new Set(values.filter((value) => {
    const key = value.trim().toLowerCase().replace(/\s+/g, ' ');
    return key !== 'none' && key !== 'no allergy' && key !== 'no allergies' && key !== 'no known allergies';
  }).map(normalizeAllergen))];
}

export const CITY_COORDINATES: Record<string, { lat: number; lng: number }> = {
  Bengaluru: { lat: 12.9716, lng: 77.5946 }, Mumbai: { lat: 19.076, lng: 72.8777 }, Delhi: { lat: 28.6139, lng: 77.209 },
  Hyderabad: { lat: 17.385, lng: 78.4867 }, Chennai: { lat: 13.0827, lng: 80.2707 }, Pune: { lat: 18.5204, lng: 73.8567 },
};

export function buildProfilePatch(draft: { id?: string; email?: string; address?: string; city?: string; lat?: number; lng?: number; diet?: string; allergens?: string | string[]; budget?: number }) {
  const location = CITY_COORDINATES[draft.city ?? ''];
  return {
    address: draft.address,
    city: draft.city,
    lat: location?.lat ?? Number(draft.lat),
    lng: location?.lng ?? Number(draft.lng),
    diet: draft.diet,
    allergens: typeof draft.allergens === 'string' ? draft.allergens.split(',').map((item) => item.trim()).filter(Boolean) : draft.allergens,
    budget: Number(draft.budget),
  };
}

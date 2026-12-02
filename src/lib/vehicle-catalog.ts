import { z } from 'zod';
import { canonicalVehicleMake, localVehicleMakes, localVehicleModels, mergeVehicleNames } from './vehicle-catalog-local';

const label = z.string().trim().min(1).max(75).regex(/^[\p{L}\p{N} .,+&'()/_-]+$/u);
const requestSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('makes') }),
  z.object({ type: z.literal('models'), make: label, year: z.coerce.number().int().min(1995).max(new Date().getFullYear() + 1).optional() }),
  z.object({ type: z.literal('engines'), make: label, model: label, year: z.coerce.number().int().min(1984).max(new Date().getFullYear() + 1) }),
]);
function combine(values: unknown[]) {
  return mergeVehicleNames(values.filter((value): value is string => typeof value === 'string')).sort((a, b) => a.localeCompare(b));
}
async function provider(url: URL) {
  const response = await fetch(url, { headers: { Accept: 'application/json' }, next: { revalidate: 86400 }, signal: AbortSignal.timeout(9000) });
  if (!response.ok) throw new Error('Vehicle catalogue unavailable');
  return response.json();
}
export async function vehicleCatalog(params: URLSearchParams) {
  const input = requestSchema.parse(Object.fromEntries(params));
  if (input.type === 'engines') {
    const url = new URL('https://www.fueleconomy.gov/ws/rest/vehicle/menu/options');
    url.search = new URLSearchParams({ year: String(input.year), make: canonicalVehicleMake(input.make), model: input.model }).toString();
    try {
      const result = await provider(url);
      const items = result?.menuItem;
      return { items: combine((Array.isArray(items) ? items : items ? [items] : []).map(item => item.text)).slice(0, 100), degraded: false };
    } catch { return { items: [], degraded: true }; }
  }
  const url = new URL(input.type === 'makes' ? 'https://vpic.nhtsa.dot.gov/api/vehicles/GetMakesForVehicleType/car'
    : input.year
      ? 'https://vpic.nhtsa.dot.gov/api/vehicles/GetModelsForMakeYear/make/' + encodeURIComponent(canonicalVehicleMake(input.make)) + '/modelyear/' + input.year
      : 'https://vpic.nhtsa.dot.gov/api/vehicles/GetModelsForMake/' + encodeURIComponent(canonicalVehicleMake(input.make)));
  url.searchParams.set('format','json');
  const fallback = input.type === 'makes' ? localVehicleMakes : localVehicleModels(input.make);
  try {
    const result = await provider(url);
    const entries = Array.isArray(result.Results) ? result.Results as { MakeName?: string; Model_Name?: string }[] : [];
    const names = entries.map(entry => input.type === 'makes' ? entry.MakeName : entry.Model_Name);
    const filteredByYear = input.type === 'models' && Boolean(input.year) && names.length > 0;
    return { items: combine(filteredByYear ? names : [...fallback, ...names]).slice(0, 3500), degraded: names.length === 0, filteredByYear };
  } catch { return { items: combine(fallback), degraded: true, filteredByYear: false }; }
}

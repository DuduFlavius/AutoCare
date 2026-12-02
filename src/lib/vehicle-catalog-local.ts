import { normalizeSearch } from './relevant-search';

export const regionalModels: Record<string, string[]> = {
  Dacia: ['Bigster', 'Dokker', 'Duster', 'Jogger', 'Lodgy', 'Logan', 'Logan MCV', 'Sandero', 'Sandero Stepway', 'Spring'],
  'Škoda': ['Citigo', 'Enyaq', 'Fabia', 'Kamiq', 'Karoq', 'Kodiaq', 'Octavia', 'Rapid', 'Roomster', 'Scala', 'Superb', 'Yeti'],
  Renault: ['Austral', 'Captur', 'Clio', 'Espace', 'Kangoo', 'Kadjar', 'Laguna', 'Megane', 'Modus', 'Scenic', 'Talisman', 'Twingo', 'Zoe'],
  Volkswagen: ['Arteon', 'Caddy', 'Golf', 'ID.3', 'ID.4', 'Jetta', 'Passat', 'Polo', 'T-Cross', 'T-Roc', 'Tiguan', 'Touran', 'Transporter'],
  SEAT: ['Alhambra', 'Arona', 'Ateca', 'Ibiza', 'Leon', 'Tarraco', 'Toledo'],
  Peugeot: ['108', '208', '2008', '308', '3008', '408', '508', '5008', 'Partner', 'Rifter'],
  Citroën: ['C1', 'C3', 'C3 Aircross', 'C4', 'C4 Cactus', 'C5', 'C5 Aircross', 'Berlingo', 'DS3', 'DS4', 'DS5'],
  Opel: ['Astra', 'Combo', 'Corsa', 'Crossland', 'Grandland', 'Insignia', 'Meriva', 'Mokka', 'Vectra', 'Zafira'],
  Fiat: ['500', '500X', 'Doblo', 'Grande Panda', 'Panda', 'Punto', 'Tipo'],
  Audi: ['A1', 'A3', 'A4', 'A5', 'A6', 'A7', 'A8', 'Q2', 'Q3', 'Q5', 'Q7', 'Q8', 'TT'],
  BMW: ['Seria 1', 'Seria 2', 'Seria 3', 'Seria 4', 'Seria 5', 'Seria 6', 'Seria 7', 'X1', 'X2', 'X3', 'X4', 'X5', 'X6', 'X7', 'Z4'],
  'Mercedes-Benz': ['Clasa A', 'Clasa B', 'Clasa C', 'Clasa E', 'Clasa S', 'CLA', 'CLS', 'EQE', 'EQS', 'GLA', 'GLB', 'GLC', 'GLE', 'GLS', 'Vito', 'Sprinter'],
  'Alfa Romeo': ['Giulia', 'Giulietta', 'Junior', 'MiTo', 'Stelvio', 'Tonale', '147', '156', '159'],
  Ford: ['EcoSport', 'Fiesta', 'Focus', 'Galaxy', 'Kuga', 'Mondeo', 'Puma', 'Ranger', 'S-Max', 'Transit'],
};
const commonMakes = ['Alfa Romeo','Audi','BMW','Cupra','Honda','Hyundai','Jaguar','Jeep','Kia','Land Rover','Lexus','Mazda','Mercedes-Benz','Mitsubishi','Nissan','Porsche','Subaru','Suzuki','Tesla','Toyota','Volvo'];


export const localVehicleMakes = [...new Set([...Object.keys(regionalModels), ...commonMakes])];
const makeAliases: Record<string, string[]> = {
  'Mercedes-Benz': ['Mercedes', 'Benz'],
  Volkswagen: ['VW', 'Volk Wagen'],
  'Škoda': ['Skoda Auto'],
  'Alfa Romeo': ['Alfa'],
  Citroën: ['Automobiles Citroën'],
};
export function vehicleMakeAliases(make: string) { return makeAliases[make] ?? []; }
export function canonicalVehicleMake(make: string) {
  const key = normalizeSearch(make);
  return localVehicleMakes.find(name => [name, ...vehicleMakeAliases(name)].some(value => normalizeSearch(value) === key)) ?? make.trim();
}
export function localVehicleModels(make: string) {
  return regionalModels[canonicalVehicleMake(make)] ?? [];
}
export function mergeVehicleNames(...groups: (readonly string[])[]) {
  const entries = new Map<string, string>();
  for (const group of groups) for (const name of group) {
    if (typeof name !== 'string') continue;
    const key = normalizeSearch(name);
    if (key && !entries.has(key)) entries.set(key, name.trim());
  }
  return [...entries.values()];
}

export const autoPointCategories = {
  service: {
    tag: 'shop',
    value: 'car_repair',
    label: 'Service',
    english: 'Repair shop',
    color: '#b8c4d2',
  },
  tyres: { tag: 'shop', value: 'tyres', label: 'Vulcanizare', english: 'Tyre shop', color: '#a4bbd4' },
  wash: { tag: 'amenity', value: 'car_wash', label: 'Spălătorie', english: 'Car wash', color: '#56d6e8' },
  parts: { tag: 'shop', value: 'car_parts', label: 'Piese auto', english: 'Car parts', color: '#b8c4d2' },
  fuel: {
    tag: 'amenity',
    value: 'fuel',
    label: 'Benzinărie',
    english: 'Fuel station',
    color: '#b1aaff',
  },
  parking: {
    tag: 'amenity',
    value: 'parking',
    label: 'Parcare',
    english: 'Parking',
    color: '#9fb9ff',
  },
  charging: {
    tag: 'amenity',
    value: 'charging_station',
    label: 'Încărcare electrică',
    english: 'EV charging',
    color: '#79dbc1',
  },
} as const;

export const finderRadii = [5, 10, 25, 50, 100] as const;
export type FinderRadius = typeof finderRadii[number];
export const finderServices = {
  general: null,
  mechanic: 'mechanics',
  electrical: 'electrical',
  diagnostics: 'diagnostics',
  inspection: 'inspection',
  body: 'body_repair',
  climate: 'air_conditioning',
} as const;
export type FinderService = keyof typeof finderServices;
export type ConfirmedService = Exclude<FinderService,'general'>;

export type AutoPointCategory = keyof typeof autoPointCategories;
export type MapArea = { latitude: number; longitude: number; zoom: number };
export type MapCameraTarget = MapArea | { bounds: [[number, number], [number, number]]; maxZoom: number };
export type AutoPoint = {
  id: string;
  latitude: number;
  longitude: number;
  category: AutoPointCategory;
  name: string | null;
  address?: string;
  hours?: string;
  phone?: string;
  fuels?: string[];
  website?: string;
  services?: ConfirmedService[];
  finderFeatures?: FinderPlaceFeature[];
  mapVehicle?: boolean;
  mapLabel?: string;
  mapSelected?: boolean;
  mapOrigin?: boolean;
  mapUser?: boolean;
  mapAccuracyPixels?:number;
  mapCount?: number;
};

export const defaultAutoPointsArea: MapArea = { latitude: 45.75, longitude: 21.23, zoom: 13 };

export function autoPointQuery(latitude: number, longitude: number, category: AutoPointCategory, radius?: FinderRadius, speciality: FinderService = 'general') {
  const { tag, value } = autoPointCategories[category];
  const serviceTag = finderServices[speciality];
  const serviceFilter = category==='service' && serviceTag ? '["service:vehicle:'+serviceTag+'"="yes"]' : '';
  return `[out:json][timeout:8];nwr(around:${radius ? radius*1000 : 4000},${latitude.toFixed(radius ? 3 : 2)},${longitude.toFixed(radius ? 3 : 2)})["${tag}"="${value}"]${serviceFilter};out center 120;`;
}

const positiveSocket = (value: unknown) =>
  value === 'yes' || (typeof value === 'string' && /^[1-9]\d*$/.test(value));

export function parseAutoPoints(data: unknown, category: AutoPointCategory, publicParkingOnly = false): AutoPoint[] {
  if (!data || typeof data !== 'object' || !('elements' in data) || !Array.isArray(data.elements))
    throw new Error('Invalid OpenStreetMap response');
  if ('remark' in data && typeof data.remark === 'string' && data.remark.trim()) {
    throw new Error('OpenStreetMap returned partial results');
  }
  return data.elements.slice(0, 120).flatMap((row) => {
    const latitude = row?.lat ?? row?.center?.lat;
    const longitude = row?.lon ?? row?.center?.lon;
    if (
      !Number.isFinite(latitude) ||
      Math.abs(latitude) > 90 ||
      !Number.isFinite(longitude) ||
      Math.abs(longitude) > 180 ||
      !Number.isSafeInteger(row?.id) ||
      !['node', 'way', 'relation'].includes(row.type)
    )
      return [];
    const tags = row.tags;
    if (publicParkingOnly && category === 'parking' &&
      (['private','no','customers','permit','residents','staff'].includes(tags?.access) ||
        ['private','no','customers','permit','residents','staff'].includes(tags?.motorcar))) return [];
    const clean = (value: unknown) => typeof value === 'string' ? value.trim().slice(0, 240) || undefined : undefined;
    const name = tags?.name ?? tags?.brand ?? tags?.operator;
    const street = [clean(tags?.['addr:street']), clean(tags?.['addr:housenumber'])].filter(Boolean).join(' ');
    const phone = clean(tags?.['contact:phone'] ?? tags?.phone);
    const fuels = ['diesel','lpg','cng','octane_95','octane_98','e10','e5'].filter(fuel => tags?.['fuel:' + fuel] === 'yes');
    const services = (Object.keys(finderServices) as FinderService[]).filter((key): key is ConfirmedService =>
      key!=='general' && tags?.['service:vehicle:'+finderServices[key]] === 'yes');
    const webpage = clean(tags?.['contact:website'] ?? tags?.website);
    const website = webpage && URL.canParse(webpage) && new URL(webpage).protocol === 'https:' ? webpage : undefined;
    const finderFeatures: FinderPlaceFeature[] = [];
    if (category === 'parking') {
      if (tags?.fee === 'no') finderFeatures.push('free');
      if (tags?.fee === 'yes') finderFeatures.push('paid');
      if (tags?.covered === 'yes' || ['multi-storey','underground'].includes(tags?.parking)) finderFeatures.push('covered');
    }
    if (category === 'wash' && tags?.self_service === 'yes') finderFeatures.push('selfService');
    if (category === 'charging') {
      if (positiveSocket(tags?.['socket:type2'])) finderFeatures.push('type2');
      if (positiveSocket(tags?.['socket:type2_combo'])) finderFeatures.push('ccs');
    }
    if (category === 'parts' && ['yes','only'].includes(tags?.second_hand)) finderFeatures.push('secondHand');
    return [
      {
        id: row.type + '/' + row.id,
        latitude,
        longitude,
        category,
        ...(finderFeatures.length > 0 && {finderFeatures}),
        address: clean(tags?.['addr:full']) ?? ([street, clean(tags?.['addr:city'])].filter(Boolean).join(', ') || undefined),
        hours: clean(tags?.opening_hours),
        ...(fuels.length && {fuels}),
        ...(services.length && {services}),
        ...(website && {website}),
        phone: phone && /^\+?[\d ().-]{5,25}$/.test(phone) ? phone : undefined,
        name: typeof name === 'string' ? name.trim().slice(0, 160) || null : null,
      },
    ];
  });
}

export const finderPlaceFeatures = {
  free: ['Fără taxă', 'No fee'], paid: ['Cu taxă', 'Paid'],
  covered: ['Acoperită', 'Covered'], selfService: ['Autoservire', 'Self-service'],
  type2: ['Mufă Type 2', 'Type 2 socket'], ccs: ['Mufă CCS', 'CCS socket'],
  secondHand: ['Piese second-hand', 'Used parts'],
} as const;
export type FinderPlaceFeature = keyof typeof finderPlaceFeatures;

import {normalizeSearch} from './relevant-search';
import {canonicalVehicleMake, localVehicleModels} from './vehicle-catalog-local';

export function formatVehicleName(brand: string, model: string) {
  const make = canonicalVehicleMake(brand);
  const enteredModel = model.trim();
  const catalogModel = localVehicleModels(make).find(item => normalizeSearch(item) === normalizeSearch(enteredModel));
  const formattedModel = catalogModel ?? (/^[a-z]{1,3}\d{1,3}$/i.test(enteredModel) ? enteredModel.toUpperCase() : enteredModel);
  return [make, formattedModel].filter(Boolean).join(' ');
}

/** The stored displacement field is declared in cm³. Do not infer values from a model name. */
export function formatRecordedDisplacement(capacity: number | null | undefined, locale: string) {
  return typeof capacity==='number' && Number.isInteger(capacity) && capacity>0
    ? capacity.toLocaleString(locale)+' cm³' : null;
}

import { z } from 'zod';
const bani = z.number().int().min(0).max(100_000_000);
const bucket = z.object({savedBani:bani,targetBani:bani}).strict();
export const savingsSchema = z.object({
  repair:bucket,
  goal:bucket.extend({title:z.string().trim().max(80)}),
}).strict();
const patchBucket = bucket.partial().refine(value=>Object.keys(value).length>0);
const goalPatch = bucket.extend({title:z.string().trim().max(80)}).partial().refine(value=>Object.keys(value).length>0);
export const savingsPatchSchema = z.union([z.object({repair:patchBucket}).strict(), z.object({goal:goalPatch}).strict()]);
export type VehicleSavings = z.infer<typeof savingsSchema>;
export const emptySavings:VehicleSavings = {
  repair:{savedBani:0,targetBani:0},
  goal:{title:'',savedBani:0,targetBani:0},
};
export const savingsKey = (uid:string,vehicleId:string)=>'finance-savings:'+uid+':'+vehicleId;
export function savingsProgress(bucket:VehicleSavings['repair']) {
  return {
    remaining:Math.max(0,bucket.targetBani-bucket.savedBani),
    ratio:bucket.targetBani > 0 ? Math.min(1,bucket.savedBani/bucket.targetBani) : null,
  };
}

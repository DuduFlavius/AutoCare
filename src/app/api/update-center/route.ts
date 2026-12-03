import { desc, isNotNull } from 'drizzle-orm';
import { db } from '@/lib/db';
import { appReleases } from '@/lib/schema';

export const dynamic = 'force-dynamic';
export async function GET() {
  let releases: {id:string; details:typeof appReleases.$inferSelect.details; approvedAt:Date|null}[] = [];
  if (process.env.VERCEL_ENV === 'production' || process.env.NODE_ENV !== 'production') {
    try {
      releases = await db().select({id:appReleases.id,details:appReleases.details,approvedAt:appReleases.approvedAt})
        .from(appReleases).where(isNotNull(appReleases.approvedAt)).orderBy(desc(appReleases.approvedAt)).limit(40);
    } catch { /* The signed manifest and version API remain available independently. */ }
  }
  return Response.json(releases,{headers:{'Cache-Control':'no-store'}});
}

const projectAliases = new Set(['project-z0iz5.vercel.app', 'autocare-garaj-roomlyy.vercel.app', 'project-sxage.vercel.app', 'autocarevercel-roomlyy.vercel.app']);
const projectDeployment = /^(?:autocare-garaj-[a-z0-9]+|autocarevercel-(?:git-[a-z0-9-]+|[a-z0-9]+))-roomlyy\.vercel\.app$/;
/** Normalize document navigation only. Never widen authentication/CSRF trust. */
export function canonicalDocumentURL(
  requestURL: string,
  method: string,
  appURL: string,
  environment?: string,
): URL | null {
  if (environment !== 'production' || !['GET', 'HEAD'].includes(method)) return null;
  const source = new URL(requestURL);
  const target = new URL(appURL);
  if (source.origin === target.origin || target.protocol !== 'https:') return null;
  if (source.pathname.startsWith('/api/') || source.pathname.startsWith('/_next/')) return null;
  if (!projectAliases.has(source.hostname) && !projectDeployment.test(source.hostname)) return null;
  target.pathname = source.pathname;
  target.search = source.search;
  target.hash = '';
  return target;
}

const accountDocument = /^\/(?:cont|autentificare|inregistrare|recuperare-parola|resetare-parola|en\/(?:sign-in|sign-up|forgot-password|reset-password))(?:\/|$)/;
const previewHostname = /^[a-z0-9][a-z0-9-]*\.vercel\.app$/;

export function canonicalPreviewAccountURL(
  requestURL: string,
  method: string,
  appURL: string,
  environment?: string,
  deploymentHost?: string,
  branchHost?: string,
): URL | null {
  if (environment !== 'preview' || !['GET', 'HEAD'].includes(method) ||
      !deploymentHost || !branchHost || !previewHostname.test(deploymentHost) ||
      !previewHostname.test(branchHost) || deploymentHost === branchHost) return null;
  const source = new URL(requestURL);
  const target = new URL(appURL);
  if (source.origin !== 'https://' + deploymentHost || target.origin !== 'https://' + branchHost ||
      !accountDocument.test(source.pathname)) return null;

  // Preserve the configured authentication origin without trusting another host for session writes.
  target.pathname = source.pathname;
  target.search = source.search;
  target.hash = '';
  return target;
}

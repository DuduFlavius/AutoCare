export async function signatureRequest<T>(accountId: string, path: string, {method = 'GET', body, signal}: {
  method?: string; body?: unknown; signal?: AbortSignal;
} = {}): Promise<T> {
  const response = await fetch('/api/v1/' + path, {
    method, signal, cache: 'no-store',
    headers: {'x-autocare-account': accountId, ...(body ? {'Content-Type': 'application/json'} : {})},
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!response.ok) throw new Error(String(response.status));
  return response.json();
}

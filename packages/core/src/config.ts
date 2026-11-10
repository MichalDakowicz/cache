export interface ServerConfig {
  apiUrl: string;
  anonKey: string;
}

export async function fetchServerConfig(
  server: string,
  fetchImpl: typeof fetch = fetch,
): Promise<ServerConfig> {
  const res = await fetchImpl(`${server}/config.json`, { cache: 'no-store' });
  if (!res.ok) throw new Error('config unavailable');
  const body: unknown = await res.json();
  if (typeof body !== 'object' || body === null) throw new Error('config invalid');
  const { apiUrl, anonKey } = body as Record<string, unknown>;
  if (typeof apiUrl !== 'string' || typeof anonKey !== 'string' || !apiUrl || !anonKey) {
    throw new Error('config invalid');
  }
  return { apiUrl: apiUrl.replace(/\/+$/, ''), anonKey };
}

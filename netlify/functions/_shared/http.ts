export function json(data: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
      ...headers,
    },
  });
}

export function textResponse(
  body: string,
  status: number,
  contentType: string,
  headers: Record<string, string> = {},
): Response {
  return new Response(body, {
    status,
    headers: {
      'content-type': contentType,
      'cache-control': status === 200 ? 'public, max-age=60' : 'no-store',
      'x-content-type-options': 'nosniff',
      ...headers,
    },
  });
}

export function demo(extra: Record<string, unknown> = {}): Response {
  return json(
    {
      ok: false,
      demo: true,
      error: 'Referral programme is not connected yet.',
      ...extra,
    },
    503,
  );
}

export function upstream(): Response {
  return json({ ok: false, error: 'The referral programme is busy. Please try again in a minute.' }, 502);
}

export function redirect(location: string): Response {
  return new Response(null, {
    status: 303,
    headers: { location, 'cache-control': 'no-store' },
  });
}

export function readEnv(name: string): string {
  const runtime = globalThis as {
    Netlify?: { env?: { get?: (key: string) => string | undefined } };
  };
  const fromNetlify = runtime.Netlify?.env?.get?.(name);
  const value = typeof fromNetlify === 'string' && fromNetlify.trim() ? fromNetlify : process.env[name];
  return typeof value === 'string' ? value.trim() : '';
}

export function hasApiKey(): boolean {
  return readEnv('BREVO_API_KEY').length > 0;
}

const buckets = new Map<string, number[]>();

export function rateLimited(key: string, limit: number, windowMs: number, now = Date.now()): boolean {
  const recent = (buckets.get(key) ?? []).filter((stamp) => now - stamp < windowMs);
  recent.push(now);
  buckets.set(key, recent);
  return recent.length > limit;
}

export function resetRates(): void {
  buckets.clear();
}

export function clientIp(req: Request, context?: { ip?: string }): string {
  const fromContext = context?.ip?.trim();
  if (fromContext) return fromContext;
  const header = req.headers.get('x-nf-client-connection-ip') ?? '';
  return header.split(',')[0]?.trim() || 'unknown';
}

export function secretsMatch(expected: string, provided: string): boolean {
  const length = Math.max(expected.length, provided.length);
  let mismatch = expected.length === provided.length ? 0 : 1;
  for (let i = 0; i < length; i++) {
    const left = expected.charCodeAt(i) || 0;
    const right = provided.charCodeAt(i) || 0;
    mismatch |= left ^ right;
  }
  return mismatch === 0;
}

export function providedSecret(req: Request): string {
  const url = new URL(req.url);
  const query = url.searchParams.get('secret') ?? url.searchParams.get('token') ?? '';
  if (query.trim()) return query.trim();
  const header = req.headers.get('x-brevo-webhook-secret') ?? req.headers.get('x-webhook-secret') ?? '';
  if (header.trim()) return header.trim();
  const auth = req.headers.get('authorization') ?? '';
  const match = /^Bearer\s+(.+)$/i.exec(auth);
  return match?.[1]?.trim() ?? '';
}

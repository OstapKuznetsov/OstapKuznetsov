const enc = new TextEncoder();

export function isAuthorized(request: Request, password: string): boolean {
  if (!password) return false;
  const header = request.headers.get("Authorization");
  if (!header) return false;
  const a = enc.encode(header);
  const b = enc.encode(`Bearer ${password}`);
  // Constant-time compare: always iterate over the longer length.
  let diff = a.length ^ b.length;
  const n = Math.max(a.length, b.length);
  for (let i = 0; i < n; i++) {
    diff |= (a[i] ?? 0) ^ (b[i] ?? 0);
  }
  return diff === 0;
}

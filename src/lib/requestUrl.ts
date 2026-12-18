export function getRequestBaseUrl(req: Request): string {
  const proto = req.headers.get('x-forwarded-proto');
  const host = req.headers.get('x-forwarded-host') || req.headers.get('host');
  if (host) {
    return `${proto || 'https'}://${host}`;
  }
  try {
    return new URL(req.url).origin;
  } catch {
    return '';
  }
}

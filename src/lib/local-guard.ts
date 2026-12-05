// Local-only guard for /api routes. The dev server binds to 127.0.0.1, this is a second lock.
const PORT = "(?::(?:6553[0-5]|655[0-2]\\d|65[0-4]\\d{2}|6[0-4]\\d{3}|[1-5]\\d{4}|[1-9]\\d{0,3}))?";
const OCTET = "(?:25[0-5]|2[0-4]\\d|1\\d{2}|[1-9]?\\d)";
const LOCAL_HOST = new RegExp(`^(?:127\\.0\\.0\\.1|localhost)${PORT}$`, "i");
// Next.js sets x-forwarded-for to the socket address on every request, so the header
// is allowed only when it holds a loopback address. A remote caller would show a LAN or internet address.
const LOOPBACK_V4 = `127\\.${OCTET}\\.${OCTET}\\.${OCTET}`;
const LOOPBACK_ADDR = new RegExp(`^(?:${LOOPBACK_V4}|::1|::ffff:${LOOPBACK_V4})$`, "i");

function fromLoopbackOnly(value: string | null): boolean {
  if (value === null) return true;
  const v = value.trim();
  return LOOPBACK_ADDR.test(v);
}

export function isLocalRequest(headers: Headers): boolean {
  if (!fromLoopbackOnly(headers.get("x-forwarded-for"))) return false;
  if (!fromLoopbackOnly(headers.get("x-real-ip"))) return false;
  const host = headers.get("host");
  return host !== null && LOCAL_HOST.test(host.trim());
}

/** Returns a 403 response when the request is not local, otherwise null. */
export function rejectIfNotLocal(request: Request): Response | null {
  if (isLocalRequest(request.headers)) return null;
  return Response.json({ error: "This app only answers requests from this computer." }, { status: 403 });
}

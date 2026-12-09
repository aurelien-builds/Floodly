import { NextResponse, type NextRequest } from "next/server";

/**
 * Optional password protection for the responder console.
 *
 * When OPS_PASSWORD is set, /ops and /api/ops (dispatch status, seed and reset)
 * require HTTP Basic authentication. The username is "ops" unless OPS_USER is set.
 * When OPS_PASSWORD is not set, these routes stay open so local demos work unchanged.
 */
export function middleware(req: NextRequest) {
  const password = process.env.OPS_PASSWORD;
  if (!password) return NextResponse.next();

  const expectedUser = process.env.OPS_USER || "ops";
  const header = req.headers.get("authorization") ?? "";
  if (header.startsWith("Basic ")) {
    try {
      const decoded = atob(header.slice(6));
      const sep = decoded.indexOf(":");
      const user = decoded.slice(0, sep);
      const pass = decoded.slice(sep + 1);
      if (sep !== -1 && safeEqual(user, expectedUser) && safeEqual(pass, password)) {
        return NextResponse.next();
      }
    } catch {
      // malformed header: fall through to 401
    }
  }

  return new NextResponse("Responder console: sign-in required.", {
    status: 401,
    headers: { "WWW-Authenticate": 'Basic realm="Floodly responder console", charset="UTF-8"' },
  });
}

/** Length-independent comparison so response timing does not reveal how much of a guess matched. */
function safeEqual(a: string, b: string): boolean {
  let diff = a.length ^ b.length;
  const len = Math.max(a.length, b.length);
  for (let i = 0; i < len; i++) {
    diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  }
  return diff === 0;
}

export const config = {
  matcher: ["/ops", "/ops/:path*", "/api/ops", "/api/ops/:path*"],
};

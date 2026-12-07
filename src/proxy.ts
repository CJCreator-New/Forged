import { rejectIfNotLocal } from "./lib/local-guard";

export function proxy(request: Request): Response | undefined {
  return rejectIfNotLocal(request) ?? undefined;
}

export const config = {
  matcher: ["/((?!api/|_next/static/|_next/image/|favicon\\.ico$).*)"],
};

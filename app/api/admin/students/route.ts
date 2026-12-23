import { proxyBackend } from "../../_backend";

export const dynamic = "force-dynamic";

export function GET(request: Request) {
  const token = request.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
  return proxyBackend("/admin/students", { token });
}

export async function POST(request: Request) {
  const authorization = request.headers.get("Authorization");
  const token = authorization?.replace(/^Bearer\s+/i, "");

  return proxyBackend("/admin/students/sync", {
    method: "POST",
    token,
  });
}

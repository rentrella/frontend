import { proxyBackend } from "../../_backend";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const authorization = request.headers.get("Authorization");
  const token = authorization?.replace(/^Bearer\s+/i, "");

  return proxyBackend("/admin/students/sync", {
    method: "POST",
    token,
  });
}

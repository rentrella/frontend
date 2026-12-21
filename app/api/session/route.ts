import { cookies } from "next/headers";
import { NextResponse } from "next/server";

export async function GET() {
  const jar = await cookies();
  return NextResponse.json({ hasSession: jar.has("rentrella-refresh") }, {
    headers: { "Cache-Control": "private, no-store" },
  });
}

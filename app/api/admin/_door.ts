import { NextResponse } from "next/server";
import { proxyBackend } from "../_backend";

function toPositiveInteger(value: unknown) {
  const parsed = typeof value === "string" && /^[1-9]\d*$/.test(value) ? Number(value) : value;
  return typeof parsed === "number" && Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

export async function controlDoor(request: Request, action: "open" | "close") {
  const ids = new URL(request.url).searchParams.getAll("deviceId");
  const raw = await request.text();
  let deviceId = toPositiveInteger(ids[0]);
  if (raw) {
    try {
      deviceId = toPositiveInteger(JSON.parse(raw)?.deviceId);
    } catch {
      deviceId = null;
    }
  }
  if (deviceId === null || ids.length > 1 || (ids.length === 1 && deviceId !== toPositiveInteger(ids[0]))) {
    return NextResponse.json(
      { status: "error", msg: "제어할 우산 칸 번호를 하나만 지정해 주세요." },
      { status: 400 },
    );
  }

  return proxyBackend(`/admin/${action}`, {
    body: { deviceId },
    method: "PATCH",
  });
}

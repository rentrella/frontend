import { proxyBackend } from "../../_backend";

// Only the physical device can supply its key and acknowledge a command.
// A student/admin session must never be used as a substitute.
type Context = { params: Promise<{ command: string[] }> };

function invalid() {
  return Response.json({ msg: "기기 명령 요청을 확인해 주세요." }, { status: 400 });
}

export async function GET(request: Request, context: Context) {
  const { command } = await context.params;
  const ids = new URL(request.url).searchParams.getAll("deviceId");
  if (command.length !== 1 || command[0] !== "latest" || ids.length !== 1 || !/^[1-9]\d*$/.test(ids[0])) {
    return invalid();
  }
  return proxyBackend(`/api/commands/latest?deviceId=${ids[0]}`, {
    deviceKey: request.headers.get("X-Device-Key") ?? undefined,
  });
}

export async function POST(request: Request, context: Context) {
  const { command } = await context.params;
  if (command.length !== 2 || !/^[1-9]\d*$/.test(command[0]) || command[1] !== "complete") {
    return invalid();
  }
  const body = await request.json().catch(() => null);
  if (typeof body?.status !== "string" || !/^(done|success)$/i.test(body.status)) return invalid();
  return proxyBackend(`/api/commands/${command[0]}/complete`, {
    method: "POST", body: { status: body.status },
    deviceKey: request.headers.get("X-Device-Key") ?? undefined,
  });
}

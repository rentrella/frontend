export const dynamic = "force-dynamic";

export async function GET() {
  const config = {
    apiKey: process.env.FIREBASE_WEB_API_KEY,
    authDomain: process.env.FIREBASE_WEB_AUTH_DOMAIN,
    projectId: process.env.FIREBASE_WEB_PROJECT_ID,
    messagingSenderId: process.env.FIREBASE_WEB_MESSAGING_SENDER_ID,
    appId: process.env.FIREBASE_WEB_APP_ID,
  };
  const vapidKey = process.env.FIREBASE_WEB_VAPID_KEY;
  if (!config.apiKey || !config.projectId || !config.messagingSenderId || !config.appId || !vapidKey) {
    return Response.json({ configured: false }, { headers: { "Cache-Control": "no-store" } });
  }
  return Response.json({ configured: true, config, vapidKey }, { headers: { "Cache-Control": "no-store" } });
}

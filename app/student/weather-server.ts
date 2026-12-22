import "server-only";
import { cookies } from "next/headers";
import type { WeatherSeed } from "./student-data";
import { fetchSchoolWeather } from "../lib/weather-server";

// The backend uses a configured school location. Keep its authorization intact.
export async function initialWeather(): Promise<WeatherSeed | undefined> {
  const token = (await cookies()).get("rentrella-access")?.value;
  const base = process.env.API_BASE_URL;
  if (!token || !base) return;
  try {
    const url = new URL("weather", base.replace(/\/?$/, "/"));
    const response = await fetchSchoolWeather(url, token, 600);
    if (!response.ok) return;
    const value = await response.json();
    if (typeof value.weather_code !== "number" || typeof value.temperature_2m !== "number") return;
    return {
      value: {
        weather_code: value.weather_code,
        temperature_2m: value.temperature_2m,
        precipitation: typeof value.precipitation === "number" ? value.precipitation : null,
      },
      updatedAt: Date.now(),
    };
  } catch {
    // The client can retry independently without blocking access to the page.
    return;
  }
}

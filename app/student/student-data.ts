import { api } from "../lib/api";
import { prepareResource, resourceDependsOn } from "../lib/resource-cache";
import type { Alarm, Availability, Inquiry, LossReport, Profile, Rental, Slot } from "../lib/models";

export const studentAge = 60_000;
export const alertAge = 10_000;
export const weatherAge = 600_000;
export type Weather = { weather_code: number; temperature_2m: number; precipitation?: number | null };
export type WeatherSeed = { value: Weather; updatedAt: number };

export function loadMain() { return api<Rental>("umbrella/me").then(rental => ({ rental })); }
export function loadProfile() { return api<Profile>("profile"); }
export async function loadSlots() {
  const [slots, availability] = await Promise.all([
    api<Slot[]>("umbrella/slots"), api<Availability>("umbrella"),
  ]);
  return { slots, availableIds: new Set(availability.deviceIds), availableCount: availability.count };
}
export function loadWeather() {
  return api<Weather>("weather");
}
export function loadAlerts() { return api<Alarm[]>("alarm"); }
export function loadInquiries() { return api<Inquiry[]>("inquiry/me"); }
export function loadReports() { return api<LossReport[]>("umbrella/loss-reports/me"); }

resourceDependsOn(loadMain, ["umbrella/me"]);
resourceDependsOn(loadProfile, ["profile"]);
resourceDependsOn(loadSlots, ["umbrella/slots", "umbrella"]);
resourceDependsOn(loadWeather, ["weather"]);
resourceDependsOn(loadAlerts, ["alarm"]);
resourceDependsOn(loadInquiries, ["inquiry/me"]);
resourceDependsOn(loadReports, ["umbrella/loss-reports/me"]);

export function prepareHome() {
  prepareResource(loadSlots, studentAge);
}
export function prepareAccount() {
  prepareResource(loadMain, studentAge);
  prepareResource(loadProfile, studentAge);
  prepareResource(loadAlerts, alertAge);
}
export function prepareHistory() {
  prepareResource(loadInquiries, alertAge);
  prepareResource(loadReports, alertAge);
}


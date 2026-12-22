import "server-only";
import { cookies } from "next/headers";
import type { Rental } from "../lib/models";
import { initialWeather } from "./weather-server";

export type RentalSeed = { value: { rental: Rental }; updatedAt: number };
export type InventorySummary = Pick<Rental, "availableCount" | "totalCount">;
const inventoryLifetime = 5000;
let inventorySnapshot: (InventorySummary & { updatedAt: number }) | undefined;

// Personalized data is fetched per request and is never stored in a shared cache.
async function initialRental(token?: string): Promise<RentalSeed | undefined> {
  const base = process.env.API_BASE_URL;
  if (!token || !base) return;
  try {
    const response = await fetch(new URL("umbrella/me", base.replace(/\/?$/, "/")), {
      headers: { Authorization: `Bearer ${token}`, Accept: "application/json", "ngrok-skip-browser-warning": "true" },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(600),
    });
    if (!response.ok) return;
    const rental = await response.json() as Rental;
    if (!rental || typeof rental.hasRental !== "boolean" ||
      !["AVAILABLE", "RENTING", "OVERDUE", "UNAVAILABLE"].includes(rental.status) ||
      typeof rental.availableCount !== "number" || typeof rental.totalCount !== "number") return;
    const updatedAt = Date.now();
    inventorySnapshot = { availableCount: rental.availableCount, totalCount: rental.totalCount, updatedAt };
    return { value: { rental }, updatedAt };
  } catch {
    // The browser can retry independently if the backend is unavailable.
    return;
  }
}

export async function initialHome() {
  const token = (await cookies()).get("rentrella-access")?.value;
  const [weather, rental] = await Promise.all([initialWeather(), initialRental(token)]);
  const inventory = token && inventorySnapshot && Date.now() - inventorySnapshot.updatedAt < inventoryLifetime
    ? { availableCount: inventorySnapshot.availableCount, totalCount: inventorySnapshot.totalCount }
    : undefined;
  return { weather, rental, inventory };
}

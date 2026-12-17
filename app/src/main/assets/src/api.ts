import type { PlaceInfo } from "@shared/types";

export async function login(nick: string): Promise<{ token: string; nick: string }> {
  const r = await fetch("/api/login", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ nick }),
  });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error ?? "login failed");
  return j;
}

export const listPlaces = (): Promise<PlaceInfo[]> => fetch("/api/places").then((r) => r.json());

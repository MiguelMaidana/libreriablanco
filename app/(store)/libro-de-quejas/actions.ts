"use server";
import { createHash } from "node:crypto";
import { isIP } from "node:net";
import { headers } from "next/headers";
import { registrarQueja, LimitePresentaciones } from "@/services/legales";
export async function presentar(f: FormData) {
  // En Vercel la plataforma fija x-real-ip. Fuera de ese proxy usamos un cupo compartido.
  const ip = process.env.VERCEL === "1" ? (await headers()).get("x-real-ip")?.trim() : null;
  const origen = ip && isIP(ip) ? createHash("sha256").update(ip).digest("hex") : null;
  try {
    return await registrarQueja(f, origen);
  } catch (error) {
    return error instanceof LimitePresentaciones ? "limite" as const : false;
  }
}

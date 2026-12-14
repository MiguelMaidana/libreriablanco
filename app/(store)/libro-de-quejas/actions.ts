"use server";
import { registrarQueja } from "@/services/legales";
export async function presentar(f: FormData) {
  return registrarQueja(f);
}

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { cookiesSpy } = vi.hoisted(() => ({ cookiesSpy: vi.fn() }));

vi.mock("next/headers", () => ({ cookies: cookiesSpy }));

import { createClient as createBrowserClient } from "@/lib/supabase/client";
import { getSupabaseAnonKey, getSupabaseUrl } from "@/lib/supabase/env";
import { createClient as createServerClient } from "@/lib/supabase/server";

const URL_VAR = "NEXT_PUBLIC_SUPABASE_URL";
const KEY_VAR = "NEXT_PUBLIC_SUPABASE_ANON_KEY";
const CENTINELA = "valor-centinela-no-exponer-123";

beforeEach(() => {
  cookiesSpy.mockReset();
  vi.stubEnv(URL_VAR, undefined);
  vi.stubEnv(KEY_VAR, undefined);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

function mensajeDe(fn: () => unknown): string {
  try {
    fn();
  } catch (error) {
    return (error as Error).message;
  }
  throw new Error("Se esperaba un error y no se lanzó");
}

describe("env.ts", () => {
  it("getSupabaseUrl devuelve el valor si la variable está seteada", () => {
    vi.stubEnv(URL_VAR, "http://valor-de-prueba.local");
    expect(getSupabaseUrl()).toBe("http://valor-de-prueba.local");
  });

  it("getSupabaseAnonKey devuelve el valor si la variable está seteada", () => {
    vi.stubEnv(KEY_VAR, "clave-de-prueba");
    expect(getSupabaseAnonKey()).toBe("clave-de-prueba");
  });

  it("getSupabaseUrl sin variable lanza un error que nombra la variable y no expone valores", () => {
    vi.stubEnv(KEY_VAR, CENTINELA);
    const mensaje = mensajeDe(() => getSupabaseUrl());
    expect(mensaje).toContain(URL_VAR);
    expect(mensaje).not.toContain(CENTINELA);
  });

  it("getSupabaseAnonKey sin variable lanza un error que nombra la variable y no expone valores", () => {
    vi.stubEnv(URL_VAR, CENTINELA);
    const mensaje = mensajeDe(() => getSupabaseAnonKey());
    expect(mensaje).toContain(KEY_VAR);
    expect(mensaje).not.toContain(CENTINELA);
  });
});

describe("createClient() de navegador (lib/supabase/client.ts)", () => {
  it("sin NEXT_PUBLIC_SUPABASE_URL lanza un error que nombra la variable y no expone valores", () => {
    vi.stubEnv(KEY_VAR, CENTINELA);
    const mensaje = mensajeDe(() => createBrowserClient());
    expect(mensaje).toContain(URL_VAR);
    expect(mensaje).not.toContain(CENTINELA);
  });

  it("sin NEXT_PUBLIC_SUPABASE_ANON_KEY lanza un error que nombra la variable y no expone valores", () => {
    vi.stubEnv(URL_VAR, CENTINELA);
    const mensaje = mensajeDe(() => createBrowserClient());
    expect(mensaje).toContain(KEY_VAR);
    expect(mensaje).not.toContain(CENTINELA);
  });
});

describe("createClient() de servidor (lib/supabase/server.ts)", () => {
  it("sin NEXT_PUBLIC_SUPABASE_URL rechaza con un error que nombra la variable, sin exponer valores y sin leer cookies", async () => {
    vi.stubEnv(KEY_VAR, CENTINELA);
    const error = await createServerClient().then(
      () => null,
      (e: Error) => e,
    );
    expect(error).not.toBeNull();
    expect(error?.message).toContain(URL_VAR);
    expect(error?.message).not.toContain(CENTINELA);
    expect(cookiesSpy).not.toHaveBeenCalled();
  });

  it("sin NEXT_PUBLIC_SUPABASE_ANON_KEY rechaza con un error que nombra la variable, sin exponer valores y sin leer cookies", async () => {
    vi.stubEnv(URL_VAR, CENTINELA);
    const error = await createServerClient().then(
      () => null,
      (e: Error) => e,
    );
    expect(error).not.toBeNull();
    expect(error?.message).toContain(KEY_VAR);
    expect(error?.message).not.toContain(CENTINELA);
    expect(cookiesSpy).not.toHaveBeenCalled();
  });
});

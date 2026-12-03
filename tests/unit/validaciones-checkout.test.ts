import { describe, expect, it } from "vitest";
import { CAMPO_TRAMPA } from "@/lib/validations/campos";
import { validarCheckout } from "@/lib/validations/checkout";

const CLAVE = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

function entrada(parcial: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    nombre: "Ana",
    apellido: "Pérez",
    email: "ana@correo.example",
    telefono: "+54 11 5555-0001",
    claveSolicitud: CLAVE,
    facturaAbierta: false,
    ...parcial,
  };
}

function errores(parcial: Record<string, unknown>): Record<string, string> {
  const resultado = validarCheckout(entrada(parcial));
  if (resultado.ok) throw new Error("se esperaba un rechazo");
  return resultado.errores;
}

describe("validarCheckout: datos de contacto", () => {
  it("acepta datos válidos y devuelve los datos limpios", () => {
    const resultado = validarCheckout(entrada({ nombre: "  Ana\u0000 ", email: "  Ana@Correo.EXAMPLE " }));
    expect(resultado).toEqual({
      ok: true,
      datos: {
        nombre: "Ana",
        apellido: "Pérez",
        email: "ana@correo.example",
        telefono: "+54 11 5555-0001",
        claveSolicitud: CLAVE,
        factura: null,
      },
    });
  });

  it("exige nombre, apellido, email y teléfono", () => {
    const resultado = errores({ nombre: "", apellido: "   ", email: undefined, telefono: "" });
    expect(Object.keys(resultado).sort()).toEqual(["apellido", "email", "nombre", "telefono"]);
  });

  it("rechaza los campos que exceden el máximo", () => {
    expect(errores({ nombre: "a".repeat(61) }).nombre).toMatch(/máximo 60/);
    expect(errores({ apellido: "a".repeat(61) }).apellido).toMatch(/máximo 60/);
    expect(errores({ email: `${"a".repeat(250)}@x.example` }).email).toMatch(/máximo 254/);
    expect(errores({ telefono: "1".repeat(31) }).telefono).toMatch(/máximo 30/);
  });

  it("acepta los campos justo en el máximo", () => {
    expect(validarCheckout(entrada({ nombre: "a".repeat(60), apellido: "b".repeat(60) })).ok).toBe(true);
  });

  it("valida el formato del email", () => {
    for (const email of ["sin-arroba", "a@b", "a b@c.example", "@c.example", "a@.example"]) {
      expect(errores({ email }).email).toBeDefined();
    }
  });

  it("valida el teléfono", () => {
    expect(errores({ telefono: "abc12345" }).telefono).toBeDefined();
    expect(errores({ telefono: "12345" }).telefono).toBeDefined();
    expect(validarCheckout(entrada({ telefono: "(011) 5555-0001" })).ok).toBe(true);
  });

  it("rechaza las entradas que no son un objeto", () => {
    for (const valor of [null, undefined, "texto", 5, [], true]) {
      const resultado = validarCheckout(valor);
      expect(resultado.ok).toBe(false);
    }
  });

  it("rechaza valores de tipo incorrecto sin lanzar", () => {
    const resultado = errores({ nombre: 5, apellido: {}, email: [], telefono: null });
    expect(Object.keys(resultado).sort()).toEqual(["apellido", "email", "nombre", "telefono"]);
  });
});

describe("validarCheckout: factura", () => {
  it("plegada, ignora los datos fiscales aunque lleguen", () => {
    const resultado = validarCheckout(
      entrada({ facturaAbierta: false, tipoDocumento: "CUIT", numeroDocumento: "123", razonSocial: "x" }),
    );
    expect(resultado.ok && resultado.datos.factura).toBeNull();
  });

  it("abierta exige tipo y número de documento", () => {
    expect(errores({ facturaAbierta: true }).tipoDocumento).toBeDefined();
    expect(errores({ facturaAbierta: true, tipoDocumento: "DNI", numeroDocumento: "" }).numeroDocumento).toBeDefined();
    expect(errores({ facturaAbierta: true, tipoDocumento: "PASAPORTE", numeroDocumento: "123" }).tipoDocumento).toBeDefined();
  });

  it("DNI de 6 dígitos se rechaza; de 7 y 8 se acepta", () => {
    expect(errores({ facturaAbierta: true, tipoDocumento: "DNI", numeroDocumento: "123456" }).numeroDocumento).toBeDefined();
    for (const numero of ["1234567", "12345678"]) {
      expect(validarCheckout(entrada({ facturaAbierta: true, tipoDocumento: "DNI", numeroDocumento: numero })).ok).toBe(true);
    }
    expect(errores({ facturaAbierta: true, tipoDocumento: "DNI", numeroDocumento: "123456789" }).numeroDocumento).toBeDefined();
  });

  it("CUIT de 10 dígitos se rechaza; de 11 se acepta (incluso con verificador incorrecto)", () => {
    expect(errores({ facturaAbierta: true, tipoDocumento: "CUIT", numeroDocumento: "2012345678" }).numeroDocumento).toBeDefined();
    expect(validarCheckout(entrada({ facturaAbierta: true, tipoDocumento: "CUIT", numeroDocumento: "20123456789" })).ok).toBe(true);
    // 20-12345678-0 tiene el dígito verificador incorrecto: no se valida (no se inventan reglas fiscales).
    expect(validarCheckout(entrada({ facturaAbierta: true, tipoDocumento: "CUIT", numeroDocumento: "20123456780" })).ok).toBe(true);
  });

  it("normaliza separadores del número de documento", () => {
    const resultado = validarCheckout(entrada({ facturaAbierta: true, tipoDocumento: "CUIT", numeroDocumento: "20-12345678-9" }));
    expect(resultado.ok && resultado.datos.factura?.numeroDocumento).toBe("20123456789");
    const dni = validarCheckout(entrada({ facturaAbierta: true, tipoDocumento: "DNI", numeroDocumento: "12.345.678" }));
    expect(dni.ok && dni.datos.factura?.numeroDocumento).toBe("12345678");
  });

  it("condición fiscal y razón social son opcionales", () => {
    const resultado = validarCheckout(
      entrada({ facturaAbierta: true, tipoDocumento: "CUIT", numeroDocumento: "20123456789", condicionFiscal: "", razonSocial: "  " }),
    );
    expect(resultado.ok && resultado.datos.factura).toEqual({
      tipoDocumento: "CUIT",
      numeroDocumento: "20123456789",
      condicionFiscal: null,
      razonSocial: null,
    });
  });

  it("acepta una condición fiscal de la lista y una razón social", () => {
    const resultado = validarCheckout(
      entrada({
        facturaAbierta: true,
        tipoDocumento: "CUIT",
        numeroDocumento: "20123456789",
        condicionFiscal: "RESPONSABLE_INSCRIPTO",
        razonSocial: "Ana SRL",
      }),
    );
    expect(resultado.ok && resultado.datos.factura).toMatchObject({ condicionFiscal: "RESPONSABLE_INSCRIPTO", razonSocial: "Ana SRL" });
  });

  it("rechaza una condición fiscal fuera de la lista y una razón social demasiado larga", () => {
    const base = { facturaAbierta: true, tipoDocumento: "CUIT", numeroDocumento: "20123456789" };
    expect(errores({ ...base, condicionFiscal: "INVENTADA" }).condicionFiscal).toBeDefined();
    expect(errores({ ...base, razonSocial: "a".repeat(121) }).razonSocial).toMatch(/máximo 120/);
  });
});

describe("validarCheckout: clave de solicitud (idempotencia)", () => {
  it("rechaza una clave ausente, vacía, mal formada, con espacios o de otro tipo", () => {
    for (const claveSolicitud of [undefined, null, "", "no-es-uuid", ` ${CLAVE}`, `${CLAVE} `, 12345, {}, [CLAVE]]) {
      expect(errores({ claveSolicitud }).claveSolicitud).toBeDefined();
    }
  });

  it("acepta un uuid válido (en mayúsculas se devuelve en minúsculas)", () => {
    expect(validarCheckout(entrada()).ok).toBe(true);
    const resultado = validarCheckout(entrada({ claveSolicitud: CLAVE.toUpperCase() }));
    expect(resultado.ok && resultado.datos.claveSolicitud).toBe(CLAVE);
  });
});

describe("validarCheckout: campo trampa", () => {
  it("con cualquier valor en el campo trampa detecta un bot y no da pistas", () => {
    for (const valor of ["x", " ", "0", 0, false, true, {}]) {
      const resultado = validarCheckout(entrada({ [CAMPO_TRAMPA]: valor }));
      expect(resultado).toEqual({ ok: false, esBot: true, errores: {} });
    }
  });

  it("vacío o ausente no es un bot", () => {
    expect(validarCheckout(entrada({ [CAMPO_TRAMPA]: "" })).ok).toBe(true);
    expect(validarCheckout(entrada()).ok).toBe(true);
  });
});

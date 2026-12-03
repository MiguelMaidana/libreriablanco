import { describe, expect, it } from "vitest";
import { aplicarPlantilla, mensajeComprobante, mensajeConsultaEnvio } from "@/utils/plantillas";

describe("aplicarPlantilla", () => {
  it("reemplaza {pedido} y {total}, también cuando aparecen varias veces", () => {
    expect(aplicarPlantilla("{pedido} / {pedido} por {total} ({total})", { pedido: "LB-1001", total: "$ 500" })).toBe(
      "LB-1001 / LB-1001 por $ 500 ($ 500)",
    );
  });

  it("un texto sin marcadores queda igual", () => {
    expect(aplicarPlantilla("Hola, quería consultar.", { pedido: "LB-1", total: "$ 1" })).toBe("Hola, quería consultar.");
  });

  it("no interpreta patrones especiales de reemplazo en los valores", () => {
    expect(aplicarPlantilla("{pedido}", { pedido: "$& $1", total: "x" })).toBe("$& $1");
  });
});

describe("mensajeComprobante", () => {
  it("usa el total en formato ARS", () => {
    const plantilla = "Hola, hice el pedido {pedido} por {total}. Te envío el comprobante de la transferencia.";
    const mensaje = mensajeComprobante(plantilla, "LB-1001", 17000);
    expect(mensaje.startsWith("Hola, hice el pedido LB-1001 por ")).toBe(true);
    expect(mensaje).toContain("17.000");
    expect(mensaje.endsWith(". Te envío el comprobante de la transferencia.")).toBe(true);
  });
});

describe("mensajeConsultaEnvio", () => {
  it("sin número de pedido devuelve la plantilla", () => {
    expect(mensajeConsultaEnvio("Hola, quisiera consultar si pueden enviar mi compra.")).toBe(
      "Hola, quisiera consultar si pueden enviar mi compra.",
    );
  });

  it("con número de pedido agrega (pedido LB-n)", () => {
    expect(mensajeConsultaEnvio("Consulta de envío", "LB-1002")).toBe("Consulta de envío (pedido LB-1002)");
  });
});

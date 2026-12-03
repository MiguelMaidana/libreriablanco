import { describe, expect, it } from "vitest";
import { PREGUNTAS_FRECUENTES } from "@/lib/content/faq";
import { BARRA_INFORMATIVA, BENEFICIOS, NOMBRE_MARCA } from "@/lib/content/marca";

describe("preguntas frecuentes", () => {
  it("son exactamente 7, con los textos de la task (RF-20)", () => {
    expect(PREGUNTAS_FRECUENTES.map((item) => item.pregunta)).toEqual([
      "¿Hacen envíos?",
      "¿Qué medios de pago aceptan?",
      "¿Puedo cambiar o devolver un producto?",
      "¿Los precios incluyen IVA?",
      "¿Cómo sé si un producto tiene stock?",
      "¿Emiten factura?",
      "¿Tienen lista de útiles escolares?",
    ]);
  });

  it("las respuestas sobre temas no definidos remiten a WhatsApp", () => {
    const remiten = ["¿Puedo cambiar o devolver un producto?", "¿Los precios incluyen IVA?", "¿Emiten factura?", "¿Tienen lista de útiles escolares?"];
    for (const pregunta of remiten) {
      const item = PREGUNTAS_FRECUENTES.find((fila) => fila.pregunta === pregunta);
      expect(item, pregunta).toBeDefined();
      expect(item!.respuesta).toContain("WhatsApp");
      expect(item!.consultaWhatsApp).toBe(true);
    }
  });

  it("ninguna respuesta menciona números de stock ni cifras", () => {
    for (const item of PREGUNTAS_FRECUENTES) {
      expect(item.respuesta).not.toMatch(/\d/);
    }
  });

  it("las preguntas y respuestas no están vacías", () => {
    for (const item of PREGUNTAS_FRECUENTES) {
      expect(item.pregunta.length).toBeGreaterThan(0);
      expect(item.respuesta.length).toBeGreaterThan(0);
    }
  });
});

describe("contenido de marca", () => {
  it("el nombre de la marca", () => {
    expect(NOMBRE_MARCA).toBe("Librería Blanco");
  });

  it("barra informativa larga: texto de la spec 78", () => {
    expect(`${BARRA_INFORMATIVA.largo.texto} ${BARRA_INFORMATIVA.largo.enlace}`).toBe(
      "Retirá gratis por nuestro local · ¿Necesitás envío? Consultanos por WhatsApp",
    );
  });

  it("barra informativa corta: más breve que la larga y con enlace a WhatsApp", () => {
    const largo = `${BARRA_INFORMATIVA.largo.texto} ${BARRA_INFORMATIVA.largo.enlace}`;
    const corto = `${BARRA_INFORMATIVA.corto.texto} ${BARRA_INFORMATIVA.corto.enlace}`;
    expect(corto.length).toBeLessThan(largo.length);
    expect(BARRA_INFORMATIVA.corto.enlace).toContain("WhatsApp");
  });

  it("franja de beneficios con los 3 ítems del MVP", () => {
    expect(BENEFICIOS).toHaveLength(3);
    expect(BENEFICIOS.map((item) => item.titulo)).toEqual([
      "Retiro en el local",
      "Pago por transferencia",
      "Atención por WhatsApp",
    ]);
  });
});

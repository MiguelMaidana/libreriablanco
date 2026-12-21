import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

export const alt = "Librería Blanco · Librería y papelería · Villa Lugano";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function OpenGraphImage() {
  const logo = await readFile(join(process.cwd(), "public", "icon-512.png"));
  const logoSource = `data:image/png;base64,${logo.toString("base64")}`;
  return new ImageResponse(
    <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", gap: 56, padding: 70, background: "#fff", color: "#1f1f1f" }}>
      <img src={logoSource} width="330" height="330" />
      <div style={{ display: "flex", flexDirection: "column" }}>
        <div style={{ fontSize: 64, fontWeight: 700, color: "#dc2626" }}>Librería Blanco</div>
        <div style={{ marginTop: 24, fontSize: 34 }}>Librería y papelería · Villa Lugano</div>
      </div>
    </div>,
    size,
  );
}

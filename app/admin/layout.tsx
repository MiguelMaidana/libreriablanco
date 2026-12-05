import type { Metadata } from "next";

/** Layout común del panel: no se indexa. Sin lógica de autorización (no se confía en layouts: cada página la verifica). */
export const metadata: Metadata = {
  title: "Panel de administración",
  robots: { index: false, follow: false },
};

export default function LayoutAdmin({ children }: Readonly<{ children: React.ReactNode }>) {
  return children;
}

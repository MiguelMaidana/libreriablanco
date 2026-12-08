// Lee la sesión (cookies) en cada pedido: sin esto, el build sin variables de entorno intenta prerenderizar y falla.
export const dynamic = "force-dynamic";

/**
 * Contenedor de las pantallas sin menú (ingreso y cambio de contraseña): la tarjeta queda centrada en vertical y en
 * horizontal, con ancho máximo y márgenes en celular. La marca la muestra cada pantalla (`MarcaAdmin`), una sola vez.
 */
export default function LayoutAcceso({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <main className="flex min-h-screen w-full items-center justify-center px-4 py-10">
      <div className="w-full max-w-md">{children}</div>
    </main>
  );
}

/** Contenedor centrado y mobile-first de las pantallas sin menú (ingreso y cambio de contraseña). */
export default function LayoutAcceso({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center gap-6 px-4 py-10">
      <p className="text-center font-heading text-sm font-bold uppercase tracking-wide text-primary">Librería Blanco</p>
      {children}
    </main>
  );
}

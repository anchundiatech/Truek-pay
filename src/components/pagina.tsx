import { Sidebar, type Seccion } from "./sidebar";

export function Pagina({
  activo,
  children,
}: {
  activo: Seccion;
  children: React.ReactNode;
}) {
  return (
    <main className="min-h-screen flex-1 bg-base-100 text-base-content md:flex">
      <Sidebar activo={activo} />
      <section className="min-w-0 flex-1 p-6 md:p-10">{children}</section>
    </main>
  );
}

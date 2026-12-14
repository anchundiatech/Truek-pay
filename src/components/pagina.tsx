"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "@/lib/auth/cliente";
import { Notice, Loading } from "./aviso";
import { Sidebar, type Seccion } from "./sidebar";

/**
 * Marco de las pantallas privadas. Solo orienta al usuario: quien protege los
 * datos es la API, que valida el token en cada petición.
 */
export function PageLayout({
  activo,
  children,
}: {
  activo: Seccion;
  children: React.ReactNode;
}) {
  const { configurado, listo, autenticado } = useSession();
  const router = useRouter();

  useEffect(() => {
    // Las pantallas que Next deja ocultas en memoria no ejecutan efectos.
    if (configurado && listo && !autenticado) {
      const aqui = window.location.pathname;
      router.replace(`/login?next=${encodeURIComponent(aqui)}`);
    }
  }, [configurado, listo, autenticado, router]);

  return (
    <main className="min-h-screen flex-1 bg-base-100 text-base-content md:flex">
      <Sidebar activo={activo} />
      <section className="min-w-0 flex-1 p-5 md:p-10">
        {!configurado ? (
          <Notice tipo="aviso">
            El inicio de sesión no está configurado. Falta
            NEXT_PUBLIC_PRIVY_APP_ID (consulta el README).
          </Notice>
        ) : !listo || !autenticado ? (
          <Loading />
        ) : (
          children
        )}
      </section>
    </main>
  );
}

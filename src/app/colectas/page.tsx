"use client";

import Link from "next/link";
import { Plus, RefreshCw } from "lucide-react";
import { AvisoError } from "@/components/aviso-error";
import { Pagina } from "@/components/pagina";
import { TarjetaColecta } from "@/components/tarjeta-colecta";
import { useColectas } from "@/lib/store";
import { useAportes } from "@/lib/use-aportes";

export default function MisColectas() {
  const colectas = useColectas();
  const { datos, error, cargando, recargar } = useAportes(colectas ?? []);

  return (
    <Pagina activo="colectas">
      <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-3xl font-bold">Mis colectas</h2>
          <p className="mt-1 text-sm opacity-60">
            Las que creaste o guardaste en este navegador.
          </p>
        </div>
        <div className="flex gap-3">
          <button
            type="button"
            className="btn btn-ghost rounded-xl"
            onClick={recargar}
            disabled={cargando}
          >
            <RefreshCw size={17} className={cargando ? "animate-spin" : ""} />
            Actualizar
          </button>
          <Link href="/colectas/nueva" className="btn btn-primary rounded-xl">
            <Plus size={19} />
            Crear colecta
          </Link>
        </div>
      </header>

      {error && <AvisoError mensaje={error} reintentar={recargar} />}

      {colectas?.length === 0 && (
        <p className="rounded-2xl border border-dashed border-base-300 p-8 text-center text-sm opacity-60">
          Todavía no tienes colectas.
        </p>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        {colectas?.map((c) => (
          <TarjetaColecta key={c.id} colecta={c} aportes={datos[c.id]} />
        ))}
      </div>
    </Pagina>
  );
}

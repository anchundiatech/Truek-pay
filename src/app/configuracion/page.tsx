"use client";

import { useState } from "react";
import { Pagina } from "@/components/pagina";
import { RPC_POR_DEFECTO } from "@/lib/solana";
import { borrarColectas, guardarRpc, useRpc } from "@/lib/store";

export default function Configuracion() {
  const rpc = useRpc();
  const [borrador, setBorrador] = useState<string | null>(null);
  const [aviso, setAviso] = useState("");

  function guardar(evento: React.SubmitEvent) {
    evento.preventDefault();
    const url = (borrador ?? rpc).trim();
    if (!/^https?:\/\/\S+$/.test(url)) {
      return setAviso("La URL debe empezar por http:// o https://.");
    }
    guardarRpc(url);
    setBorrador(null);
    setAviso("RPC guardado.");
  }

  return (
    <Pagina activo="configuracion">
      <h2 className="mb-8 text-3xl font-bold">Configuración</h2>

      <form
        onSubmit={guardar}
        className="max-w-xl rounded-2xl border border-base-300 p-6"
      >
        <fieldset className="fieldset">
          <legend className="fieldset-legend text-sm">RPC de devnet</legend>
          <input
            type="url"
            required
            value={borrador ?? rpc}
            onChange={(e) => setBorrador(e.target.value)}
            className="input w-full rounded-xl"
          />
          <p className="label whitespace-normal">
            El RPC público limita las peticiones. Si ves errores, usa uno propio
            de devnet.
          </p>
        </fieldset>
        <div className="mt-4 flex flex-wrap justify-end gap-3">
          <button
            type="button"
            className="btn btn-ghost rounded-xl"
            onClick={() => {
              guardarRpc(null);
              setBorrador(null);
              setAviso(`Restaurado: ${RPC_POR_DEFECTO}`);
            }}
          >
            Restaurar
          </button>
          <button type="submit" className="btn btn-primary rounded-xl">
            Guardar
          </button>
        </div>
      </form>

      <div className="mt-6 max-w-xl rounded-2xl border border-base-300 p-6">
        <h3 className="font-bold">Datos de este navegador</h3>
        <p className="mt-1 text-sm opacity-60">
          Borra tu lista de colectas. Los aportes siguen en la cadena, pero
          necesitarás los enlaces para volver a verlos.
        </p>
        <button
          type="button"
          className="btn btn-error btn-outline mt-4 rounded-xl"
          onClick={() => {
            if (window.confirm("¿Borrar tu lista de colectas?")) {
              borrarColectas();
              setAviso("Lista borrada.");
            }
          }}
        >
          Borrar lista
        </button>
      </div>

      <p role="status" className="mt-4 text-sm">
        {aviso}
      </p>
    </Pagina>
  );
}

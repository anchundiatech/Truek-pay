"use client";

import { useCallback, useEffect, useState } from "react";
import { Connection } from "@solana/web3.js";
import type { Colecta } from "./colecta";
import { obtenerAportes, type Aporte } from "./solana";
import { useRpc } from "./store";
import { mensajeDeError } from "./wallet";

/** Aportes leídos de la cadena, indexados por id de colecta. */
export function useAportes(colectas: Colecta[]) {
  const rpc = useRpc();
  const [version, setVersion] = useState(0);
  const [estado, setEstado] = useState<{
    clave: string;
    datos: Record<string, Aporte[]>;
    error: string | null;
  }>({ clave: "", datos: {}, error: null });

  const pedido = JSON.stringify(colectas.map((c) => [c.id, c.organizador]));
  const clave = `${rpc}|${version}|${pedido}`;

  useEffect(() => {
    let vigente = true;
    async function cargar() {
      const datos: Record<string, Aporte[]> = {};
      let error: string | null = null;
      try {
        const conexion = new Connection(rpc, "confirmed");
        const lista: [string, string][] = JSON.parse(pedido);
        for (const [id, organizador] of lista) {
          datos[id] = await obtenerAportes(conexion, id, organizador);
          if (!vigente) return;
        }
      } catch (e) {
        error = mensajeDeError(e);
      }
      if (vigente) setEstado({ clave, datos, error });
    }
    void cargar();
    return () => {
      vigente = false;
    };
  }, [rpc, pedido, clave]);

  return {
    datos: estado.datos,
    error: estado.clave === clave ? estado.error : null,
    cargando: estado.clave !== clave,
    recargar: useCallback(() => setVersion((v) => v + 1), []),
  };
}

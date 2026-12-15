"use client";

import { useCallback, useEffect, useState } from "react";
import { useSession } from "./auth/cliente";

export type Llamar = <T>(
  ruta: string,
  opciones?: { method?: string; body?: unknown },
) => Promise<T>;

/** `fetch` contra la API propia, con el token de la sesión si la hay. */
export function useApi(): Llamar {
  const { getToken } = useSession();
  return useCallback(
    async <T,>(
      ruta: string,
      { method = "GET", body }: { method?: string; body?: unknown } = {},
    ) => {
      const token = await getToken();
      const respuesta = await fetch(ruta, {
        method,
        headers: {
          ...(token ? { authorization: `Bearer ${token}` } : {}),
          ...(body ? { "content-type": "application/json" } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
      });
      const datos = await respuesta.json().catch(() => null);
      if (!respuesta.ok) {
        throw new Error(datos?.error ?? "The request could not be completed.");
      }
      return datos as T;
    },
    [getToken],
  );
}

export const getErrorMessage = (error: unknown) => {
  const texto = error instanceof Error ? error.message : String(error);
  if (/reject|denied|cancel|exited/i.test(texto)) {
    return "You cancelled the operation.";
  }
  if (/failed to fetch/i.test(texto)) return "Check your internet connection.";
  return texto;
};

/** Carga una ruta y permite recargarla; con `ruta` nula no hace nada. */
export function useQuery<T>(ruta: string | null) {
  const request = useApi();
  const { usuarioId } = useSession();
  const [version, setVersion] = useState(0);
  const [state, setState] = useState<{
    clave: string;
    ruta: string | null;
    datos: T | null;
    error: string | null;
  }>({ clave: "", ruta: null, datos: null, error: null });
  const clave = `${ruta}|${usuarioId}|${version}`;

  useEffect(() => {
    if (!ruta) return;
    let vigente = true;
    request<T>(ruta).then(
      (datos) => vigente && setState({ clave, ruta, datos, error: null }),
      (e) =>
        vigente &&
        setState((previo) => ({
          clave,
          ruta,
          datos: previo.ruta === ruta ? previo.datos : null,
          error: getErrorMessage(e),
        })),
    );
    return () => {
      vigente = false;
    };
  }, [ruta, clave, request]);

  return {
    datos: state.ruta === ruta ? state.datos : null,
    error: state.clave === clave ? state.error : null,
    cargando: ruta !== null && state.clave !== clave,
    reload: useCallback(() => setVersion((v) => v + 1), []),
  };
}

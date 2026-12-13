"use client";

import { useMemo, useSyncExternalStore } from "react";
import { esColecta, type Colecta } from "./colecta";
import { RPC_POR_DEFECTO } from "./solana";

const COLECTAS = "truek:colectas";
const RPC = "truek:rpc";
const EVENTO = "truek:cambio";

function suscribir(avisar: () => void) {
  window.addEventListener("storage", avisar);
  window.addEventListener(EVENTO, avisar);
  return () => {
    window.removeEventListener("storage", avisar);
    window.removeEventListener(EVENTO, avisar);
  };
}

function escribir(clave: string, valor: string | null) {
  if (valor === null) localStorage.removeItem(clave);
  else localStorage.setItem(clave, valor);
  window.dispatchEvent(new Event(EVENTO));
}

function interpretar(crudo: string): Colecta[] {
  try {
    const datos: unknown = JSON.parse(crudo);
    return Array.isArray(datos) ? datos.filter(esColecta) : [];
  } catch {
    return [];
  }
}

const leerCrudo = () => localStorage.getItem(COLECTAS) ?? "[]";

/** `null` mientras no se ha leído el almacenamiento del navegador. */
export function useColectas(): Colecta[] | null {
  const crudo = useSyncExternalStore(suscribir, leerCrudo, () => null);
  return useMemo(
    () => (crudo === null ? null : interpretar(crudo)),
    [crudo],
  );
}

export function guardarColecta(colecta: Colecta) {
  const resto = interpretar(leerCrudo()).filter((c) => c.id !== colecta.id);
  escribir(COLECTAS, JSON.stringify([colecta, ...resto]));
}

export function quitarColecta(id: string) {
  const resto = interpretar(leerCrudo()).filter((c) => c.id !== id);
  escribir(COLECTAS, JSON.stringify(resto));
}

export function useRpc(): string {
  return useSyncExternalStore(
    suscribir,
    () => localStorage.getItem(RPC) ?? RPC_POR_DEFECTO,
    () => RPC_POR_DEFECTO,
  );
}

export const guardarRpc = (url: string | null) => escribir(RPC, url);

export const borrarColectas = () => escribir(COLECTAS, null);

"use client";

// Colectas de la versión anterior, guardadas en este navegador.
import { useMemo, useSyncExternalStore } from "react";

const CLAVE = "truek:colectas";
const EVENTO = "truek:cambio";

export interface ColectaLocal {
  id: string;
  nombre: string;
  descripcion: string;
  objetivo: number;
  fechaLimite: string;
  organizador: string;
}

function parseCollections(crudo: string): ColectaLocal[] {
  try {
    const datos: unknown = JSON.parse(crudo);
    return Array.isArray(datos)
      ? datos.filter(
          (c) =>
            typeof c?.id === "string" &&
            typeof c.nombre === "string" &&
            typeof c.organizador === "string" &&
            typeof c.fechaLimite === "string" &&
            Number.isSafeInteger(c.objetivo),
        )
      : [];
  } catch {
    return [];
  }
}

function subscribe(notify: () => void) {
  window.addEventListener("storage", notify);
  window.addEventListener(EVENTO, notify);
  return () => {
    window.removeEventListener("storage", notify);
    window.removeEventListener(EVENTO, notify);
  };
}

const readStorage = () => localStorage.getItem(CLAVE) ?? "[]";

export function useLocalCollections(): ColectaLocal[] {
  const crudo = useSyncExternalStore(subscribe, readStorage, () => "[]");
  return useMemo(() => parseCollections(crudo), [crudo]);
}

export function removeLocalCollection(id: string) {
  const resto = parseCollections(readStorage()).filter((c) => c.id !== id);
  localStorage.setItem(CLAVE, JSON.stringify(resto));
  window.dispatchEvent(new Event(EVENTO));
}

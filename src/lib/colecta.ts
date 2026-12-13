import { PublicKey } from "@solana/web3.js";
import { esDireccionDeWallet, USDC_DECIMALES, type Aporte } from "./solana";

export interface Colecta {
  /** Clave pública única que identifica los aportes en la cadena. */
  id: string;
  nombre: string;
  descripcion: string;
  /** En unidades base de USDC. */
  objetivo: number;
  /** AAAA-MM-DD, hora local. */
  fechaLimite: string;
  /** Wallet que recibe los aportes. */
  organizador: string;
}

export function esColecta(valor: unknown): valor is Colecta {
  if (!valor || typeof valor !== "object") return false;
  const c = valor as Record<string, unknown>;
  try {
    new PublicKey(c.id as string);
  } catch {
    return false;
  }
  return (
    typeof c.id === "string" &&
    typeof c.nombre === "string" &&
    c.nombre.length > 0 &&
    c.nombre.length <= 60 &&
    typeof c.descripcion === "string" &&
    c.descripcion.length <= 280 &&
    Number.isSafeInteger(c.objetivo) &&
    (c.objetivo as number) > 0 &&
    typeof c.fechaLimite === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(c.fechaLimite) &&
    typeof c.organizador === "string" &&
    esDireccionDeWallet(c.organizador)
  );
}

// La colecta viaja entera en el enlace: no hace falta un servidor.
export function codificarColecta(c: Colecta): string {
  const bytes = new TextEncoder().encode(
    JSON.stringify([
      c.id,
      c.nombre,
      c.descripcion,
      c.objetivo,
      c.fechaLimite,
      c.organizador,
    ]),
  );
  return btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join(""))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
}

export function decodificarColecta(texto: string): Colecta | null {
  try {
    const binario = atob(texto.replaceAll("-", "+").replaceAll("_", "/"));
    const bytes = Uint8Array.from(binario, (c) => c.charCodeAt(0));
    const [id, nombre, descripcion, objetivo, fechaLimite, organizador] =
      JSON.parse(new TextDecoder().decode(bytes));
    const colecta = {
      id,
      nombre,
      descripcion,
      objetivo,
      fechaLimite,
      organizador,
    };
    return esColecta(colecta) ? colecta : null;
  } catch {
    return null;
  }
}

export const rutaDeColecta = (c: Colecta) =>
  `/colectas/ver#${codificarColecta(c)}`;

export function hoy(): string {
  const d = new Date();
  const dos = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
}

export function resumen(colecta: Colecta, aportes: Aporte[]) {
  const recaudado = aportes.reduce((total, a) => total + a.monto, 0);
  const completada = recaudado >= colecta.objetivo;
  const vencida = colecta.fechaLimite < hoy();
  return {
    recaudado,
    participantes: new Set(aportes.map((a) => a.de)).size,
    progreso: Math.floor((recaudado / colecta.objetivo) * 100),
    completada,
    vencida,
    estado: completada ? "Completada" : vencida ? "Finalizada" : "Activa",
  };
}

export const formatoUsd = (unidades: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(
    unidades / 10 ** USDC_DECIMALES,
  );

export const acortar = (direccion: string) =>
  `${direccion.slice(0, 4)}…${direccion.slice(-4)}`;

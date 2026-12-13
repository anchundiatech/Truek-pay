"use client";

import { useSyncExternalStore } from "react";
import type { PublicKey, Transaction } from "@solana/web3.js";

interface Proveedor {
  publicKey: PublicKey | null;
  connect(): Promise<unknown>;
  disconnect(): Promise<void>;
  signTransaction(tx: Transaction): Promise<Transaction>;
  on?(evento: string, fn: () => void): void;
}

type VentanaConWallet = Window & {
  phantom?: { solana?: Proveedor };
  solflare?: Proveedor;
  backpack?: Proveedor;
  solana?: Proveedor;
};

let actual: Proveedor | null = null;
const oyentes = new Set<() => void>();
const avisar = () => oyentes.forEach((fn) => fn());
const escuchados = new WeakSet<Proveedor>();

function detectar(): Proveedor | null {
  const w = window as VentanaConWallet;
  return w.phantom?.solana ?? w.solflare ?? w.backpack ?? w.solana ?? null;
}

export async function conectarWallet() {
  const proveedor = detectar();
  if (!proveedor) {
    throw new Error(
      "No encontramos una wallet de Solana. Instala Phantom, Solflare o Backpack.",
    );
  }
  await proveedor.connect();
  actual = proveedor;
  if (!escuchados.has(proveedor)) {
    escuchados.add(proveedor);
    proveedor.on?.("accountChanged", avisar);
    proveedor.on?.("disconnect", avisar);
  }
  avisar();
}

export async function desconectarWallet() {
  const proveedor = actual;
  actual = null;
  avisar();
  await proveedor?.disconnect();
}

export function firmar(tx: Transaction) {
  if (!actual) throw new Error("Conecta tu wallet primero.");
  return actual.signTransaction(tx);
}

function suscribir(fn: () => void) {
  oyentes.add(fn);
  return () => {
    oyentes.delete(fn);
  };
}

/** Dirección de la wallet conectada, o `null`. */
export function useWallet(): string | null {
  return useSyncExternalStore(
    suscribir,
    () => actual?.publicKey?.toString() ?? null,
    () => null,
  );
}

export function mensajeDeError(error: unknown): string {
  const mensaje = error instanceof Error ? error.message : String(error);
  if (/reject|denied|cancel/i.test(mensaje)) {
    return "Cancelaste la operación en tu wallet.";
  }
  if (/429|too many requests/i.test(mensaje)) {
    return "El RPC está limitando las peticiones. Espera un momento o cambia de RPC en Configuración.";
  }
  if (/failed to fetch/i.test(mensaje)) {
    return "No se pudo conectar con el RPC. Revisa tu conexión o la Configuración.";
  }
  return mensaje;
}

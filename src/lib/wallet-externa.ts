"use client";

// Wallet instalada en el navegador: la extensión o el navegador propio de
// Phantom, Solflare o Backpack en el teléfono.
import { useSyncExternalStore } from "react";
import type { VersionedTransaction } from "@solana/web3.js";

interface Proveedor {
  publicKey: { toString(): string } | null;
  connect(): Promise<unknown>;
  signTransaction(tx: VersionedTransaction): Promise<VersionedTransaction>;
}

type VentanaConWallet = Window & {
  phantom?: { solana?: Proveedor };
  solflare?: Proveedor;
  backpack?: Proveedor;
  solana?: Proveedor;
};

/** Todas las wallets instaladas: quien paga elige con cuál. */
function detectar(): Map<string, Proveedor> {
  const w = window as VentanaConWallet;
  const wallets = new Map<string, Proveedor>();
  if (w.solflare) wallets.set("Solflare", w.solflare);
  if (w.phantom?.solana) wallets.set("Phantom", w.phantom.solana);
  if (w.backpack) wallets.set("Backpack", w.backpack);
  if (!wallets.size && w.solana) wallets.set("wallet", w.solana);
  return wallets;
}

// Algunas extensiones se anuncian un poco después de cargar la página.
const suscribir = (avisar: () => void) => {
  const reloj = setTimeout(avisar, 1000);
  return () => clearTimeout(reloj);
};

/** Nombres separados por comas; vacío si no hay ninguna. */
const nombres = () => [...detectar().keys()].join(",");

export function useExternalWallets(): string[] {
  const lista = useSyncExternalStore(suscribir, nombres, () => "");
  return lista ? lista.split(",") : [];
}

export const useExternalWallet = () => useExternalWallets().length > 0;

export async function connectExternalWallet(nombre?: string) {
  const wallets = detectar();
  const proveedor = nombre ? wallets.get(nombre) : wallets.values().next().value;
  if (!proveedor) throw new Error("We could not find a wallet in this browser.");
  await proveedor.connect();
  const direccion = proveedor.publicKey?.toString();
  if (!direccion) throw new Error("The wallet did not share its address.");

  return {
    direccion,
    /** Recibe y devuelve la transacción en base64. */
    async sign(transaccion: string): Promise<string> {
      const { VersionedTransaction } = await import("@solana/web3.js");
      const firmada = await proveedor.signTransaction(
        VersionedTransaction.deserialize(
          Uint8Array.from(atob(transaccion), (c) => c.charCodeAt(0)),
        ),
      );
      return btoa(String.fromCharCode(...firmada.serialize()));
    },
  };
}

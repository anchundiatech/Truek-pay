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

function detectar(): Proveedor | null {
  const w = window as VentanaConWallet;
  return w.phantom?.solana ?? w.solflare ?? w.backpack ?? w.solana ?? null;
}

const suscribir = () => () => {};

export const useExternalWallet = () =>
  useSyncExternalStore(
    suscribir,
    () => detectar() !== null,
    () => false,
  );

export async function connectExternalWallet() {
  const proveedor = detectar();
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

import { createHash } from "node:crypto";
import { PublicKey } from "@solana/web3.js";

/** Referencia fija de cada colecta: permite reconocer los pagos sin sesión. */
export const getCollectionReference = (collectionId: string) =>
  new PublicKey(
    createHash("sha256")
      .update(`truek-pay:collection:${collectionId}`)
      .digest(),
  ).toBase58();

/** Transfer request de Solana Pay en SOL (sin `spl-token`), sin monto: lo añade quien genera el QR. */
export function buildTransferUrl({
  destinatario,
  referencia,
  mensaje,
}: {
  destinatario: string;
  referencia: string;
  mensaje: string;
}): string {
  const parametros = [
    `reference=${referencia}`,
    `label=${encodeURIComponent("TRUEK PAY")}`,
    `message=${encodeURIComponent(mensaje)}`,
  ];
  return `solana:${destinatario}?${parametros.join("&")}`;
}

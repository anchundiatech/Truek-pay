import "server-only";
import type { ParsedTransactionWithMeta } from "@solana/web3.js";

export type Verificacion =
  | { ok: true; recibido: bigint; pagador: string }
  | { ok: false; motivo: string };

/**
 * Comprueba en la transacción ya ejecutada que el organizador recibió USDC.
 * Nada de lo que diga el navegador interviene.
 */
export function verifyContribution(
  tx: ParsedTransactionWithMeta,
  esperado: {
    organizador: string;
    usdcMint: string;
    referencia: string;
    minimo: bigint;
    /** Si se indica, la transacción debe haberla pagado esta wallet. */
    pagador?: string;
  },
): Verificacion {
  if (!tx.meta || tx.meta.err) {
    return { ok: false, motivo: "La transacción falló." };
  }
  const cuentas = tx.transaction.message.accountKeys;
  const pagador = cuentas[0].pubkey.toBase58();
  if (!cuentas.some((c) => c.pubkey.toBase58() === esperado.referencia)) {
    return { ok: false, motivo: "La transacción no pertenece a este aporte." };
  }
  if (pagador === esperado.organizador) {
    return { ok: false, motivo: "El organizador no puede aportarse a sí mismo." };
  }
  if (esperado.pagador && pagador !== esperado.pagador) {
    return { ok: false, motivo: "La transacción la pagó otra wallet." };
  }
  const getBalance = (lista: NonNullable<typeof tx.meta>["preTokenBalances"]) =>
    (lista ?? [])
      .filter(
        (b) =>
          b.mint === esperado.usdcMint && b.owner === esperado.organizador,
      )
      .reduce((total, b) => total + BigInt(b.uiTokenAmount.amount), BigInt(0));
  const recibido =
    getBalance(tx.meta.postTokenBalances) - getBalance(tx.meta.preTokenBalances);
  if (recibido <= BigInt(0)) {
    return { ok: false, motivo: "La wallet de la colecta no recibió USDC." };
  }
  if (recibido < esperado.minimo) {
    return { ok: false, motivo: "El importe recibido es menor al acordado." };
  }
  return { ok: true, recibido, pagador };
}

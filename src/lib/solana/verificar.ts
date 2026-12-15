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
    return { ok: false, motivo: "The transaction failed." };
  }
  const cuentas = tx.transaction.message.accountKeys;
  const pagador = cuentas[0].pubkey.toBase58();
  if (!cuentas.some((c) => c.pubkey.toBase58() === esperado.referencia)) {
    return { ok: false, motivo: "The transaction does not belong to this contribution." };
  }
  if (pagador === esperado.organizador) {
    return { ok: false, motivo: "The organizer cannot contribute to their own collection." };
  }
  if (esperado.pagador && pagador !== esperado.pagador) {
    return { ok: false, motivo: "Another wallet paid for the transaction." };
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
    return { ok: false, motivo: "The collection wallet did not receive USDC." };
  }
  if (recibido < esperado.minimo) {
    return { ok: false, motivo: "The amount received is lower than agreed." };
  }
  return { ok: true, recibido, pagador };
}

/**
 * Lamports que entraron a un pool (cuentas de SOL envuelto) en la transacción,
 * o `null` si no hubo cambio desde SOL.
 */
export function getSwappedLamports(tx: ParsedTransactionWithMeta): bigint | null {
  const antes = new Map(
    (tx.meta?.preTokenBalances ?? []).map((b) => [b.accountIndex, b.uiTokenAmount.amount]),
  );
  let mayor = BigInt(0);
  for (const b of tx.meta?.postTokenBalances ?? []) {
    if (b.mint !== "So11111111111111111111111111111111111111112") continue;
    const delta = BigInt(b.uiTokenAmount.amount) - BigInt(antes.get(b.accountIndex) ?? "0");
    if (delta > mayor) mayor = delta;
  }
  return mayor > BigInt(0) ? mayor : null;
}

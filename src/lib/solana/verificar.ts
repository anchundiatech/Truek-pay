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

/** Comprueba que el organizador recibió SOL en una transacción ya ejecutada. */
export function verifySolPayment(
  tx: ParsedTransactionWithMeta,
  esperado: { organizador: string; referencia: string },
): Verificacion {
  if (!tx.meta || tx.meta.err) {
    return { ok: false, motivo: "The transaction failed." };
  }
  const cuentas = tx.transaction.message.accountKeys.map((c) => c.pubkey.toBase58());
  const [pagador] = cuentas;
  const i = cuentas.indexOf(esperado.organizador);
  if (!cuentas.includes(esperado.referencia) || i <= 0) {
    return { ok: false, motivo: "The transaction does not belong to this contribution." };
  }
  const recibido = BigInt(tx.meta.postBalances[i] - tx.meta.preBalances[i]);
  if (recibido <= BigInt(0)) {
    return { ok: false, motivo: "The collection wallet did not receive SOL." };
  }
  return { ok: true, recibido, pagador };
}

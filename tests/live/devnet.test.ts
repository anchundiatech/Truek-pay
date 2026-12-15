// Transacciones reales en devnet: cambia SOL por USDC en el pool de Orca y
// envía USDC, y lo comprueba con la misma verificación que usa la app.
// PRUEBAS_EN_VIVO=1 DEVNET_KEYPAIR=ruta/a/wallet-de-devnet.json pnpm test tests/live/devnet
import { readFileSync } from "node:fs";
import {
  Connection,
  Keypair,
  VersionedTransaction,
  PublicKey,
  type TransactionInstruction,
} from "@solana/web3.js";
import { describe, expect, it } from "vitest";
import { USDC_OFICIAL } from "@/lib/server/config";
import { buildOrcaInstructions, quoteSell, readPool } from "@/lib/solana/orca";
import { buildUsdcInstructions, compileTransaction } from "@/lib/solana/transacciones";
import { getSwappedLamports, verifyContribution } from "@/lib/solana/verificar";

const ruta = process.env.DEVNET_KEYPAIR;

describe.skipIf(!process.env.PRUEBAS_EN_VIVO || !ruta)("devnet", () => {
  const rpc = new Connection("https://api.devnet.solana.com", "confirmed");
  const usdc = new PublicKey(USDC_OFICIAL.devnet);
  const cargar = () =>
    Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(ruta!, "utf8"))));

  async function send(payer: Keypair, instrucciones: TransactionInstruction[]) {
    const { transaccion, lastValidBlockHeight } = await compileTransaction(
      rpc,
      payer.publicKey,
      instrucciones,
    );
    const tx = VersionedTransaction.deserialize(Buffer.from(transaccion, "base64"));
    tx.sign([payer]);
    const firma = await rpc.sendRawTransaction(tx.serialize());
    const { value } = await rpc.confirmTransaction(
      { signature: firma, blockhash: tx.message.recentBlockhash, lastValidBlockHeight },
      "confirmed",
    );
    expect(value.err).toBeNull();
    console.log(`https://explorer.solana.com/tx/${firma}?cluster=devnet`);
    return (await rpc.getParsedTransaction(firma, {
      commitment: "confirmed",
      maxSupportedTransactionVersion: 0,
    }))!;
  }

  it("cambia SOL por USDC en la cuenta de destino y luego lo envía", async () => {
    const payer = cargar();
    const referencia = Keypair.generate().publicKey;
    const lamports = BigInt(100_000_000);
    const pool = await readPool(rpc, usdc.toBase58());
    const esperado = quoteSell(pool, lamports);
    const minimo = (esperado * BigInt(97)) / BigInt(100);
    // El USDC vuelve a la propia wallet para probar después el envío directo.
    const cambio = await send(
      payer,
      buildOrcaInstructions({
        pool,
        usuario: payer.publicKey,
        organizador: payer.publicKey,
        usdcMint: usdc,
        referencia,
        lamports,
        minimo,
      }),
    );
    expect(getSwappedLamports(cambio)).toBe(lamports);
    const saldo = (lista: typeof cambio.meta) =>
      (b: string) =>
        BigInt(
          (b === "pre" ? lista!.preTokenBalances : lista!.postTokenBalances)!.find(
            (t) => t.mint === usdc.toBase58() && t.owner === payer.publicKey.toBase58(),
          )?.uiTokenAmount.amount ?? "0",
        );
    const recibido = saldo(cambio.meta)("post") - saldo(cambio.meta)("pre");
    console.log(`estimado ${esperado} / recibido ${recibido} (millonésimas de USDC)`);
    expect(Number(recibido)).toBeCloseTo(Number(esperado), -4);

    const destino = Keypair.generate().publicKey;
    const ref2 = Keypair.generate().publicKey;
    const envio = await send(
      payer,
      buildUsdcInstructions({
        de: payer.publicKey,
        para: destino,
        mint: usdc,
        referencia: ref2,
        monto: BigInt(100_000),
      }),
    );
    expect(
      verifyContribution(envio, {
        organizador: destino.toBase58(),
        usdcMint: usdc.toBase58(),
        referencia: ref2.toBase58(),
        minimo: BigInt(100_000),
      }),
    ).toMatchObject({ ok: true, recibido: BigInt(100_000) });
  }, 180_000);
});

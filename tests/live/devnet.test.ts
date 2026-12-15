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
import { buildOrcaSwap } from "@/lib/solana/orca";
import {
  buildUsdcInstructions,
  compileTransaction,
  getAssociatedAccount,
} from "@/lib/solana/transacciones";
import { getSwappedLamports, verifyContribution } from "@/lib/solana/verificar";

const ruta = process.env.DEVNET_KEYPAIR;
const URL = "https://api.devnet.solana.com";

// Solo simula: no firma ni envía. DEVNET_PAYER es la dirección pública de una
// wallet de devnet con SOL.
const pagador = process.env.DEVNET_PAYER;
describe.skipIf(!process.env.PRUEBAS_EN_VIVO || !pagador)("devnet (simulado)", () => {
  it("el cambio de Orca deposita al menos el mínimo en la cuenta del organizador", async () => {
    const rpc = new Connection(URL, "confirmed");
    const usdc = new PublicKey(USDC_OFICIAL.devnet);
    const usuario = new PublicKey(pagador!);
    const organizador = Keypair.generate().publicKey;
    const swap = await buildOrcaSwap({
      rpcUrl: URL,
      usuario,
      organizador,
      usdcMint: usdc,
      referencia: Keypair.generate().publicKey,
      lamports: BigInt(20_000_000),
    });
    const { transaccion } = await compileTransaction(rpc, usuario, swap.instrucciones);
    const destino = getAssociatedAccount(organizador, usdc);
    const { value } = await rpc.simulateTransaction(
      VersionedTransaction.deserialize(Buffer.from(transaccion, "base64")),
      {
        sigVerify: false,
        accounts: { encoding: "base64", addresses: [destino.toBase58()] },
      },
    );
    expect(value.err).toBeNull();
    // Saldo en los bytes 64..72 de una cuenta de token.
    const recibido = Buffer.from(value.accounts![0]!.data[0], "base64").readBigUInt64LE(64);
    console.log(`estimado ${swap.estimado} mínimo ${swap.minimo} simulado ${recibido}`);
    expect(recibido >= swap.minimo).toBe(true);
  }, 120_000);
});

describe.skipIf(!process.env.PRUEBAS_EN_VIVO || !ruta)("devnet", () => {
  const rpc = new Connection(URL, "confirmed");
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

  it("cambia SOL por USDC para un organizador y envía USDC", async () => {
    const payer = cargar();
    const referencia = Keypair.generate().publicKey;
    const lamports = BigInt(20_000_000);
    // El USDC va a una cuenta nueva, como la de un organizador.
    const organizador = Keypair.generate().publicKey;
    const swap = await buildOrcaSwap({
      rpcUrl: URL,
      usuario: payer.publicKey,
      organizador,
      usdcMint: usdc,
      referencia,
      lamports,
    });
    const cambio = await send(payer, swap.instrucciones);
    expect(
      verifyContribution(cambio, {
        organizador: organizador.toBase58(),
        usdcMint: usdc.toBase58(),
        referencia: referencia.toBase58(),
        minimo: swap.minimo,
      }),
    ).toMatchObject({ ok: true });
    expect(getSwappedLamports(cambio)).toBe(lamports);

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

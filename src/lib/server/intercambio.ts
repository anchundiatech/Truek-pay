import "server-only";
import {
  Connection,
  PublicKey,
  type TransactionInstruction,
} from "@solana/web3.js";
import { getSolPrice } from "@/lib/coingecko";
import { getMarkets, prepareSwap } from "@/lib/jupiter";
import { fromUnits, toLamports } from "@/lib/montos";
import {
  buildOrcaInstructions,
  lamportsFor,
  quoteSell,
  readPool,
} from "@/lib/solana/orca";
import { buildSwapInstructions, getAssociatedAccount } from "@/lib/solana/transacciones";
import { getConfig } from "./config";
import { ErrorApi } from "./errores";

export interface Intercambio {
  instrucciones: TransactionInstruction[];
  tablas: Record<string, string[]>;
  outAmount: bigint;
  minOutAmount: bigint;
  mercados: string[];
}

const getRpc = () => new Connection(getConfig().rpcUrl, "confirmed");

/** USDC por SOL ahora en esta red (en devnet, el precio del pool de prueba). */
export async function getSwapRate(): Promise<number> {
  const { esMainnet, usdcMint } = getConfig();
  if (esMainnet) return (await getSolPrice()).precio;
  return (await readPool(getRpc(), usdcMint)).rate;
}

/** SOL (lamports) que hay que cambiar para que lleguen `usdc` millonésimas. */
export async function getLamportsFor(usdc: bigint): Promise<bigint> {
  const { esMainnet, usdcMint } = getConfig();
  // Un 1 % de margen para que el monto llegue aunque el precio se mueva algo.
  const conMargen = (usdc * BigInt(101)) / BigInt(100);
  if (esMainnet) return toLamports(conMargen, (await getSolPrice()).precio);
  const lamports = lamportsFor(await readPool(getRpc(), usdcMint), conMargen);
  if (lamports === null) {
    throw new ErrorApi(409, "The devnet test pool is too small for this amount. Pay with USDC.");
  }
  return lamports;
}

/**
 * Prepara un cambio SOL -> USDC con destino en la cuenta del organizador: Jupiter
 * en mainnet y el pool de prueba de Orca en devnet.
 */
export async function buildSolSwap({
  usuario,
  organizador,
  referencia,
  lamports,
  estimado,
  excluir = [],
}: {
  usuario: PublicKey;
  organizador: PublicKey;
  referencia: PublicKey;
  lamports: bigint;
  /** Valor según CoinGecko, en millonésimas de dólar. */
  estimado: number;
  excluir?: string[];
}): Promise<Intercambio> {
  const { esMainnet, usdcMint: mint } = getConfig();
  const usdcMint = new PublicKey(mint);

  if (!esMainnet) {
    const rpc = getRpc();
    let pool;
    try {
      pool = await readPool(rpc, mint);
    } catch {
      throw new ErrorApi(503, "The devnet swap pool is not available. Pay with USDC.");
    }
    const outAmount = quoteSell(pool, lamports);
    const { value } = await rpc.getTokenAccountBalance(pool.vaultUsdc);
    // El pool es pequeño: un cambio grande movería mucho el precio.
    if (outAmount < BigInt(10_000) || outAmount > BigInt(value.amount) / BigInt(4)) {
      throw new ErrorApi(
        409,
        `The devnet test pool can only swap between 0.01 and ${fromUnits(BigInt(value.amount) / BigInt(4))} USDC at once.`,
      );
    }
    const minOutAmount = (outAmount * BigInt(97)) / BigInt(100);
    return {
      outAmount,
      minOutAmount,
      tablas: {},
      mercados: ["Orca (devnet)"],
      instrucciones: buildOrcaInstructions({
        pool,
        usuario,
        organizador,
        usdcMint,
        referencia,
        lamports,
        minimo: minOutAmount,
      }),
    };
  }

  const swap = await prepareSwap({
    lamports,
    usdcMint: mint,
    usuario: usuario.toBase58(),
    cuentaDestino: getAssociatedAccount(organizador, usdcMint).toBase58(),
    excluir,
  });
  // Si el cambio rinde mucho menos que la referencia, no se ofrece.
  if (Number(swap.otherAmountThreshold) < estimado * 0.95) {
    throw new ErrorApi(409, "The quote is too far from the reference price. Try again later.");
  }
  return {
    outAmount: BigInt(swap.outAmount),
    minOutAmount: BigInt(swap.otherAmountThreshold),
    tablas: swap.addressesByLookupTableAddress ?? {},
    mercados: getMarkets(swap),
    instrucciones: buildSwapInstructions({
      swap,
      usuario,
      organizador,
      usdcMint,
      referencia,
    }),
  };
}

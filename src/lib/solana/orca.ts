import "server-only";
import { createHash } from "node:crypto";
import {
  PublicKey,
  SystemProgram,
  TransactionInstruction,
  type Connection,
} from "@solana/web3.js";
import { ATA_PROGRAM, getAssociatedAccount, TOKEN_PROGRAM } from "./transacciones";

// Intercambio SOL -> USDC en devnet, donde Jupiter no opera. Usa un pool de
// prueba de Orca Whirlpools con el USDC de Circle. Su precio no sigue al del
// mercado y su liquidez es pequeña, pero el intercambio es real.
export const ORCA_PROGRAM = new PublicKey("whirLbMiicVdio4qvUfM5KAg6Ct8VwpYzGff3uctyCc");
export const DEVNET_POOL = new PublicKey("5GPCnpWwoDayCP5FVCJT1cS7dePufC5FrjPTVvPoUYnm");
const WSOL = new PublicKey("So11111111111111111111111111111111111111112");
/** Límite inferior del programa: al vender SOL el precio baja. */
const MIN_SQRT_PRICE = BigInt("4295048016");
const TICKS_POR_ARRAY = 88;

export interface Pool {
  tickSpacing: number;
  /** Comisión en millonésimas. */
  feeRate: number;
  tick: number;
  liquidity: number;
  /** Raíz del precio, en unidades base (USDC por lamport). */
  sqrtPrice: number;
  /** USDC por SOL. */
  rate: number;
  vaultSol: PublicKey;
  vaultUsdc: PublicKey;
}

/** Lee la cuenta del Whirlpool (posiciones fijas del programa). */
export function parsePool(datos: Buffer, usdcMint: string): Pool {
  const key = (i: number) => new PublicKey(datos.subarray(i, i + 32));
  if (!key(101).equals(WSOL) || key(181).toBase58() !== usdcMint) {
    throw new Error("The pool does not trade SOL for this USDC.");
  }
  const u128 = (i: number) =>
    datos.readBigUInt64LE(i) + (datos.readBigUInt64LE(i + 8) << BigInt(64));
  const sqrtPrice = Number(u128(65)) / 2 ** 64;
  return {
    tickSpacing: datos.readUInt16LE(41),
    feeRate: datos.readUInt16LE(45),
    tick: datos.readInt32LE(81),
    liquidity: Number(u128(49)),
    sqrtPrice,
    // De lamports por millonésima a USDC por SOL: factor 1000.
    rate: sqrtPrice ** 2 * 1000,
    vaultSol: key(133),
    vaultUsdc: key(213),
  };
}

/**
 * USDC (millonésimas) que rinden `lamports`, contando la comisión y cuánto
 * mueve el precio el propio cambio. Exacto mientras no cambie la liquidez.
 */
export function quoteSell(pool: Pool, lamports: bigint): bigint {
  const entra = Number(lamports) * (1 - pool.feeRate / 1e6);
  const despues = 1 / (1 / pool.sqrtPrice + entra / pool.liquidity);
  return BigInt(Math.floor(pool.liquidity * (pool.sqrtPrice - despues)));
}

/** Lamports necesarios para recibir `usdc` (millonésimas); `null` si no alcanza. */
export function lamportsFor(pool: Pool, usdc: bigint): bigint | null {
  const despues = pool.sqrtPrice - Number(usdc) / pool.liquidity;
  if (despues <= 0) return null;
  const entra = pool.liquidity * (1 / despues - 1 / pool.sqrtPrice);
  return BigInt(Math.ceil(entra / (1 - pool.feeRate / 1e6)));
}

export async function readPool(rpc: Connection, usdcMint: string): Promise<Pool> {
  const cuenta = await rpc.getAccountInfo(DEVNET_POOL);
  if (!cuenta || !cuenta.owner.equals(ORCA_PROGRAM)) {
    throw new Error("The devnet test pool is not available.");
  }
  return parsePool(cuenta.data, usdcMint);
}

const pda = (...semillas: Buffer[]) =>
  PublicKey.findProgramAddressSync(semillas, ORCA_PROGRAM)[0];

const meta = (pubkey: PublicKey, isWritable = true, isSigner = false) => ({
  pubkey,
  isSigner,
  isWritable,
});

const createAta = (pagador: PublicKey, duenio: PublicKey, mint: PublicKey) =>
  new TransactionInstruction({
    programId: ATA_PROGRAM,
    keys: [
      meta(pagador, true, true),
      meta(getAssociatedAccount(duenio, mint)),
      meta(duenio, false),
      meta(mint, false),
      meta(SystemProgram.programId, false),
      meta(TOKEN_PROGRAM, false),
    ],
    data: Buffer.from([1]), // CreateIdempotent
  });

/**
 * Envuelve `lamports`, los cambia en el pool y deposita el USDC directamente en
 * la cuenta del organizador. Falla entera si rinde menos que `minimo`.
 */
export function buildOrcaInstructions({
  pool,
  usuario,
  organizador,
  usdcMint,
  referencia,
  lamports,
  minimo,
}: {
  pool: Pool;
  usuario: PublicKey;
  organizador: PublicKey;
  usdcMint: PublicKey;
  referencia: PublicKey;
  lamports: bigint;
  minimo: bigint;
}): TransactionInstruction[] {
  const envoltorio = getAssociatedAccount(usuario, WSOL);
  const salto = pool.tickSpacing * TICKS_POR_ARRAY;
  const inicio = Math.floor(pool.tick / salto) * salto;
  const tickArrays = [0, 1, 2].map((i) =>
    pda(
      Buffer.from("tick_array"),
      DEVNET_POOL.toBuffer(),
      Buffer.from(String(inicio - i * salto)),
    ),
  );

  const datos = Buffer.alloc(42);
  createHash("sha256").update("global:swap").digest().copy(datos, 0, 0, 8);
  datos.writeBigUInt64LE(lamports, 8);
  datos.writeBigUInt64LE(minimo, 16);
  datos.writeBigUInt64LE(MIN_SQRT_PRICE, 24); // u128: la mitad alta queda en 0
  datos[40] = 1; // el importe es el de entrada
  datos[41] = 1; // de A (SOL) a B (USDC)

  return [
    createAta(usuario, usuario, WSOL),
    SystemProgram.transfer({ fromPubkey: usuario, toPubkey: envoltorio, lamports }),
    new TransactionInstruction({
      programId: TOKEN_PROGRAM,
      keys: [meta(envoltorio)],
      data: Buffer.from([17]), // SyncNative
    }),
    createAta(usuario, organizador, usdcMint),
    new TransactionInstruction({
      programId: ORCA_PROGRAM,
      keys: [
        meta(TOKEN_PROGRAM, false),
        meta(usuario, false, true),
        meta(DEVNET_POOL),
        meta(envoltorio),
        meta(pool.vaultSol),
        meta(getAssociatedAccount(organizador, usdcMint)),
        meta(pool.vaultUsdc),
        ...tickArrays.map((t) => meta(t)),
        meta(pda(Buffer.from("oracle"), DEVNET_POOL.toBuffer())),
      ],
      data: datos,
    }),
    new TransactionInstruction({
      programId: TOKEN_PROGRAM,
      keys: [meta(envoltorio), meta(usuario), meta(usuario, false, true)],
      data: Buffer.from([9]), // CloseAccount: devuelve la renta
    }),
    // Transferencia de 0 SOL a sí mismo, solo para llevar la referencia.
    new TransactionInstruction({
      programId: SystemProgram.programId,
      keys: [meta(usuario, true, true), meta(usuario), meta(referencia, false)],
      data: SystemProgram.transfer({ fromPubkey: usuario, toPubkey: usuario, lamports: 0 }).data,
    }),
  ];
}

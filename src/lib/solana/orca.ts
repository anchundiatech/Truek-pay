import "server-only";
import {
  setNativeMintWrappingStrategy,
  swapInstructions,
} from "@orca-so/whirlpools";
import {
  address,
  createNoopSigner,
  createSolanaRpc,
  type Instruction,
} from "@solana/kit";
import { PublicKey, SystemProgram, TransactionInstruction } from "@solana/web3.js";
import { ATA_PROGRAM, getAssociatedAccount, TOKEN_PROGRAM } from "./transacciones";

// Intercambio SOL -> USDC en devnet, donde Jupiter no opera, con el SDK oficial
// de Orca: https://dev.orca.so/SDKs/Trade
// Usa un pool de prueba con el USDC de Circle. Su precio no sigue al del mercado
// y su liquidez es pequeña, pero el intercambio es real.
export const DEVNET_POOL = address("5GPCnpWwoDayCP5FVCJT1cS7dePufC5FrjPTVvPoUYnm");
const WSOL = address("So11111111111111111111111111111111111111112");
const SLIPPAGE_BPS = 300;
/** Monto de referencia para leer el precio sin moverlo. */
const MUESTRA = BigInt(1_000_000); // 0.001 SOL

// Por defecto el SDK envuelve el SOL en una cuenta con clave temporal, que
// tendría que firmar. Con la cuenta asociada solo firma la wallet de quien paga.
setNativeMintWrappingStrategy("ata");

// El programa de Orca tiene la misma dirección en devnet y mainnet, así que el
// despliegue por defecto del SDK sirve para operar con un pool concreto.
// Genérica para que el tipo de la cotización dependa de si se fija la entrada
// o la salida.
function quote<T extends Parameters<typeof swapInstructions>[1]>(
  rpcUrl: string,
  params: T,
  owner: string,
) {
  return swapInstructions(createSolanaRpc(rpcUrl), params, DEVNET_POOL, {
    slippageToleranceBps: SLIPPAGE_BPS,
    // Sin clave privada: el servidor solo arma la transacción.
    signer: createNoopSigner(address(owner)),
  });
}

/** USDC por SOL en el pool ahora. */
export async function getOrcaRate(rpcUrl: string): Promise<number> {
  const { quote: q } = await quote(rpcUrl, { mint: WSOL, inputAmount: MUESTRA }, DEVNET_POOL);
  // millonésimas de USDC por lamport -> USDC por SOL
  return (Number(q.tokenEstOut) / Number(MUESTRA)) * 1000;
}

/** Lamports necesarios para recibir `usdc` millonésimas. */
export async function getOrcaLamportsFor(
  rpcUrl: string,
  usdcMint: string,
  usdc: bigint,
): Promise<bigint> {
  const { quote: q } = await quote(
    rpcUrl,
    { mint: address(usdcMint), outputAmount: usdc },
    DEVNET_POOL,
  );
  return q.tokenEstIn;
}

/** Instrucción de `@solana/kit` al formato de web3.js, que usa el resto de la app. */
export function toWeb3Instruction(i: Instruction): TransactionInstruction {
  return new TransactionInstruction({
    programId: new PublicKey(i.programAddress),
    keys: (i.accounts ?? []).map((c) => ({
      pubkey: new PublicKey(c.address),
      // AccountRole: el bit 1 indica firma y el bit 0 escritura.
      isSigner: (c.role & 2) !== 0,
      isWritable: (c.role & 1) !== 0,
    })),
    data: Buffer.from(i.data ?? []),
  });
}

/**
 * El SDK deposita el resultado en la cuenta de quien paga. Aquí se cambia por la
 * del organizador, que se crea si no existe, para que reciba todo el USDC.
 */
export function payToOrganizer(
  instrucciones: TransactionInstruction[],
  usuario: PublicKey,
  organizador: PublicKey,
  usdcMint: PublicKey,
): TransactionInstruction[] {
  const origen = getAssociatedAccount(usuario, usdcMint);
  const destino = getAssociatedAccount(organizador, usdcMint);
  // Quien paga no necesita cuenta de USDC: se descarta su creación.
  const utiles = instrucciones.filter(
    (i) => !(i.programId.equals(ATA_PROGRAM) && i.keys[1].pubkey.equals(origen)),
  );
  const cambio = utiles.findIndex(
    (i) => !i.programId.equals(ATA_PROGRAM) && i.keys.some((c) => c.pubkey.equals(origen)),
  );
  if (cambio < 0) throw new Error("The pool does not pay out this USDC.");
  for (const c of utiles[cambio].keys) {
    if (c.pubkey.equals(origen)) c.pubkey = destino;
  }
  const crearDestino = new TransactionInstruction({
    programId: ATA_PROGRAM,
    keys: [
      { pubkey: usuario, isSigner: true, isWritable: true },
      { pubkey: destino, isSigner: false, isWritable: true },
      { pubkey: organizador, isSigner: false, isWritable: false },
      { pubkey: usdcMint, isSigner: false, isWritable: false },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
      { pubkey: TOKEN_PROGRAM, isSigner: false, isWritable: false },
    ],
    data: Buffer.from([1]), // CreateIdempotent
  });
  return [...utiles.slice(0, cambio), crearDestino, ...utiles.slice(cambio)];
}

/**
 * Cambia `lamports` por USDC y lo deposita en la cuenta del organizador. La
 * transacción falla entera si rinde menos que `minimo`.
 */
export async function buildOrcaSwap({
  rpcUrl,
  usuario,
  organizador,
  usdcMint,
  referencia,
  lamports,
}: {
  rpcUrl: string;
  usuario: PublicKey;
  organizador: PublicKey;
  usdcMint: PublicKey;
  referencia: PublicKey;
  lamports: bigint;
}) {
  const { instructions, quote: q } = await quote(
    rpcUrl,
    { mint: WSOL, inputAmount: lamports },
    usuario.toBase58(),
  );
  const instrucciones = payToOrganizer(
    instructions.map(toWeb3Instruction),
    usuario,
    organizador,
    usdcMint,
  );
  // Transferencia de 0 SOL a sí mismo, solo para llevar la referencia.
  const marca = SystemProgram.transfer({ fromPubkey: usuario, toPubkey: usuario, lamports: 0 });
  marca.keys.push({ pubkey: referencia, isSigner: false, isWritable: false });
  return {
    instrucciones: [...instrucciones, marca],
    estimado: q.tokenEstOut,
    minimo: q.tokenMinOut,
  };
}

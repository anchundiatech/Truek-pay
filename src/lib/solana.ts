import {
  Connection,
  PublicKey,
  SystemProgram,
  Transaction,
  TransactionInstruction,
} from "@solana/web3.js";

export const RPC_POR_DEFECTO = "https://api.devnet.solana.com";

/** USDC de prueba emitido por Circle en devnet. */
export const USDC_MINT = new PublicKey(
  "4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU",
);
export const USDC_DECIMALES = 6;

const TOKEN_PROGRAM = new PublicKey(
  "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA",
);
const ATA_PROGRAM = new PublicKey(
  "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL",
);

export interface Aporte {
  firma: string;
  de: string;
  /** En unidades base de USDC (6 decimales). */
  monto: number;
  /** Segundos desde epoch. */
  fecha: number | null;
}

export function esDireccionDeWallet(valor: string): boolean {
  try {
    return PublicKey.isOnCurve(new PublicKey(valor).toBytes());
  } catch {
    return false;
  }
}

/** Convierte "12.5" en 12500000. Devuelve null si no es un monto válido. */
export function aUnidades(texto: string): number | null {
  const limpio = texto.trim();
  if (!/^\d+(\.\d{1,6})?$/.test(limpio)) return null;
  const [entero, decimal = ""] = limpio.split(".");
  const unidades =
    Number(entero) * 10 ** USDC_DECIMALES +
    Number(decimal.padEnd(USDC_DECIMALES, "0"));
  return Number.isSafeInteger(unidades) && unidades > 0 ? unidades : null;
}

function cuentaAsociada(duenio: PublicKey): PublicKey {
  return PublicKey.findProgramAddressSync(
    [duenio.toBuffer(), TOKEN_PROGRAM.toBuffer(), USDC_MINT.toBuffer()],
    ATA_PROGRAM,
  )[0];
}

/**
 * Transferencia de USDC al organizador. La `referencia` se añade como cuenta de
 * solo lectura: así los aportes de una colecta se pueden buscar en la cadena.
 */
export async function crearTransaccionDeAporte(
  conexion: Connection,
  {
    de,
    para,
    referencia,
    monto,
  }: { de: PublicKey; para: PublicKey; referencia: PublicKey; monto: number },
) {
  const origen = cuentaAsociada(de);
  const destino = cuentaAsociada(para);
  const lectura = (pubkey: PublicKey) => ({
    pubkey,
    isSigner: false,
    isWritable: false,
  });
  const escritura = (pubkey: PublicKey) => ({
    pubkey,
    isSigner: false,
    isWritable: true,
  });

  // Crea la cuenta de USDC del organizador si todavía no existe.
  const crearDestino = new TransactionInstruction({
    programId: ATA_PROGRAM,
    keys: [
      { pubkey: de, isSigner: true, isWritable: true },
      escritura(destino),
      lectura(para),
      lectura(USDC_MINT),
      lectura(SystemProgram.programId),
      lectura(TOKEN_PROGRAM),
    ],
    data: Buffer.from([1]), // CreateIdempotent
  });

  const datos = new Uint8Array(10);
  const vista = new DataView(datos.buffer);
  vista.setUint8(0, 12); // TransferChecked
  vista.setBigUint64(1, BigInt(monto), true);
  vista.setUint8(9, USDC_DECIMALES);

  const transferir = new TransactionInstruction({
    programId: TOKEN_PROGRAM,
    keys: [
      escritura(origen),
      lectura(USDC_MINT),
      escritura(destino),
      { pubkey: de, isSigner: true, isWritable: false },
      lectura(referencia),
    ],
    data: Buffer.from(datos),
  });

  const { blockhash, lastValidBlockHeight } =
    await conexion.getLatestBlockhash("confirmed");
  const transaccion = new Transaction({
    feePayer: de,
    blockhash,
    lastValidBlockHeight,
  }).add(crearDestino, transferir);

  return { transaccion, blockhash, lastValidBlockHeight };
}

// Las transacciones confirmadas no cambian, así que se leen una sola vez.
const cache = new Map<string, Aporte | null>();

async function leerAporte(
  conexion: Connection,
  firma: string,
  organizador: string,
): Promise<Aporte | null> {
  const clave = `${conexion.rpcEndpoint}|${organizador}|${firma}`;
  const guardado = cache.get(clave);
  if (guardado !== undefined) return guardado;

  const tx = await conexion.getParsedTransaction(firma, {
    commitment: "confirmed",
    maxSupportedTransactionVersion: 0,
  });
  if (!tx?.meta) {
    throw new Error("El RPC no devolvió una de las transacciones.");
  }

  // Solo cuenta lo que el saldo de USDC del organizador subió de verdad.
  const saldo = (lista: typeof tx.meta.preTokenBalances) =>
    (lista ?? [])
      .filter(
        (b) => b.mint === USDC_MINT.toBase58() && b.owner === organizador,
      )
      .reduce((total, b) => total + Number(b.uiTokenAmount.amount), 0);
  const monto =
    saldo(tx.meta.postTokenBalances) - saldo(tx.meta.preTokenBalances);

  const aporte =
    monto > 0
      ? {
          firma,
          de: tx.transaction.message.accountKeys[0].pubkey.toBase58(),
          monto,
          fecha: tx.blockTime ?? null,
        }
      : null;
  cache.set(clave, aporte);
  return aporte;
}

export async function obtenerAportes(
  conexion: Connection,
  referencia: string,
  organizador: string,
): Promise<Aporte[]> {
  const firmas: string[] = [];
  let before: string | undefined;
  for (;;) {
    const pagina = await conexion.getSignaturesForAddress(
      new PublicKey(referencia),
      { before, limit: 1000 },
      "confirmed",
    );
    firmas.push(...pagina.filter((f) => !f.err).map((f) => f.signature));
    if (pagina.length < 1000) break;
    before = pagina[pagina.length - 1].signature;
  }

  const aportes: Aporte[] = [];
  // En tandas pequeñas para no chocar con el límite del RPC público.
  for (let i = 0; i < firmas.length; i += 4) {
    const tanda = await Promise.all(
      firmas
        .slice(i, i + 4)
        .map((firma) => leerAporte(conexion, firma, organizador)),
    );
    aportes.push(...tanda.filter((a) => a !== null));
  }
  return aportes;
}

export async function obtenerSaldos(conexion: Connection, direccion: string) {
  const duenio = new PublicKey(direccion);
  const [lamports, cuentas] = await Promise.all([
    conexion.getBalance(duenio, "confirmed"),
    conexion.getParsedTokenAccountsByOwner(
      duenio,
      { mint: USDC_MINT },
      "confirmed",
    ),
  ]);
  const usdc = cuentas.value.reduce(
    (total, c) =>
      total + Number(c.account.data.parsed.info.tokenAmount.amount),
    0,
  );
  return { sol: lamports / 1e9, usdc };
}

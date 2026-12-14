import "server-only";
import {
  AddressLookupTableAccount,
  ComputeBudgetProgram,
  PublicKey,
  SystemProgram,
  TransactionInstruction,
  TransactionMessage,
  VersionedTransaction,
  type Connection,
} from "@solana/web3.js";
import type { InstruccionJupiter, SwapJupiter } from "@/lib/jupiter";
import { ErrorApi } from "@/lib/server/errores";

export const TOKEN_PROGRAM = new PublicKey(
  "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA",
);
export const ATA_PROGRAM = new PublicKey(
  "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL",
);
export const JUPITER_PROGRAM = new PublicKey(
  "JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4",
);
const WSOL = new PublicKey("So11111111111111111111111111111111111111112");

export function getAssociatedAccount(
  duenio: PublicKey,
  mint: PublicKey,
): PublicKey {
  return PublicKey.findProgramAddressSync(
    [duenio.toBuffer(), TOKEN_PROGRAM.toBuffer(), mint.toBuffer()],
    ATA_PROGRAM,
  )[0];
}

const readonlyKey = (pubkey: PublicKey) => ({
  pubkey,
  isSigner: false,
  isWritable: false,
});
const writableKey = (pubkey: PublicKey) => ({
  pubkey,
  isSigner: false,
  isWritable: true,
});

/** Crea la cuenta de USDC del organizador si todavía no existe. */
function createAccount(pagador: PublicKey, duenio: PublicKey, mint: PublicKey) {
  return new TransactionInstruction({
    programId: ATA_PROGRAM,
    keys: [
      { pubkey: pagador, isSigner: true, isWritable: true },
      writableKey(getAssociatedAccount(duenio, mint)),
      readonlyKey(duenio),
      readonlyKey(mint),
      readonlyKey(SystemProgram.programId),
      readonlyKey(TOKEN_PROGRAM),
    ],
    data: Buffer.from([1]), // CreateIdempotent
  });
}

export function buildUsdcInstructions({
  de,
  para,
  mint,
  referencia,
  monto,
}: {
  de: PublicKey;
  para: PublicKey;
  mint: PublicKey;
  referencia: PublicKey;
  monto: bigint;
}): TransactionInstruction[] {
  const datos = Buffer.alloc(10);
  datos[0] = 12; // TransferChecked
  datos.writeBigUInt64LE(monto, 1);
  datos[9] = 6;
  return [
    createAccount(de, para, mint),
    new TransactionInstruction({
      programId: TOKEN_PROGRAM,
      keys: [
        writableKey(getAssociatedAccount(de, mint)),
        readonlyKey(mint),
        writableKey(getAssociatedAccount(para, mint)),
        { pubkey: de, isSigner: true, isWritable: false },
        readonlyKey(referencia),
      ],
      data: datos,
    }),
  ];
}

const toInstruction = (i: InstruccionJupiter) =>
  new TransactionInstruction({
    programId: new PublicKey(i.programId),
    keys: i.accounts.map((c) => ({
      pubkey: new PublicKey(c.pubkey),
      isSigner: c.isSigner,
      isWritable: c.isWritable,
    })),
    data: Buffer.from(i.data, "base64"),
  });

/**
 * Lo que devuelve Jupiter se firma con la wallet del usuario, así que solo se
 * admite lo que un cambio SOL -> USDC necesita. Cualquier otra cosa se rechaza.
 */
export function buildSwapInstructions({
  swap,
  usuario,
  organizador,
  usdcMint,
  referencia,
}: {
  swap: SwapJupiter;
  usuario: PublicKey;
  organizador: PublicKey;
  usdcMint: PublicKey;
  referencia: PublicKey;
}): TransactionInstruction[] {
  const reject = (motivo: string): never => {
    throw new ErrorApi(502, `El cambio propuesto no es seguro (${motivo}).`);
  };
  if (swap.otherInstructions.length > 0 || swap.tipInstruction) {
    reject("instrucciones adicionales");
  }
  const envoltorio = getAssociatedAccount(usuario, WSOL);
  const destino = getAssociatedAccount(organizador, usdcMint);
  const todas = [
    ...swap.setupInstructions,
    swap.swapInstruction,
    ...(swap.cleanupInstruction ? [swap.cleanupInstruction] : []),
  ].map(toInstruction);
  const presupuesto = swap.computeBudgetInstructions.map(toInstruction);

  if (presupuesto.some((i) => !i.programId.equals(ComputeBudgetProgram.programId))) {
    reject("presupuesto de cómputo");
  }
  for (const i of [...presupuesto, ...todas]) {
    if (i.keys.some((c) => c.isSigner && !c.pubkey.equals(usuario))) {
      reject("firmante desconocido");
    }
  }
  for (const i of todas) {
    if (i.programId.equals(ATA_PROGRAM)) continue;
    if (i.programId.equals(SystemProgram.programId)) {
      // Solo se mueve SOL hacia la cuenta temporal del propio usuario.
      const esTransferencia =
        i.data.length === 12 && i.data.readUInt32LE(0) === 2;
      if (
        !esTransferencia ||
        !i.keys[0].pubkey.equals(usuario) ||
        !i.keys[1].pubkey.equals(envoltorio)
      ) {
        reject("movimiento de SOL");
      }
    } else if (i.programId.equals(TOKEN_PROGRAM)) {
      const sincronizar =
        i.data[0] === 17 && i.keys[0].pubkey.equals(envoltorio);
      const cerrar =
        i.data[0] === 9 &&
        i.keys[0].pubkey.equals(envoltorio) &&
        i.keys[1].pubkey.equals(usuario);
      if (!sincronizar && !cerrar) reject("operación de token");
    } else if (!i.programId.equals(JUPITER_PROGRAM)) {
      reject("programa desconocido");
    }
  }
  const cambio = toInstruction(swap.swapInstruction);
  if (!cambio.programId.equals(JUPITER_PROGRAM)) reject("programa de cambio");
  if (!cambio.keys.some((c) => c.pubkey.equals(destino))) {
    reject("el destino no es la colecta");
  }

  return [
    ...presupuesto,
    createAccount(usuario, organizador, usdcMint),
    ...todas,
    // Transferencia de 0 SOL a sí mismo, solo para llevar la referencia.
    new TransactionInstruction({
      programId: SystemProgram.programId,
      keys: [
        { pubkey: usuario, isSigner: true, isWritable: true },
        writableKey(usuario),
        readonlyKey(referencia),
      ],
      data: SystemProgram.transfer({
        fromPubkey: usuario,
        toPubkey: usuario,
        lamports: 0,
      }).data,
    }),
  ];
}

export async function compileTransaction(
  conexion: Connection,
  pagador: PublicKey,
  instrucciones: TransactionInstruction[],
  tablas: Record<string, string[]> = {},
) {
  const { blockhash, lastValidBlockHeight } =
    await conexion.getLatestBlockhash("confirmed");
  const cuentas = Object.entries(tablas).map(
    ([clave, direcciones]) =>
      new AddressLookupTableAccount({
        key: new PublicKey(clave),
        state: {
          deactivationSlot: BigInt("18446744073709551615"),
          lastExtendedSlot: 0,
          lastExtendedSlotStartIndex: 0,
          addresses: direcciones.map((d) => new PublicKey(d)),
        },
      }),
  );
  const mensaje = new TransactionMessage({
    payerKey: pagador,
    recentBlockhash: blockhash,
    instructions: instrucciones,
  }).compileToV0Message(cuentas);
  return {
    transaccion: Buffer.from(
      new VersionedTransaction(mensaje).serialize(),
    ).toString("base64"),
    lastValidBlockHeight,
  };
}

import {
  SystemProgram,
  type ParsedTransactionWithMeta,
  type PublicKey,
} from "@solana/web3.js";
import type { SwapJupiter } from "@/lib/jupiter";
import {
  getAssociatedAccount,
  JUPITER_PROGRAM,
  TOKEN_PROGRAM,
} from "@/lib/solana/transacciones";
import { PublicKey as Clave } from "@solana/web3.js";

export const WSOL = new Clave("So11111111111111111111111111111111111111112");

export function buildTestTx({
  cuentas,
  organizador,
  mint,
  antes,
  despues,
  error = null,
}: {
  cuentas: PublicKey[];
  organizador: PublicKey;
  mint: string;
  antes: number;
  despues: number;
  error?: unknown;
}) {
  const buildBalances = (monto: number) => [
    {
      accountIndex: 1,
      mint,
      owner: organizador.toBase58(),
      uiTokenAmount: { amount: String(monto), decimals: 6 },
    },
  ];
  return {
    meta: {
      err: error,
      preTokenBalances: buildBalances(antes),
      postTokenBalances: buildBalances(despues),
    },
    transaction: {
      message: { accountKeys: cuentas.map((pubkey) => ({ pubkey })) },
    },
  } as unknown as ParsedTransactionWithMeta;
}

/** Con la misma forma que devuelve GET /swap/v2/build. */
export function buildTestSwap(
  usuario: PublicKey,
  organizador: PublicKey,
  usdcMint: PublicKey,
  lamports = BigInt(100_000_000),
): SwapJupiter {
  const buildAccount = (p: PublicKey, isSigner = false) => ({
    pubkey: p.toBase58(),
    isSigner,
    isWritable: true,
  });
  const envoltorio = getAssociatedAccount(usuario, WSOL);
  const transferencia = SystemProgram.transfer({
    fromPubkey: usuario,
    toPubkey: envoltorio,
    lamports,
  });
  const toBase64 = (d: number[] | Buffer) => Buffer.from(d).toString("base64");
  return {
    inputMint: WSOL.toBase58(),
    outputMint: usdcMint.toBase58(),
    inAmount: lamports.toString(),
    outAmount: "10000000",
    otherAmountThreshold: "9950000",
    computeBudgetInstructions: [],
    setupInstructions: [
      {
        programId: TOKEN_PROGRAM.toBase58(),
        accounts: [buildAccount(envoltorio)],
        data: toBase64([17]),
      },
      {
        programId: SystemProgram.programId.toBase58(),
        accounts: [buildAccount(usuario, true), buildAccount(envoltorio)],
        data: toBase64(transferencia.data),
      },
    ],
    swapInstruction: {
      programId: JUPITER_PROGRAM.toBase58(),
      accounts: [
        buildAccount(usuario, true),
        buildAccount(envoltorio),
        buildAccount(getAssociatedAccount(organizador, usdcMint)),
      ],
      data: toBase64([1, 2, 3]),
    },
    cleanupInstruction: {
      programId: TOKEN_PROGRAM.toBase58(),
      accounts: [buildAccount(envoltorio), buildAccount(usuario), buildAccount(usuario, true)],
      data: toBase64([9]),
    },
    otherInstructions: [],
  };
}

/** Envío de SOL ya ejecutado: la segunda cuenta es la que recibe. */
export function buildTestSolTx(cuentas: PublicKey[], lamports: number) {
  return {
    meta: { err: null, preBalances: [lamports * 2, 0, 0], postBalances: [lamports, lamports, 0] },
    transaction: {
      message: { accountKeys: cuentas.map((pubkey) => ({ pubkey })) },
    },
  } as unknown as ParsedTransactionWithMeta;
}

import "server-only";
import { z } from "zod";
import { ErrorApi } from "@/lib/server/errores";

// Swap API v2, ruta "Router": devuelve instrucciones sin firmar, lo que permite
// fijar la cuenta de destino y añadir la referencia del aporte.
// https://dev.jup.ag/docs/swap/build  (solo mainnet)
const URL_BUILD = "https://api.jup.ag/swap/v2/build";

export const SOL_MINT = "So11111111111111111111111111111111111111112";

const instruccion = z.object({
  programId: z.string(),
  accounts: z.array(
    z.object({
      pubkey: z.string(),
      isSigner: z.boolean(),
      isWritable: z.boolean(),
    }),
  ),
  data: z.string(),
});

const esquema = z.object({
  inputMint: z.string(),
  outputMint: z.string(),
  inAmount: z.string().regex(/^\d+$/),
  outAmount: z.string().regex(/^\d+$/),
  otherAmountThreshold: z.string().regex(/^\d+$/),
  computeBudgetInstructions: z.array(instruccion),
  setupInstructions: z.array(instruccion),
  swapInstruction: instruccion,
  cleanupInstruction: instruccion.nullish(),
  otherInstructions: z.array(instruccion).default([]),
  tipInstruction: instruccion.nullish(),
  routePlan: z
    .array(z.object({ swapInfo: z.object({ label: z.string() }) }))
    .optional(),
  addressesByLookupTableAddress: z
    .record(z.string(), z.array(z.string()))
    .nullish(),
});

export const getMarkets = (swap: SwapJupiter) => [
  ...new Set(swap.routePlan?.map((r) => r.swapInfo.label)),
];

export type InstruccionJupiter = z.infer<typeof instruccion>;
export type SwapJupiter = z.infer<typeof esquema>;

/** Cotiza SOL -> USDC y prepara las instrucciones del intercambio. */
export async function prepareSwap({
  lamports,
  usdcMint,
  usuario,
  cuentaDestino,
  excluir = [],
}: {
  lamports: bigint;
  usdcMint: string;
  usuario: string;
  cuentaDestino: string;
  /** Mercados que no deben usarse en la ruta. */
  excluir?: string[];
}): Promise<SwapJupiter> {
  const parametros = new URLSearchParams({
    inputMint: SOL_MINT,
    outputMint: usdcMint,
    amount: lamports.toString(),
    taker: usuario,
    destinationTokenAccount: cuentaDestino,
    slippageBps: "50",
    maxAccounts: "48",
  });
  if (excluir.length) parametros.set("excludeDexes", excluir.join(","));
  const clave = process.env.JUPITER_API_KEY;
  let respuesta: Response;
  try {
    respuesta = await fetch(`${URL_BUILD}?${parametros}`, {
      headers: clave ? { "x-api-key": clave } : {},
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    throw new ErrorApi(503, "No pudimos conectar con el servicio de cambio.");
  }
  if (!respuesta.ok) {
    throw new ErrorApi(
      respuesta.status === 429 ? 429 : 502,
      "No hay una cotización disponible ahora. Inténtalo en un momento.",
    );
  }
  const datos = esquema.safeParse(await respuesta.json());
  if (
    !datos.success ||
    datos.data.inputMint !== SOL_MINT ||
    datos.data.outputMint !== usdcMint ||
    datos.data.inAmount !== lamports.toString()
  ) {
    throw new ErrorApi(502, "El servicio de cambio respondió algo inesperado.");
  }
  return datos.data;
}

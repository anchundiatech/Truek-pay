import "server-only";
import { createPublicKey, verify } from "node:crypto";
import {
  Connection,
  Keypair,
  PublicKey,
  SendTransactionError,
  VersionedTransaction,
} from "@solana/web3.js";
import { getBase58Decoder } from "@solana/kit";
import {
  Prisma,
  type Collection,
  type Contribution,
  type User,
} from "@/generated/prisma/client";
import { getSolPrice } from "@/lib/coingecko";
import {
  getMarkets,
  prepareSwap,
  SOL_MINT,
  type SwapJupiter,
} from "@/lib/jupiter";
import { toUnits, fromUnits } from "@/lib/montos";
import {
  compileTransaction,
  getAssociatedAccount,
  buildSwapInstructions,
  buildUsdcInstructions,
} from "@/lib/solana/transacciones";
import { retryUntilSimulates } from "@/lib/solana/reintentos";
import { verifyContribution } from "@/lib/solana/verificar";
import type { AporteDto, AportePreparado, Cotizacion } from "@/lib/tipos";
import {
  pedidoAporte,
  pedidoConfirmacion,
  pedidoCotizacion,
} from "@/lib/validacion";
import {
  acceptsContributions,
  toContributionDto,
  findCollection,
  incluirAporte,
  recalculate,
} from "./colectas";
import { getConfig } from "./config";
import { db } from "./db";
import { ErrorApi } from "./errores";
import { syncUser } from "./usuarios";

const SIN_SWAP =
  "El pago con SOL se convierte a USDC en la red principal. En la red de pruebas puedes aportar con USDC.";

export const getConnection = () => new Connection(getConfig().rpcUrl, "confirmed");

async function withWallet(usuario: User): Promise<User & { walletAddress: string }> {
  // La wallet integrada puede crearse después del primer inicio de sesión.
  const actual = usuario.walletAddress
    ? usuario
    : await syncUser(usuario.privyUserId);
  if (!actual.walletAddress) {
    throw new ErrorApi(409, "Tu cuenta todavía no tiene wallet. Espera unos segundos.");
  }
  return actual as User & { walletAddress: string };
}

async function findOpenCollection(id: string) {
  const colecta = await findCollection(id);
  if (!acceptsContributions(colecta)) {
    throw new ErrorApi(409, "Esta colecta ya no recibe aportes.");
  }
  return colecta;
}

/** Cotiza sin fiarse de ningún importe calculado en el navegador. */
async function calculateQuote(
  usuario: User,
  colecta: Collection,
  token: "SOL" | "USDC",
  texto: string,
  excluir: string[] = [],
): Promise<{ quote: Cotizacion; swap: SwapJupiter | null }> {
  const { red, usdcMint, swapDisponible } = getConfig();
  const unidades = toUnits(texto, token === "SOL" ? 9 : 6);
  const minimo = BigInt(token === "SOL" ? 1_000_000 : 10_000);
  if (unidades === null || unidades < minimo) {
    throw new ErrorApi(
      400,
      `El monto mínimo es ${token === "SOL" ? "0.001 SOL" : "0.01 USDC"}.`,
    );
  }
  if (unidades > BigInt("1000000000000000")) {
    throw new ErrorApi(400, "El monto es demasiado grande.");
  }
  const base = {
    token,
    inputAmount: Number(unidades),
    destination: colecta.organizerWallet,
    network: red,
  };

  if (token === "USDC") {
    const monto = Number(unidades);
    return {
      swap: null,
      quote: {
        ...base,
        estimatedUsd: monto,
        estimatedUsdc: monto,
        minOutputUsdc: monto,
        price: null,
        available: true,
        reason: null,
      },
    };
  }

  const { precio, fecha } = await getSolPrice();
  // lamports (9) * precio -> millonésimas de dólar (6)
  const estimado = Math.round((Number(unidades) / 1e3) * precio);
  const price = { usd: precio, fetchedAt: fecha.toISOString() };
  const referencia = {
    ...base,
    estimatedUsd: estimado,
    estimatedUsdc: estimado,
    minOutputUsdc: 0,
    price,
  };
  if (!swapDisponible) {
    return {
      swap: null,
      quote: { ...referencia, available: false, reason: SIN_SWAP },
    };
  }

  const { walletAddress } = await withWallet(usuario);
  const mint = new PublicKey(usdcMint);
  const swap = await prepareSwap({
    lamports: unidades,
    usdcMint,
    usuario: walletAddress,
    cuentaDestino: getAssociatedAccount(
      new PublicKey(colecta.organizerWallet),
      mint,
    ).toBase58(),
    excluir,
  });
  // Si el cambio rinde mucho menos que la referencia, no se ofrece.
  if (Number(swap.otherAmountThreshold) < estimado * 0.95) {
    throw new ErrorApi(
      409,
      "La cotización se aleja demasiado del precio de referencia. Inténtalo más tarde.",
    );
  }
  return {
    swap,
    quote: {
      ...referencia,
      estimatedUsdc: Number(swap.outAmount),
      minOutputUsdc: Number(swap.otherAmountThreshold),
      available: true,
      reason: null,
    },
  };
}

export async function quoteContribution(usuario: User, entrada: unknown) {
  const datos = pedidoCotizacion.parse(entrada);
  const colecta = await findOpenCollection(datos.collectionId);
  return (await calculateQuote(usuario, colecta, datos.token, datos.amount)).quote;
}

export async function prepareContribution(
  usuario: User,
  entrada: unknown,
): Promise<AportePreparado> {
  const datos = pedidoAporte.parse(entrada);
  const colecta = await findOpenCollection(datos.collectionId);
  const { red, usdcMint } = getConfig();

  const recientes = await db().contribution.count({
    where: {
      userId: usuario.id,
      status: "PENDING",
      createdAt: { gt: new Date(Date.now() - 3_600_000) },
    },
  });
  if (recientes >= 30) {
    throw new ErrorApi(429, "Tienes demasiados aportes pendientes. Espera un momento.");
  }

  const porQr = datos.method === "qr";
  if (porQr && datos.token !== "USDC") {
    throw new ErrorApi(400, "El pago por QR solo admite USDC.");
  }
  const referencia = Keypair.generate().publicKey;
  let quote: Cotizacion;
  let swap: SwapJupiter | null = null;
  let transaccion: string | null = null;
  let payUrl: string | null = null;
  let lastValidBlockHeight: number | null = null;
  let pagador: string | null = null;
  const quoteNow = async (excluir?: string[]) => {
    const r = await calculateQuote(
      usuario,
      colecta,
      datos.token,
      datos.amount,
      excluir,
    );
    if (!r.quote.available) throw new ErrorApi(409, r.quote.reason!);
    return r;
  };

  if (porQr) {
    ({ quote } = await quoteNow());
    const parametros = [
      `amount=${fromUnits(quote.inputAmount)}`,
      `spl-token=${usdcMint}`,
      `reference=${referencia.toBase58()}`,
      `label=${encodeURIComponent("TRUEK PAY")}`,
      `message=${encodeURIComponent(colecta.title)}`,
    ];
    payUrl = `solana:${colecta.organizerWallet}?${parametros.join("&")}`;
  } else {
    pagador = (await withWallet(usuario)).walletAddress;
    if (pagador === colecta.organizerWallet) {
      throw new ErrorApi(
        409,
        "Tu wallet es la que recibe esta colecta: no puedes aportarte a ti mismo.",
      );
    }
    const de = new PublicKey(pagador);
    const para = new PublicKey(colecta.organizerWallet);
    const mint = new PublicKey(usdcMint);
    const rpc = getConnection();

    // Se simula antes de pedir la firma: nadie firma algo que va a fallar.
    const intento = await retryUntilSimulates(async (excluir) => {
      const actual = await quoteNow(excluir);
      const instrucciones = actual.swap
        ? buildSwapInstructions({
            swap: actual.swap,
            usuario: de,
            organizador: para,
            usdcMint: mint,
            referencia,
          })
        : buildUsdcInstructions({
            de,
            para,
            mint,
            referencia,
            monto: BigInt(actual.quote.inputAmount),
          });
      const compilada = await compileTransaction(
        rpc,
        de,
        instrucciones,
        actual.swap?.addressesByLookupTableAddress ?? {},
      );
      const { value } = await rpc.simulateTransaction(
        VersionedTransaction.deserialize(
          Buffer.from(compilada.transaccion, "base64"),
        ),
        { sigVerify: false, commitment: "confirmed" },
      );
      // Con saldo de sobra, el fallo es de la ruta y merece otro intento.
      const margen = 5_000_000; // comisión y creación de cuentas
      const rutaFallida = Boolean(
        value.err &&
          actual.swap &&
          (await rpc.getBalance(de)) >= actual.quote.inputAmount + margen,
      );
      return {
        ...actual,
        compilada,
        fallo: value.err,
        rutaFallida,
        viable: !value.err,
        mercados: rutaFallida ? getMarkets(actual.swap!) : [],
      };
    });
    if (intento.fallo) {
      throw new ErrorApi(
        409,
        intento.rutaFallida
          ? "El cambio de SOL a USDC falló en la prueba previa. No se cobró nada; vuelve a intentarlo."
          : `No tienes saldo suficiente: necesitas ${datos.token} y un poco de SOL para la comisión.`,
      );
    }
    ({ quote, swap } = intento);
    transaccion = intento.compilada.transaccion;
    lastValidBlockHeight = intento.compilada.lastValidBlockHeight;
  }

  const aporte = await db().contribution.create({
    data: {
      collectionId: colecta.id,
      userId: usuario.id,
      network: red,
      inputToken: datos.token,
      inputAmount: quote.inputAmount,
      referencePriceUsd: quote.price?.usd,
      estimatedUsd: quote.estimatedUsd,
      minOutputUsdc: porQr ? 1 : quote.minOutputUsdc,
      reference: referencia.toBase58(),
      payerWallet: pagador,
      lastValidBlockHeight,
      ...(swap
        ? {
            swap: {
              create: {
                inputMint: SOL_MINT,
                outputMint: usdcMint,
                inputAmount: quote.inputAmount,
              },
            },
          }
        : {}),
    },
  });

  return {
    contributionId: aporte.id,
    network: red,
    transaction: transaccion,
    payUrl,
    quote,
  };
}

type AporteConColecta = Contribution & { collection: Collection };

async function markFailed(a: Contribution, motivo: string) {
  await db().contribution.updateMany({
    where: { id: a.id, status: "PENDING" },
    data: { status: "FAILED", failureReason: motivo },
  });
  await db().swapRecord.updateMany({
    where: { contributionId: a.id },
    data: { status: "FAILED" },
  });
}

/** Busca en la cadena el resultado de un aporte y lo registra. */
export async function checkContribution(a: AporteConColecta): Promise<void> {
  const { red, usdcMint, esMainnet } = getConfig();
  if (a.network !== red) return;
  const porQr = a.lastValidBlockHeight === null;
  // Con QR se pueden repetir pagos sobre el mismo código, así que se revisa.
  if (a.status !== "PENDING" && !porQr) return;

  const rpc = getConnection();
  const nivel = esMainnet ? "finalized" : "confirmed";
  const firmas = a.transactionSignature && !porQr
    ? [a.transactionSignature]
    : (
        await rpc.getSignaturesForAddress(
          new PublicKey(a.reference),
          { limit: 20 },
          nivel,
        )
      )
        .map((f) => f.signature)
        .reverse();

  let cambio = false;
  for (const firma of firmas) {
    const usada = await db().contribution.findUnique({
      where: { transactionSignature: firma },
    });
    if (usada?.status === "CONFIRMED" || (usada && usada.id !== a.id)) continue;

    const tx = await rpc.getParsedTransaction(firma, {
      commitment: nivel,
      maxSupportedTransactionVersion: 0,
    });
    if (!tx) continue;
    const resultado = verifyContribution(tx, {
      organizador: a.collection.organizerWallet,
      usdcMint,
      referencia: a.reference,
      minimo: a.minOutputUsdc,
      pagador: porQr ? undefined : (a.payerWallet ?? undefined),
    });
    if (!resultado.ok) {
      // En QR cualquiera puede usar la referencia: se ignora y se sigue.
      if (!porQr) await markFailed(a, resultado.motivo);
      continue;
    }

    const confirmado = {
      status: "CONFIRMED" as const,
      outputUsdc: resultado.recibido,
      payerWallet: resultado.pagador,
      transactionSignature: firma,
      failureReason: null,
      confirmedAt: new Date(),
      ...(porQr
        ? { inputAmount: resultado.recibido, estimatedUsd: resultado.recibido }
        : {}),
    };
    // El primero ocupa este registro; pagos extra sobre el QR crean otro.
    const { count } = await db().contribution.updateMany({
      where: { id: a.id, status: "PENDING" },
      data: confirmado,
    });
    if (count === 0 && porQr) {
      try {
        await db().contribution.create({
          data: {
            collectionId: a.collectionId,
            userId: a.userId,
            network: a.network,
            inputToken: "USDC",
            minOutputUsdc: a.minOutputUsdc,
            reference: a.reference,
            ...confirmado,
            inputAmount: resultado.recibido,
            estimatedUsd: resultado.recibido,
          },
        });
      } catch (error) {
        const repetida =
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === "P2002";
        if (!repetida) throw error;
      }
    }
    await db().swapRecord.updateMany({
      where: { contributionId: a.id },
      data: {
        status: "CONFIRMED",
        outputAmount: resultado.recibido,
        transactionSignature: firma,
      },
    });
    cambio = true;
  }

  if (cambio) return recalculate(a.collectionId);

  // Sin resultado: si el blockhash ya caducó, no puede llegar a ejecutarse.
  if (!porQr && a.status === "PENDING") {
    const altura = await rpc.getBlockHeight("finalized");
    if (altura > Number(a.lastValidBlockHeight)) {
      const estado = a.transactionSignature
        ? (
            await rpc.getSignatureStatuses([a.transactionSignature], {
              searchTransactionHistory: true,
            })
          ).value[0]
        : null;
      if (!estado) await markFailed(a, "La transacción caducó sin ejecutarse.");
    }
  }
}

/** Revisa los pendientes recientes de una colecta (pagos por QR incluidos). */
export async function reconcile(collectionId: string) {
  const pendientes = await db().contribution.findMany({
    where: {
      collectionId,
      network: getConfig().red,
      OR: [
        { status: "PENDING" },
        {
          lastValidBlockHeight: null,
          createdAt: { gt: new Date(Date.now() - 86_400_000) },
        },
      ],
    },
    orderBy: { createdAt: "desc" },
    take: 15,
    include: { collection: true },
  });
  const vistas = new Set<string>();
  for (const a of pendientes) {
    if (vistas.has(a.reference)) continue;
    vistas.add(a.reference);
    // Si el RPC falla, el aporte sigue pendiente y se reintenta después.
    await checkContribution(a).catch((e) => console.error("reconcile", e.message));
  }
}

function checkSignature(a: Contribution, base64: string) {
  let tx: VersionedTransaction;
  try {
    tx = VersionedTransaction.deserialize(Buffer.from(base64, "base64"));
  } catch {
    throw new ErrorApi(400, "La transacción firmada no es válida.");
  }
  const claves = tx.message.staticAccountKeys.map((k) => k.toBase58());
  const firmante = tx.message.staticAccountKeys[0];
  const valida =
    claves[0] === a.payerWallet &&
    claves.includes(a.reference) &&
    verify(
      null,
      tx.message.serialize(),
      createPublicKey({
        key: {
          kty: "OKP",
          crv: "Ed25519",
          x: Buffer.from(firmante.toBytes()).toString("base64url"),
        },
        format: "jwk",
      }),
      tx.signatures[0],
    );
  if (!valida) {
    throw new ErrorApi(400, "La firma no corresponde a este aporte.");
  }
  return { tx, firma: getBase58Decoder().decode(tx.signatures[0]) };
}

/** Transmite la transacción firmada (una sola vez) y verifica el resultado. */
export async function confirmContribution(
  usuario: User,
  entrada: unknown,
): Promise<AporteDto> {
  const { contributionId, signedTransaction } = pedidoConfirmacion.parse(entrada);
  const inicial = await db().contribution.findUnique({
    where: { id: contributionId },
    include: { collection: true },
  });
  if (!inicial || inicial.userId !== usuario.id) {
    throw new ErrorApi(404, "No encontramos ese aporte.");
  }

  if (signedTransaction && inicial.status === "PENDING") {
    const { tx, firma } = checkSignature(inicial, signedTransaction);
    if (
      inicial.transactionSignature &&
      inicial.transactionSignature !== firma
    ) {
      throw new ErrorApi(409, "Este aporte ya tiene otra transacción enviada.");
    }
    try {
      // La firma se reserva antes de transmitir: es única en la base de datos.
      await db().contribution.update({
        where: { id: inicial.id },
        data: { transactionSignature: firma },
      });
    } catch {
      throw new ErrorApi(409, "Esa transacción ya está registrada.");
    }
    inicial.transactionSignature = firma;
    try {
      await getConnection().sendRawTransaction(tx.serialize(), {
        preflightCommitment: "confirmed",
      });
    } catch (error) {
      const texto = error instanceof Error ? error.message : "";
      // Un rechazo en la simulación significa que no se transmitió.
      if (
        error instanceof SendTransactionError &&
        !/already been processed/i.test(texto)
      ) {
        await markFailed(inicial, "La red rechazó la transacción.");
      }
    }
  }

  const actual = await db().contribution.findUniqueOrThrow({
    where: { id: inicial.id },
    include: { collection: true },
  });
  await checkContribution(actual).catch((e) => console.error("checkContribution", e.message));
  return toContributionDto(
    await db().contribution.findUniqueOrThrow({
      where: { id: inicial.id },
      include: incluirAporte,
    }),
  );
}

export async function getHistory(usuario: User) {
  const pendientes = await db().contribution.findMany({
    where: { userId: usuario.id, status: "PENDING" },
    orderBy: { createdAt: "desc" },
    take: 10,
    include: { collection: true },
  });
  for (const a of pendientes) {
    await checkContribution(a).catch((e) => console.error("checkContribution", e.message));
  }
  const aportes = await db().contribution.findMany({
    where: { userId: usuario.id },
    orderBy: { createdAt: "desc" },
    take: 100,
    include: incluirAporte,
  });
  return aportes.map(toContributionDto);
}

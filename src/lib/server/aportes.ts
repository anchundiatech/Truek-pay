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
import { SOL_MINT } from "@/lib/jupiter";
import { toUnits, fromUnits } from "@/lib/montos";
import { compileTransaction, buildUsdcInstructions } from "@/lib/solana/transacciones";
import { getCollectionReference } from "@/lib/solana/pay";
import { retryUntilSimulates } from "@/lib/solana/reintentos";
import { getSwappedLamports, verifyContribution } from "@/lib/solana/verificar";
import type { AporteDto, AportePreparado, Cotizacion } from "@/lib/tipos";
import {
  pedidoAporte,
  pedidoConfirmacion,
  pedidoCotizacion,
  pedidoPago,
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
import { buildSolSwap, getLamportsFor, type Intercambio } from "./intercambio";
import { syncUser } from "./usuarios";

const SIN_SWAP =
  "SOL cannot be converted with this USDC mint. Contribute with USDC.";

export const getConnection = () => new Connection(getConfig().rpcUrl, "confirmed");

async function withWallet(usuario: User): Promise<User & { walletAddress: string }> {
  // La wallet integrada puede crearse después del primer inicio de sesión.
  const actual = usuario.walletAddress
    ? usuario
    : await syncUser(usuario.privyUserId);
  if (!actual.walletAddress) {
    throw new ErrorApi(409, "Your account does not have a wallet yet. Wait a few seconds.");
  }
  return actual as User & { walletAddress: string };
}

async function findOpenCollection(id: string) {
  const colecta = await findCollection(id);
  if (!acceptsContributions(colecta)) {
    throw new ErrorApi(409, "This collection no longer accepts contributions.");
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
  pagador?: string,
  referenciaAporte = Keypair.generate().publicKey,
): Promise<{ quote: Cotizacion; swap: Intercambio | null }> {
  const { red, swapDisponible } = getConfig();
  const unidades = toUnits(texto, token === "SOL" ? 9 : 6);
  const minimo = BigInt(token === "SOL" ? 1_000_000 : 10_000);
  if (unidades === null || unidades < minimo) {
    throw new ErrorApi(
      400,
      `The minimum amount is ${token === "SOL" ? "0.001 SOL" : "0.01 USDC"}.`,
    );
  }
  if (unidades > BigInt("1000000000000000")) {
    throw new ErrorApi(400, "The amount is too large.");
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

  const walletAddress = pagador ?? (await withWallet(usuario)).walletAddress;
  const swap = await buildSolSwap({
    usuario: new PublicKey(walletAddress),
    organizador: new PublicKey(colecta.organizerWallet),
    referencia: referenciaAporte,
    lamports: unidades,
    estimado,
    excluir,
  });
  return {
    swap,
    quote: {
      ...referencia,
      estimatedUsdc: Number(swap.outAmount),
      minOutputUsdc: Number(swap.minOutAmount),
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
    throw new ErrorApi(429, "You have too many pending contributions. Wait a moment.");
  }

  const porQr = datos.method === "qr";
  if (porQr && datos.token !== "USDC") {
    throw new ErrorApi(400, "QR payments only accept USDC.");
  }
  const referencia = Keypair.generate().publicKey;
  let quote: Cotizacion;
  let swap: Intercambio | null = null;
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
      datos.payerWallet,
      referencia,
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
    pagador = datos.payerWallet ?? (await withWallet(usuario)).walletAddress;
    if (pagador === colecta.organizerWallet) {
      throw new ErrorApi(
        409,
        "Your wallet receives this collection, so you cannot contribute to it yourself.",
      );
    }
    const de = new PublicKey(pagador);
    const para = new PublicKey(colecta.organizerWallet);
    const mint = new PublicKey(usdcMint);
    const rpc = getConnection();

    // Se simula antes de pedir la firma: nadie firma algo que va a fallar.
    const intento = await retryUntilSimulates(async (excluir) => {
      const actual = await quoteNow(excluir);
      const compilada = await compileTransaction(
        rpc,
        de,
        actual.swap?.instrucciones ??
          buildUsdcInstructions({
            de,
            para,
            mint,
            referencia,
            monto: BigInt(actual.quote.inputAmount),
          }),
        actual.swap?.tablas ?? {},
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
        mercados: rutaFallida ? actual.swap!.mercados : [],
      };
    });
    if (intento.fallo) {
      throw new ErrorApi(
        409,
        intento.rutaFallida
          ? "The SOL to USDC swap failed in simulation. Nothing was charged. Try again."
          : `Insufficient balance: you need ${datos.token} and a little SOL for the fee.`,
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

/**
 * Pago sin cuenta. `amount` son los USDC que se quieren aportar; con SOL se
 * cambian a USDC en la misma transacción. La firma y la envía la wallet.
 */
export async function buildWalletPayment(clave: string, entrada: unknown) {
  const { account, amount, token } = pedidoPago.parse(entrada);
  const colecta = await findOpenCollection(clave);
  if (account === colecta.organizerWallet) {
    throw new ErrorApi(409, "The organizer cannot contribute to their own collection.");
  }
  const valor = toUnits(amount);
  if (valor === null || valor < BigInt(10_000) || valor > BigInt("1000000000000")) {
    throw new ErrorApi(400, "The amount must be at least 0.01 USDC.");
  }
  const { red, usdcMint, swapDisponible } = getConfig();
  const de = new PublicKey(account);
  const para = new PublicKey(colecta.organizerWallet);
  // Referencia fija de la colecta: así se registra al consultarla.
  const referencia = new PublicKey(getCollectionReference(colecta.id));
  const rpc = getConnection();

  let swap: Intercambio | null = null;
  let lamports: bigint | null = null;
  if (token === "SOL") {
    if (!swapDisponible) throw new ErrorApi(409, SIN_SWAP);
    lamports = await getLamportsFor(valor);
    const { precio } = await getSolPrice();
    swap = await buildSolSwap({
      usuario: de,
      organizador: para,
      referencia,
      lamports,
      estimado: Math.round((Number(lamports) / 1000) * precio),
    });
  }

  const { transaccion, lastValidBlockHeight } = await compileTransaction(
    rpc,
    de,
    swap?.instrucciones ??
      buildUsdcInstructions({
        de,
        para,
        mint: new PublicKey(usdcMint),
        referencia,
        monto: valor,
      }),
    swap?.tablas ?? {},
  );
  const tx = VersionedTransaction.deserialize(Buffer.from(transaccion, "base64"));
  const { value } = await rpc.simulateTransaction(tx, {
    sigVerify: false,
    commitment: "confirmed",
  });
  if (value.err) {
    throw new ErrorApi(
      409,
      lamports
        ? `The swap failed in simulation. You need ${fromUnits(lamports, 9)} SOL plus about 0.01 SOL for accounts and fees.`
        : "Insufficient balance: you need USDC and a little SOL for the fee.",
    );
  }
  return {
    transaction: transaccion,
    blockhash: tx.message.recentBlockhash,
    lastValidBlockHeight,
    network: red,
    lamports: lamports === null ? null : Number(lamports),
    minOutputUsdc: Number(swap?.minOutAmount ?? valor),
    /** Lo muestra la wallet que escanea el QR. */
    message: colecta.title,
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
      if (!estado) await markFailed(a, "The transaction expired without running.");
    }
  }
}

/**
 * Registra los pagos hechos sin sesión. Quien paga no tiene cuenta, así
 * que el registro queda a nombre de la colecta (su creador) y se reconoce por
 * la referencia.
 */
async function checkAnonymousPayments(collectionId: string) {
  const { red, usdcMint, esMainnet } = getConfig();
  const colecta = await db().collection.findUnique({ where: { id: collectionId } });
  if (!colecta) return;
  const referencia = getCollectionReference(colecta.id);
  const rpc = getConnection();
  const nivel = esMainnet ? "finalized" : "confirmed";
  const firmas = (
    await rpc.getSignaturesForAddress(new PublicKey(referencia), { limit: 100 }, nivel)
  ).map((f) => f.signature);
  if (!firmas.length) return;

  const usadas = new Set(
    (
      await db().contribution.findMany({
        where: { transactionSignature: { in: firmas } },
        select: { transactionSignature: true },
      })
    ).map((a) => a.transactionSignature),
  );
  let cambio = false;
  for (const firma of firmas.filter((f) => !usadas.has(f))) {
    const tx = await rpc.getParsedTransaction(firma, {
      commitment: nivel,
      maxSupportedTransactionVersion: 0,
    });
    if (!tx) continue;
    // Solo cuenta el USDC que la cadena muestra recibido: un envío de SOL sin
    // cambio no suma.
    const resultado = verifyContribution(tx, {
      organizador: colecta.organizerWallet,
      usdcMint,
      referencia,
      minimo: BigInt(1),
    });
    if (!resultado.ok) continue;
    const lamports = getSwappedLamports(tx);
    const precio = lamports
      ? await getSolPrice().then((p) => p.precio).catch(() => null)
      : null;
    try {
      await db().contribution.create({
        data: {
          collectionId,
          userId: colecta.creatorId,
          network: red,
          inputToken: lamports ? "SOL" : "USDC",
          inputAmount: lamports ?? resultado.recibido,
          referencePriceUsd: precio,
          estimatedUsd: precio
            ? BigInt(Math.round((Number(lamports) / 1000) * precio))
            : resultado.recibido,
          minOutputUsdc: BigInt(1),
          outputUsdc: resultado.recibido,
          reference: referencia,
          payerWallet: resultado.pagador,
          transactionSignature: firma,
          status: "CONFIRMED",
          confirmedAt: new Date(),
          ...(lamports
            ? {
                swap: {
                  create: {
                    inputMint: SOL_MINT,
                    outputMint: usdcMint,
                    inputAmount: lamports,
                    outputAmount: resultado.recibido,
                    transactionSignature: firma,
                    status: "CONFIRMED" as const,
                  },
                },
              }
            : {}),
        },
      });
      cambio = true;
    } catch (error) {
      // Otra consulta simultánea ya la registró.
      const repetida =
        error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
      if (!repetida) throw error;
    }
  }
  if (cambio) await recalculate(collectionId);
}

/** Revisa los pendientes recientes de una colecta (pagos por QR incluidos). */
export async function reconcile(collectionId: string) {
  await checkAnonymousPayments(collectionId).catch((e) => console.error("checkAnonymousPayments", e.message));
  const pendientes = await db().contribution.findMany({
    where: {
      collectionId,
      network: getConfig().red,
      // Los pagos sin sesión ya se revisaron arriba.
      reference: { not: getCollectionReference(collectionId) },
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
    throw new ErrorApi(400, "The signed transaction is not valid.");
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
    throw new ErrorApi(400, "The signature does not match this contribution.");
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
    throw new ErrorApi(404, "We could not find that contribution.");
  }

  if (signedTransaction && inicial.status === "PENDING") {
    const { tx, firma } = checkSignature(inicial, signedTransaction);
    if (
      inicial.transactionSignature &&
      inicial.transactionSignature !== firma
    ) {
      throw new ErrorApi(409, "This contribution already has another transaction submitted.");
    }
    try {
      // La firma se reserva antes de transmitir: es única en la base de datos.
      await db().contribution.update({
        where: { id: inicial.id },
        data: { transactionSignature: firma },
      });
    } catch {
      throw new ErrorApi(409, "That transaction is already registered.");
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
        await markFailed(inicial, "The network rejected the transaction.");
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
  // Los pagos sin sesión no son aportes propios del organizador.
  const propias = await db().collection.findMany({
    where: { creatorId: usuario.id },
    select: { id: true },
  });
  const aportes = await db().contribution.findMany({
    where: {
      userId: usuario.id,
      reference: { notIn: propias.map((c) => getCollectionReference(c.id)) },
    },
    orderBy: { createdAt: "desc" },
    take: 100,
    include: incluirAporte,
  });
  return aportes.map(toContributionDto);
}

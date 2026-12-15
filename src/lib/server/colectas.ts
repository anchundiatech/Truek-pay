import "server-only";
import { randomBytes } from "node:crypto";
import { Prisma, type Collection, type User } from "@/generated/prisma/client";
import { shorten, splitAmount } from "@/lib/montos";
import type { AporteDto, ColectaDto, Estado, Red } from "@/lib/tipos";
import {
  cambiosColecta,
  colectaImportada,
  nuevaColecta,
} from "@/lib/validacion";
import { buildTransferUrl, getCollectionReference } from "@/lib/solana/pay";
import { getConfig } from "./config";
import { db } from "./db";
import { ErrorApi } from "./errores";

export function getStatus(
  c: Pick<Collection, "status" | "totalUsdc" | "goalUsd" | "deadline">,
  ahora = new Date(),
): Estado {
  if (c.status === "CLOSED") return "CLOSED";
  if (c.totalUsdc >= c.goalUsd) return "COMPLETED";
  return c.deadline < ahora ? "EXPIRED" : "ACTIVE";
}

/** Una colecta que llegó a la meta sigue abierta hasta su fecha límite. */
export const acceptsContributions = (
  c: Pick<Collection, "status" | "deadline">,
  ahora = new Date(),
) => c.status !== "CLOSED" && c.deadline >= ahora;

export function createSlug(titulo: string): string {
  const base = titulo
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, 40)
    .replace(/^-+|-+$/g, "");
  return `${base || "collection"}-${randomBytes(3).toString("hex")}`;
}

/** El total sale siempre de los aportes verificados, nunca del navegador. */
export async function recalculate(collectionId: string) {
  const red = getConfig().red;
  await db().$transaction(async (tx) => {
    // Bloquea la fila para que dos confirmaciones no se pisen.
    await tx.$queryRaw`SELECT id FROM "Collection" WHERE id = ${collectionId} FOR UPDATE`;
    const { _sum } = await tx.contribution.aggregate({
      where: { collectionId, status: "CONFIRMED", network: red },
      _sum: { outputUsdc: true },
    });
    const colecta = await tx.collection.findUniqueOrThrow({
      where: { id: collectionId },
    });
    const totalUsdc = _sum.outputUsdc ?? BigInt(0);
    await tx.collection.update({
      where: { id: collectionId },
      data: { totalUsdc, status: getStatus({ ...colecta, totalUsdc }) },
    });
  });
}

export const getPublicName = (u: Pick<User, "displayName" | "walletAddress">) =>
  u.displayName ??
  (u.walletAddress ? shorten(u.walletAddress) : "Organizer");

async function countParticipants(ids: string[]) {
  const filas = await db().contribution.groupBy({
    by: ["collectionId", "payerWallet"],
    where: {
      collectionId: { in: ids },
      status: "CONFIRMED",
      network: getConfig().red,
    },
  });
  const cuenta = new Map<string, number>();
  for (const f of filas) {
    cuenta.set(f.collectionId, (cuenta.get(f.collectionId) ?? 0) + 1);
  }
  return cuenta;
}

export async function toDtos(
  colectas: (Collection & { creator: User })[],
  usuario: User | null,
): Promise<ColectaDto[]> {
  const cuenta = await countParticipants(colectas.map((c) => c.id));
  return colectas.map((c) => ({
    id: c.id,
    slug: c.slug,
    title: c.title,
    description: c.description,
    imageUrl: c.imageUrl,
    goalUsd: Number(c.goalUsd),
    splitCount: c.splitCount,
    shareUsdc: c.splitCount ? splitAmount(Number(c.goalUsd), c.splitCount) : null,
    totalUsdc: Number(c.totalUsdc),
    participants: cuenta.get(c.id) ?? 0,
    organizerWallet: c.organizerWallet,
    organizerName: getPublicName(c.creator),
    status: getStatus(c),
    deadline: c.deadline.toISOString(),
    createdAt: c.createdAt.toISOString(),
    isOwner: usuario?.id === c.creatorId,
    acceptsContributions: acceptsContributions(c),
    payUrl: acceptsContributions(c)
      ? buildTransferUrl({
          destinatario: c.organizerWallet,
          usdcMint: getConfig().usdcMint,
          referencia: getCollectionReference(c.id),
          mensaje: c.title,
        })
      : null,
  }));
}

export const toDto = async (
  c: Collection & { creator: User },
  usuario: User | null,
) => (await toDtos([c], usuario))[0];

/** `clave` puede ser el slug público o el id. */
export async function findCollection(clave: string) {
  const colecta = await db().collection.findFirst({
    where: { OR: [{ slug: clave }, { id: clave }] },
    include: { creator: true },
  });
  if (!colecta) throw new ErrorApi(404, "This collection does not exist.");
  return colecta;
}

export async function findOwnCollection(clave: string, usuario: User) {
  const colecta = await findCollection(clave);
  if (colecta.creatorId !== usuario.id) {
    throw new ErrorApi(403, "Only the organizer can change this collection.");
  }
  return colecta;
}

export async function listCollections(usuario: User) {
  const colectas = await db().collection.findMany({
    where: { creatorId: usuario.id },
    orderBy: { createdAt: "desc" },
    include: { creator: true },
  });
  return toDtos(colectas, usuario);
}

async function saveNew(
  usuario: User,
  datos: Omit<Prisma.CollectionUncheckedCreateInput, "slug" | "creatorId">,
) {
  for (let intento = 0; ; intento++) {
    try {
      const colecta = await db().collection.create({
        data: { ...datos, creatorId: usuario.id, slug: createSlug(datos.title) },
        include: { creator: true },
      });
      return toDto(colecta, usuario);
    } catch (error) {
      const repetido =
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002";
      if (!repetido || intento >= 2) throw error;
    }
  }
}

export async function createCollection(usuario: User, entrada: unknown) {
  return saveNew(usuario, nuevaColecta.parse(entrada));
}

/** Importa la definición de una colecta guardada en el navegador. */
export async function importCollection(usuario: User, entrada: unknown) {
  const datos = colectaImportada.parse(entrada);
  const previa = await db().collection.findUnique({
    where: {
      creatorId_legacyReference: {
        creatorId: usuario.id,
        legacyReference: datos.legacyReference,
      },
    },
    include: { creator: true },
  });
  return previa ? toDto(previa, usuario) : saveNew(usuario, datos);
}

export async function updateCollection(
  usuario: User,
  clave: string,
  entrada: unknown,
) {
  const colecta = await findOwnCollection(clave, usuario);
  const { closed, ...cambios } = cambiosColecta.parse(entrada);
  if (colecta.status === "CLOSED") {
    throw new ErrorApi(409, "This collection is closed and can no longer be edited.");
  }
  if (
    cambios.organizerWallet &&
    cambios.organizerWallet !== colecta.organizerWallet &&
    (await db().contribution.count({ where: { collectionId: colecta.id } }))
  ) {
    throw new ErrorApi(
      409,
      "The receiving wallet cannot change once contributions have started.",
    );
  }
  await db().collection.update({
    where: { id: colecta.id },
    data: { ...cambios, ...(closed ? { status: "CLOSED" as const } : {}) },
  });
  await recalculate(colecta.id);
  return toDto(await findCollection(colecta.id), usuario);
}

export async function deleteCollection(usuario: User, clave: string) {
  const colecta = await findOwnCollection(clave, usuario);
  const vivos = await db().contribution.count({
    where: { collectionId: colecta.id, status: { not: "FAILED" } },
  });
  if (vivos > 0) {
    throw new ErrorApi(409, "It has contributions. Close it instead of deleting it.");
  }
  await db().$transaction([
    db().contribution.deleteMany({
      where: { collectionId: colecta.id, status: "FAILED" },
    }),
    db().collection.delete({ where: { id: colecta.id } }),
  ]);
  return { ok: true };
}

export const incluirAporte = {
  user: true,
  collection: { select: { id: true, slug: true, title: true } },
} satisfies Prisma.ContributionInclude;

export function toContributionDto(
  a: Prisma.ContributionGetPayload<{ include: typeof incluirAporte }>,
): AporteDto {
  return {
    id: a.id,
    inputToken: a.inputToken as AporteDto["inputToken"],
    inputAmount: Number(a.inputAmount),
    outputUsdc: a.outputUsdc === null ? null : Number(a.outputUsdc),
    estimatedUsd: Number(a.estimatedUsd),
    referencePriceUsd:
      a.referencePriceUsd === null ? null : Number(a.referencePriceUsd),
    status: a.status,
    failureReason: a.failureReason,
    payerWallet: a.payerWallet,
    // En el pago sin sesión la cuenta no identifica a quien pagó.
    contributorName:
      a.reference === getCollectionReference(a.collection.id)
        ? null
        : (a.user?.displayName ?? null),
    transactionSignature: a.transactionSignature,
    network: a.network as Red,
    createdAt: a.createdAt.toISOString(),
    collection: a.collection,
  };
}

/** Lista pública: solo aportes verificados en la red actual. */
export async function listCollectionContributions(clave: string) {
  const colecta = await findCollection(clave);
  const aportes = await db().contribution.findMany({
    where: {
      collectionId: colecta.id,
      status: "CONFIRMED",
      network: getConfig().red,
    },
    orderBy: { confirmedAt: "desc" },
    take: 200,
    include: incluirAporte,
  });
  return aportes.map(toContributionDto);
}

export async function getDashboard(usuario: User) {
  const colectas = await listCollections(usuario);
  const red = getConfig().red;
  const ids = colectas.map((c) => c.id);
  const [pagadores, actividad] = await Promise.all([
    db().contribution.groupBy({
      by: ["payerWallet"],
      where: { collectionId: { in: ids }, status: "CONFIRMED", network: red },
    }),
    db().contribution.findMany({
      where: {
        status: "CONFIRMED",
        network: red,
        OR: [{ collectionId: { in: ids } }, { userId: usuario.id }],
      },
      orderBy: { confirmedAt: "desc" },
      take: 10,
      include: incluirAporte,
    }),
  ]);
  return {
    network: red,
    totalUsdc: colectas.reduce((suma, c) => suma + c.totalUsdc, 0),
    participants: pagadores.length,
    active: colectas.filter((c) => c.status === "ACTIVE").length,
    collections: colectas,
    activity: actividad.map(toContributionDto),
  };
}

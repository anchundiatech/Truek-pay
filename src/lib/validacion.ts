import { PublicKey } from "@solana/web3.js";
import { z } from "zod";
import { toUnits } from "./montos";

const isWallet = (valor: string) => {
  try {
    return PublicKey.isOnCurve(new PublicKey(valor).toBytes());
  } catch {
    return false;
  }
};

const MAXIMO_META = BigInt("1000000000000000"); // 1.000 millones de dólares

const campos = {
  title: z
    .string()
    .trim()
    .min(1, "El título es obligatorio.")
    .max(60, "El título admite hasta 60 caracteres."),
  description: z
    .string()
    .trim()
    .max(280, "La descripción admite hasta 280 caracteres."),
  imageUrl: z
    .union([
      z.literal(""),
      z
        .url({ protocol: /^https$/, error: "La imagen debe ser una URL https." })
        .max(500),
    ])
    .nullable()
    .transform((v) => v || null),
  goalUsd: z.string().transform((texto, ctx) => {
    const unidades = toUnits(texto);
    if (unidades === null || unidades > MAXIMO_META) {
      ctx.addIssue("El objetivo debe ser un monto mayor que cero.");
      return z.NEVER;
    }
    return unidades;
  }),
  deadline: z.iso
    .datetime({ offset: true, error: "La fecha límite no es válida." })
    .transform((v) => new Date(v))
    .refine((v) => v.getTime() > Date.now(), "La fecha límite ya pasó."),
  organizerWallet: z
    .string()
    .trim()
    .refine(isWallet, "La dirección que recibe los aportes no es válida."),
};

export const nuevaColecta = z.object({
  ...campos,
  description: campos.description.default(""),
  imageUrl: campos.imageUrl.default(null),
});

export const cambiosColecta = z
  .object({ ...campos, closed: z.literal(true) })
  .partial()
  .strict();

export const colectaImportada = z.object({
  legacyReference: z.string().min(32).max(44),
  title: campos.title,
  description: campos.description,
  goalUsd: campos.goalUsd,
  deadline: campos.deadline,
  organizerWallet: campos.organizerWallet,
});

export const pedidoCotizacion = z.object({
  collectionId: z.string().min(1).max(40),
  token: z.enum(["SOL", "USDC"]),
  amount: z.string().max(30),
});

export const pedidoAporte = pedidoCotizacion.extend({
  method: z.enum(["wallet", "qr"]).default("wallet"),
});

export const pedidoConfirmacion = z.object({
  contributionId: z.string().min(1).max(40),
  signedTransaction: z.base64().max(2000).optional(),
});

export const cambiosPerfil = z.object({
  displayName: z
    .string()
    .trim()
    .max(40, "El nombre admite hasta 40 caracteres.")
    .transform((v) => v || null),
});

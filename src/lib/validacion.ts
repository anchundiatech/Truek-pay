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
    .min(1, "A title is required.")
    .max(60, "The title allows up to 60 characters."),
  description: z
    .string()
    .trim()
    .max(280, "The description allows up to 280 characters."),
  imageUrl: z
    .union([
      z.literal(""),
      z
        .url({ protocol: /^https$/, error: "The image must be an https URL." })
        .max(500),
    ])
    .nullable()
    .transform((v) => v || null),
  goalUsd: z.string().transform((texto, ctx) => {
    const unidades = toUnits(texto);
    if (unidades === null || unidades > MAXIMO_META) {
      ctx.addIssue("The goal must be an amount greater than zero.");
      return z.NEVER;
    }
    return unidades;
  }),
  deadline: z.iso
    .datetime({ offset: true, error: "The deadline is not valid." })
    .transform((v) => new Date(v))
    .refine((v) => v.getTime() > Date.now(), "The deadline has already passed."),
  splitCount: z
    .string()
    .trim()
    .transform((texto, ctx) => {
      if (!texto) return null;
      const personas = Number(texto);
      if (!Number.isInteger(personas) || personas < 1 || personas > 1000) {
        ctx.addIssue("The number of people must be between 1 and 1000.");
        return z.NEVER;
      }
      return personas;
    }),
  organizerWallet: z
    .string()
    .trim()
    .refine(isWallet, "The receiving address is not valid."),
};

export const nuevaColecta = z.object({
  ...campos,
  description: campos.description.default(""),
  imageUrl: campos.imageUrl.default(null),
  splitCount: campos.splitCount.default(null),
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
  /** Wallet instalada con la que se paga; sin ella, la de la cuenta. */
  payerWallet: z.string().refine(isWallet, "The wallet address is not valid.").optional(),
});

export const pedidoPago = z.object({
  account: z.string().refine(isWallet, "The wallet address is not valid."),
  amount: z.string().max(30),
  token: z.enum(["USDC", "SOL"]).default("USDC"),
});

export const pedidoConfirmacion = z.object({
  contributionId: z.string().min(1).max(40),
  signedTransaction: z.base64().max(2000).optional(),
});

export const cambiosPerfil = z.object({
  displayName: z
    .string()
    .trim()
    .max(40, "The name allows up to 40 characters.")
    .transform((v) => v || null),
});

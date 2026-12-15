// Formas que devuelve la API. Los importes en USDC/USD van en millonésimas.

export type Estado = "ACTIVE" | "COMPLETED" | "EXPIRED" | "CLOSED";
export type EstadoAporte = "PENDING" | "CONFIRMED" | "FAILED";
export type TokenAporte = "SOL" | "USDC";
export type Red = "devnet" | "mainnet-beta";

export interface ColectaDto {
  id: string;
  slug: string;
  title: string;
  description: string;
  imageUrl: string | null;
  goalUsd: number;
  /** Entre cuántas personas se reparte la meta. */
  splitCount: number | null;
  /** Cuota de cada persona en USDC, p. ej. "33.34". */
  shareUsdc: string | null;
  totalUsdc: number;
  participants: number;
  organizerWallet: string;
  organizerName: string;
  status: Estado;
  deadline: string;
  createdAt: string;
  isOwner: boolean;
  acceptsContributions: boolean;
  /** Transfer request de Solana Pay (USDC), todavía sin monto. */
  payUrl: string | null;
}

export interface AporteDto {
  id: string;
  inputToken: TokenAporte;
  /** En unidades base del token. */
  inputAmount: number;
  outputUsdc: number | null;
  estimatedUsd: number;
  referencePriceUsd: number | null;
  status: EstadoAporte;
  failureReason: string | null;
  payerWallet: string | null;
  contributorName: string | null;
  transactionSignature: string | null;
  network: Red;
  createdAt: string;
  collection: { id: string; slug: string; title: string };
}

export interface Cotizacion {
  token: TokenAporte;
  inputAmount: number;
  estimatedUsd: number;
  /** USDC estimado y mínimo garantizado que llega a la colecta. */
  estimatedUsdc: number;
  minOutputUsdc: number;
  price: { usd: number; fetchedAt: string } | null;
  /** `false` si en esta red no se puede ejecutar el aporte. */
  available: boolean;
  reason: string | null;
  destination: string;
  network: Red;
}

export interface AportePreparado {
  contributionId: string;
  network: Red;
  /** Transacción sin firmar (base64), o enlace Solana Pay para el QR. */
  transaction: string | null;
  payUrl: string | null;
  quote: Cotizacion;
}

export interface PerfilDto {
  email: string | null;
  phone: string | null;
  walletAddress: string | null;
  displayName: string | null;
  createdAt: string;
}

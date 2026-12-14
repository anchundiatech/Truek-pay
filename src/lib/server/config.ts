import "server-only";

/** Direcciones publicadas por Circle: developers.circle.com/stablecoins/usdc-contract-addresses */
export const USDC_OFICIAL = {
  devnet: "4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU",
  "mainnet-beta": "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
} as const;

export type Red = keyof typeof USDC_OFICIAL;

export function getConfig() {
  const red = (process.env.SOLANA_NETWORK || "devnet") as Red;
  if (!(red in USDC_OFICIAL)) {
    throw new Error("SOLANA_NETWORK debe ser devnet o mainnet-beta.");
  }
  const esMainnet = red === "mainnet-beta";
  // Operar con dinero real exige una autorización explícita.
  if (esMainnet && process.env.ALLOW_MAINNET !== "true") {
    throw new Error("Mainnet está desactivada: falta ALLOW_MAINNET=true.");
  }
  const usdcMint = process.env.USDC_MINT || USDC_OFICIAL[red];
  if (esMainnet && usdcMint !== USDC_OFICIAL[red]) {
    throw new Error("En mainnet solo se admite el USDC oficial.");
  }
  return {
    red,
    esMainnet,
    usdcMint,
    rpcUrl:
      process.env.SOLANA_RPC_URL || `https://api.${red}.solana.com`,
    /** Jupiter solo tiene liquidez en mainnet. */
    swapDisponible: esMainnet,
  };
}

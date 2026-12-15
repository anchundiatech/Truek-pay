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
    throw new Error("SOLANA_NETWORK must be devnet or mainnet-beta.");
  }
  const esMainnet = red === "mainnet-beta";
  // Operar con dinero real exige una autorización explícita.
  if (esMainnet && process.env.ALLOW_MAINNET !== "true") {
    throw new Error("Mainnet is disabled: ALLOW_MAINNET=true is missing.");
  }
  const usdcMint = process.env.USDC_MINT || USDC_OFICIAL[red];
  if (esMainnet && usdcMint !== USDC_OFICIAL[red]) {
    throw new Error("Mainnet only accepts the official USDC.");
  }
  return {
    red,
    esMainnet,
    usdcMint,
    rpcUrl:
      process.env.SOLANA_RPC_URL || `https://api.${red}.solana.com`,
    /**
     * SOL -> USDC: Jupiter en mainnet; en devnet, un pool de Orca que solo
     * existe para el USDC de Circle.
     */
    swapDisponible: esMainnet || usdcMint === USDC_OFICIAL.devnet,
  };
}

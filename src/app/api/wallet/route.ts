import { PublicKey } from "@solana/web3.js";
import { getConnection } from "@/lib/server/aportes";
import { getConfig } from "@/lib/server/config";
import { respond } from "@/lib/server/http";
import { requireUser } from "@/lib/server/usuarios";

/** Saldos de la wallet del usuario en sesión. */
export function GET(peticion: Request) {
  return respond(async () => {
    const { walletAddress } = await requireUser(peticion);
    const { red, usdcMint } = getConfig();
    if (!walletAddress) return { network: red, address: null };
    const duenio = new PublicKey(walletAddress);
    const rpc = getConnection();
    const [lamports, cuentas] = await Promise.all([
      rpc.getBalance(duenio),
      rpc.getParsedTokenAccountsByOwner(duenio, {
        mint: new PublicKey(usdcMint),
      }),
    ]);
    const usdc = cuentas.value.reduce(
      (total, c) =>
        total + Number(c.account.data.parsed.info.tokenAmount.amount),
      0,
    );
    return { network: red, address: walletAddress, lamports, usdc };
  });
}

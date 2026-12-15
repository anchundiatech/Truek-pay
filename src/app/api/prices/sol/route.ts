import { getSolPrice } from "@/lib/coingecko";
import { toUnits } from "@/lib/montos";
import { respond } from "@/lib/server/http";
import { getLamportsFor, getSwapRate } from "@/lib/server/intercambio";

export function GET(peticion?: Request) {
  return respond(async () => {
    const { precio, fecha, fuente } = await getSolPrice();
    // Con `?usdc=25`, cuánto SOL hay que cambiar ahora para aportar ese monto.
    const usdc = toUnits(
      (peticion && new URL(peticion.url).searchParams.get("usdc")) || "",
    );
    return {
      usd: precio,
      fetchedAt: fecha.toISOString(),
      source: fuente,
      /** USDC por SOL al que se haría un cambio en esta red. */
      swapRate: await getSwapRate().catch(() => null),
      lamports: usdc ? Number(await getLamportsFor(usdc).catch(() => 0)) || null : null,
    };
  });
}

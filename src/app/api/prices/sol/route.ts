import { getSolPrice } from "@/lib/coingecko";
import { respond } from "@/lib/server/http";

export function GET() {
  return respond(async () => {
    const { precio, fecha, fuente } = await getSolPrice();
    return { usd: precio, fetchedAt: fecha.toISOString(), source: fuente };
  });
}

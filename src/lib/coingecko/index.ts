import "server-only";
import { db } from "@/lib/server/db";
import { ErrorApi } from "@/lib/server/errores";

const URL_PRECIO =
  "https://api.coingecko.com/api/v3/simple/price?ids=solana&vs_currencies=usd";
/** Un precio se reutiliza durante este tiempo. */
const FRESCO_MS = 60_000;
/** Si CoinGecko falla, no se cotiza con un precio más viejo que esto. */
const MAXIMO_MS = 5 * 60_000;

export interface PrecioSol {
  precio: number;
  fecha: Date;
  fuente: "coingecko";
}

async function fetchPrice(): Promise<number> {
  const clave = process.env.COINGECKO_API_KEY;
  const respuesta = await fetch(URL_PRECIO, {
    headers: {
      accept: "application/json",
      "user-agent": "price-client/1.0",
      ...(clave ? { "x-cg-demo-api-key": clave } : {}),
    },
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  if (!respuesta.ok) throw new Error(`CoinGecko ${respuesta.status}`);
  const precio = (await respuesta.json())?.solana?.usd;
  if (typeof precio !== "number" || !(precio > 0)) {
    throw new Error("CoinGecko no devolvió un precio.");
  }
  return precio;
}

/**
 * Precio SOL/USD. La caché es la propia tabla PriceSnapshot, así que la
 * comparten todas las instancias del servidor.
 */
export async function getSolPrice(ahora = Date.now()): Promise<PrecioSol> {
  const ultimo = await db().priceSnapshot.findFirst({
    where: { tokenId: "solana", currency: "usd" },
    orderBy: { fetchedAt: "desc" },
  });
  const guardado = ultimo && {
    precio: Number(ultimo.price),
    fecha: ultimo.fetchedAt,
    fuente: "coingecko" as const,
  };
  if (guardado && ahora - guardado.fecha.getTime() < FRESCO_MS) {
    return guardado;
  }

  try {
    const precio = await fetchPrice();
    const nuevo = await db().priceSnapshot.create({
      data: {
        tokenId: "solana",
        currency: "usd",
        price: precio,
        source: "coingecko",
        fetchedAt: new Date(ahora),
      },
    });
    return { precio, fecha: nuevo.fetchedAt, fuente: "coingecko" };
  } catch {
    if (guardado && ahora - guardado.fecha.getTime() < MAXIMO_MS) {
      return guardado;
    }
    throw new ErrorApi(503, "No pudimos obtener el precio de SOL. Inténtalo en un momento.");
  }
}

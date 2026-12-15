import { fromUnits, toLamports, toUnits } from "@/lib/montos";

/**
 * Enlace Solana Pay para el QR de una colecta (https://docs.solanapay.com/spec).
 * Con la app en https es una transaction request: la wallet pide la transacción
 * a la app. Sin https la wallet no puede llamarla, así que es una transfer
 * request, que no necesita servidor. Se paga en SOL; `amount` es su valor en
 * USDC. `null` si el monto no es válido o falta el precio.
 */
export function buildPayLink({
  appUrl,
  colectaId,
  transferUrl,
  amount,
  solPrice,
}: {
  appUrl: string;
  colectaId: string;
  transferUrl: string;
  amount: string;
  /** USD por SOL; solo se usa sin https (con https convierte el servidor). */
  solPrice: number | null;
}): string | null {
  const unidades = toUnits(amount);
  if (unidades === null || unidades < BigInt(10_000)) return null;
  const monto = fromUnits(unidades);
  const { protocol, origin } = new URL(appUrl);
  if (protocol !== "https:") {
    if (!solPrice) return null;
    return `${transferUrl}&amount=${fromUnits(toLamports(unidades, solPrice), 9)}`;
  }
  // El enlace lleva parámetros, así que va codificado.
  return `solana:${encodeURIComponent(`${origin}/api/collections/${colectaId}/pay?amount=${monto}`)}`;
}

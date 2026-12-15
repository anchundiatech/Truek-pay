import { fromUnits, toUnits } from "@/lib/montos";

/**
 * Enlace Solana Pay para el QR de una colecta (https://docs.solanapay.com/spec).
 * Con la app en https es una transaction request: la wallet pide la transacción
 * a la app. Sin https la wallet no puede llamarla, así que es una transfer
 * request, que no necesita servidor. `null` si el monto (USDC) no es válido.
 */
export function buildPayLink({
  appUrl,
  colectaId,
  transferUrl,
  amount,
}: {
  appUrl: string;
  colectaId: string;
  transferUrl: string;
  amount: string;
}): string | null {
  const unidades = toUnits(amount);
  if (unidades === null || unidades < BigInt(10_000)) return null;
  const monto = fromUnits(unidades);
  const { protocol, origin } = new URL(appUrl);
  if (protocol !== "https:") return `${transferUrl}&amount=${monto}`;
  // El enlace lleva parámetros, así que va codificado.
  return `solana:${encodeURIComponent(`${origin}/api/collections/${colectaId}/pay?amount=${monto}`)}`;
}

/** Convierte "12.5" en 12500000n (con 6 decimales). `null` si no es válido. */
export function toUnits(texto: string, decimales = 6): bigint | null {
  const limpio = texto.trim();
  if (!/^\d{1,12}(\.\d+)?$/.test(limpio)) return null;
  const [entero, decimal = ""] = limpio.split(".");
  if (decimal.length > decimales) return null;
  const unidades = BigInt(entero + decimal.padEnd(decimales, "0"));
  return unidades > BigInt(0) ? unidades : null;
}

export function fromUnits(unidades: bigint | number, decimales = 6): string {
  const texto = unidades.toString().padStart(decimales + 1, "0");
  const entero = texto.slice(0, -decimales);
  const decimal = texto.slice(-decimales).replace(/0+$/, "");
  return decimal ? `${entero}.${decimal}` : entero;
}

/** Cuota de cada persona, redondeada al centavo hacia arriba para llegar a la meta. */
export function splitAmount(total: number, personas: number): string {
  return fromUnits(Math.ceil(total / personas / 10_000) * 10_000);
}

/** Lamports que valen `usdc` (millonésimas) al precio dado en USD por SOL. */
export const toLamports = (usdc: bigint, precio: number) =>
  BigInt(Math.ceil((Number(usdc) * 1000) / precio));

export const formatUsd = (millonesimas: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(
    millonesimas / 1e6,
  );

export const shorten = (direccion: string) =>
  `${direccion.slice(0, 4)}…${direccion.slice(-4)}`;

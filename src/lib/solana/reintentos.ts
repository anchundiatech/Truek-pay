/**
 * Algunas rutas de Jupiter fallan al simular (por ejemplo, un mercado con una
 * cuenta congelada). Se vuelve a pedir ruta sin los mercados que fallaron.
 */
export async function retryUntilSimulates<
  T extends { viable: boolean; mercados: string[] },
>(
  attempt: (excluir: string[]) => Promise<T>,
  pausaMs = 2000, // sin clave, Jupiter admite una petición cada 2 segundos
  intentos = 3,
): Promise<T> {
  const excluir: string[] = [];
  for (let i = 1; ; i++) {
    const resultado = await attempt(excluir);
    if (resultado.viable || i >= intentos || !resultado.mercados.length) {
      return resultado;
    }
    excluir.push(...resultado.mercados);
    await new Promise((r) => setTimeout(r, pausaMs));
  }
}

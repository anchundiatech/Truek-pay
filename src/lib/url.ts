/** URL pública de la app, para enlaces canónicos y vistas previas. */
export function getAppUrl(): string {
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  return (
    process.env.NEXT_PUBLIC_APP_URL ||
    (vercel ? `https://${vercel}` : "http://localhost:3000")
  ).replace(/\/$/, "");
}

/** Solo rutas internas, para no redirigir a otro sitio tras iniciar sesión. */
export const safePath = (destino: string | null) =>
  destino && /^\/(?![/\\])/.test(destino) ? destino : "/dashboard";

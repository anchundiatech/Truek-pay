import { buildWalletPayment } from "@/lib/server/aportes";
import { readBody, respond } from "@/lib/server/http";
import { getAppUrl } from "@/lib/url";

// Pago sin sesión: lo usan la página de la colecta y las wallets que escanean
// el QR (transaction request de Solana Pay, desde cualquier origen).
const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, POST, OPTIONS",
  "access-control-allow-headers": "content-type, accept-encoding",
};

async function forWallet(respuesta: Promise<Response>) {
  const r = await respuesta;
  if (r.ok) {
    for (const [clave, valor] of Object.entries(CORS)) r.headers.set(clave, valor);
    return r;
  }
  // La especificación muestra al usuario el campo `message`.
  const { error } = await r.json();
  return Response.json({ error, message: error }, { status: r.status, headers: CORS });
}

export function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS });
}

export function GET(peticion: Request) {
  const app = getAppUrl();
  const origen = app.startsWith("https://") ? app : new URL(peticion.url).origin;
  return forWallet(
    respond(async () => ({ label: "TRUEK PAY", icon: `${origen}/icon.svg` })),
  );
}

export function POST(
  peticion: Request,
  { params }: RouteContext<"/api/collections/[key]/pay">,
) {
  return forWallet(
    respond(async () => {
      const { key } = await params;
      // La wallet solo envía `account`; el monto viaja en el enlace del QR.
      const amount = new URL(peticion.url).searchParams.get("amount");
      const cuerpo = (await readBody(peticion)) as object | null;
      return buildWalletPayment(key, { amount, ...cuerpo });
    }),
  );
}

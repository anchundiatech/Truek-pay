import "server-only";
import { PrivyClient, verifyAccessToken } from "@privy-io/node";
import { ErrorApi } from "@/lib/server/errores";

function getCredentials() {
  const appId = process.env.NEXT_PUBLIC_PRIVY_APP_ID;
  const appSecret = process.env.PRIVY_APP_SECRET;
  if (!appId || !appSecret) {
    throw new ErrorApi(503, "El inicio de sesión no está configurado.");
  }
  return { appId, appSecret };
}

let cliente: PrivyClient | undefined;
function getPrivyClient() {
  return (cliente ??= new PrivyClient({
    ...getCredentials(),
    jwtVerificationKey: process.env.PRIVY_VERIFICATION_KEY || undefined,
  }));
}

/** Valida el token de acceso y devuelve el id de usuario de Privy. */
export async function verifyToken(token: string): Promise<string> {
  const { appId } = getCredentials();
  const clave = process.env.PRIVY_VERIFICATION_KEY;
  try {
    const datos = clave
      ? await verifyAccessToken({
          access_token: token,
          app_id: appId,
          verification_key: clave.replaceAll("\\n", "\n"),
        })
      : await getPrivyClient().utils().auth().verifyAccessToken(token);
    return datos.user_id;
  } catch {
    throw new ErrorApi(401, "Tu sesión no es válida. Vuelve a iniciar sesión.");
  }
}

export interface PerfilPrivy {
  email: string | null;
  phone: string | null;
  walletAddress: string | null;
}

/** Datos de la cuenta leídos de Privy, no enviados por el navegador. */
export async function getPrivyProfile(privyUserId: string): Promise<PerfilPrivy> {
  const usuario = await getPrivyClient().users()._get(privyUserId);
  const perfil: PerfilPrivy = { email: null, phone: null, walletAddress: null };
  for (const cuenta of usuario.linked_accounts) {
    if (cuenta.type === "email") perfil.email = cuenta.address;
    if (cuenta.type === "phone") {
      perfil.phone = cuenta.phoneNumber;
    }
    if (cuenta.type === "wallet" && cuenta.chain_type === "solana") {
      // La wallet integrada tiene preferencia sobre una externa.
      const integrada = cuenta.connector_type === "embedded";
      if (integrada || !perfil.walletAddress) {
        perfil.walletAddress = cuenta.address;
      }
    }
  }
  return perfil;
}

import { confirmContribution } from "@/lib/server/aportes";
import { readBody, respond } from "@/lib/server/http";
import { requireUser } from "@/lib/server/usuarios";

export function POST(peticion: Request) {
  return respond(async () => {
    const usuario = await requireUser(peticion);
    return confirmContribution(usuario, await readBody(peticion));
  });
}

import { getHistory, prepareContribution } from "@/lib/server/aportes";
import { readBody, respond } from "@/lib/server/http";
import { requireUser } from "@/lib/server/usuarios";

export function GET(peticion: Request) {
  return respond(async () => getHistory(await requireUser(peticion)));
}

export function POST(peticion: Request) {
  return respond(async () => {
    const usuario = await requireUser(peticion);
    return prepareContribution(usuario, await readBody(peticion));
  }, 201);
}

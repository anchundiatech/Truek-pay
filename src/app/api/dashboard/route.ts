import { getDashboard } from "@/lib/server/colectas";
import { respond } from "@/lib/server/http";
import { requireUser } from "@/lib/server/usuarios";

export function GET(peticion: Request) {
  return respond(async () => getDashboard(await requireUser(peticion)));
}

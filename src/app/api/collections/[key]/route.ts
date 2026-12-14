import {
  toDto,
  deleteCollection,
  findCollection,
  updateCollection,
} from "@/lib/server/colectas";
import { readBody, respond } from "@/lib/server/http";
import { requireUser, getOptionalUser } from "@/lib/server/usuarios";

type Contexto = RouteContext<"/api/collections/[key]">;

/** Público. `key` es el slug o el id. */
export function GET(peticion: Request, { params }: Contexto) {
  return respond(async () => {
    const { key } = await params;
    return toDto(await findCollection(key), await getOptionalUser(peticion));
  });
}

export function PATCH(peticion: Request, { params }: Contexto) {
  return respond(async () => {
    const usuario = await requireUser(peticion);
    const { key } = await params;
    return updateCollection(usuario, key, await readBody(peticion));
  });
}

export function DELETE(peticion: Request, { params }: Contexto) {
  return respond(async () => {
    const usuario = await requireUser(peticion);
    return deleteCollection(usuario, (await params).key);
  });
}

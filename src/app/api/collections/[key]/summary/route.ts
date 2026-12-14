import { reconcile } from "@/lib/server/aportes";
import { toDto, listCollectionContributions, findCollection } from "@/lib/server/colectas";
import { getConfig } from "@/lib/server/config";
import { respond } from "@/lib/server/http";
import { getOptionalUser } from "@/lib/server/usuarios";

/** Estado verificado de la colecta; antes revisa los pagos pendientes. */
export function GET(
  peticion: Request,
  { params }: RouteContext<"/api/collections/[key]/summary">,
) {
  return respond(async () => {
    const { id } = await findCollection((await params).key);
    await reconcile(id);
    return {
      network: getConfig().red,
      collection: await toDto(
        await findCollection(id),
        await getOptionalUser(peticion),
      ),
      contributions: await listCollectionContributions(id),
    };
  });
}

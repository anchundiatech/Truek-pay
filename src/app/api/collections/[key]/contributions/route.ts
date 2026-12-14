import { listCollectionContributions } from "@/lib/server/colectas";
import { respond } from "@/lib/server/http";

export function GET(
  _peticion: Request,
  { params }: RouteContext<"/api/collections/[key]/contributions">,
) {
  return respond(async () => listCollectionContributions((await params).key));
}

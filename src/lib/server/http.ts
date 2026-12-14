import "server-only";
import { connection } from "next/server";
import { z } from "zod";
import { ErrorApi } from "./errores";

/** Ejecuta un Route Handler y traduce los errores a JSON. */
export async function respond(
  action: () => Promise<unknown>,
  estado = 200,
): Promise<Response> {
  await connection(); // nunca se prerenderiza
  try {
    return Response.json(await action(), {
      status: estado,
      headers: { "cache-control": "no-store" },
    });
  } catch (error) {
    if (error instanceof ErrorApi) {
      return Response.json({ error: error.message }, { status: error.estado });
    }
    if (error instanceof z.ZodError) {
      return Response.json({ error: error.issues[0].message }, { status: 400 });
    }
    console.error(error);
    return Response.json(
      { error: "Algo salió mal. Inténtalo de nuevo." },
      { status: 500 },
    );
  }
}

export async function readBody(peticion: Request): Promise<unknown> {
  try {
    return await peticion.json();
  } catch {
    throw new ErrorApi(400, "La petición no es válida.");
  }
}

import { ImageResponse } from "next/og";
import { connection } from "next/server";
import { db } from "@/lib/server/db";
import { formatUsd } from "@/lib/montos";

/** Vista previa para redes. No descarga imágenes externas. */
export async function GET(
  _peticion: Request,
  { params }: RouteContext<"/api/og/[slug]">,
) {
  await connection();
  const { slug } = await params;
  const c = await db().collection.findUnique({ where: { slug } });
  if (!c) return new Response("Not found", { status: 404 });
  const avance = Number((c.totalUsdc * BigInt(100)) / c.goalUsd);

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: 72,
          background: "#FFF6EC",
          color: "#0B1B3A",
        }}
      >
        <div style={{ display: "flex", fontSize: 40, fontWeight: 700 }}>
          truek<span style={{ color: "#FF6B4A", marginLeft: 12 }}>pay</span>
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", fontSize: 76, fontWeight: 700 }}>
            {c.title}
          </div>
          <div style={{ display: "flex", fontSize: 36, marginTop: 24 }}>
            {`${formatUsd(Number(c.totalUsdc))} of ${formatUsd(Number(c.goalUsd))}`}
          </div>
          <div
            style={{
              display: "flex",
              height: 28,
              marginTop: 24,
              borderRadius: 14,
              background: "#E8DDCE",
            }}
          >
            <div
              style={{
                width: `${Math.min(avance, 100)}%`,
                borderRadius: 14,
                background: "#FF6B4A",
              }}
            />
          </div>
        </div>
        <div style={{ display: "flex", fontSize: 30, opacity: 0.7 }}>
          Together we do more
        </div>
      </div>
    ),
    { width: 1200, height: 630 },
  );
}

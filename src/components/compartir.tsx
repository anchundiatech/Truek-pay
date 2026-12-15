"use client";

import { useRef, useState } from "react";
import { Copy, Download, MessageCircle, QrCode, Share2 } from "lucide-react";
import { useQuery } from "@/lib/api";
import { fromUnits, toLamports, toUnits } from "@/lib/montos";
import { buildPayLink } from "@/lib/solana/pay-url";
import { QrCodeImage } from "./codigo-qr";

export function Share({
  url,
  titulo,
  colectaId,
  payUrl,
  share,
}: {
  url: string;
  titulo: string;
  colectaId: string;
  payUrl: string | null;
  share: string | null;
}) {
  const [showQr, setShowQr] = useState(false);
  const caja = useRef<HTMLDivElement>(null);
  const [notice, setNotice] = useState("");
  const texto = `Contribute to "${titulo}" on TRUEK PAY`;
  const [modo, setModo] = useState<"pagar" | "abrir">("pagar");
  const [typed, setAmount] = useState<string | null>(null);
  const amount = typed ?? share ?? "";
  const pagar = modo === "pagar" && payUrl !== null;
  const precio = useQuery<{ usd: number }>("/api/prices/sol").datos?.usd ?? null;
  const valor = toUnits(amount);
  const enSol = valor && precio ? fromUnits(toLamports(valor, precio), 9) : null;
  const enlacePago = payUrl
    ? buildPayLink({ appUrl: url, colectaId, transferUrl: payUrl, amount, solPrice: precio })
    : null;
  const qr = pagar ? enlacePago : url;

  /** Convierte el QR en una imagen para enviarla por chat. */
  async function sendImage(svg: SVGSVGElement) {
    const imagen = new Image();
    imagen.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
      new XMLSerializer().serializeToString(svg),
    )}`;
    await imagen.decode();
    const lienzo = document.createElement("canvas");
    lienzo.width = lienzo.height = 800;
    const ctx = lienzo.getContext("2d")!;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, 800, 800);
    ctx.drawImage(imagen, 40, 40, 720, 720);
    const blob = await new Promise<Blob>((ok) => lienzo.toBlob((b) => ok(b!)));
    const archivo = new File([blob], "truek-pay-qr.png", { type: "image/png" });
    if (navigator.canShare?.({ files: [archivo] })) {
      await navigator.share({ files: [archivo], text: texto }).catch(() => {});
      return;
    }
    const enlace = document.createElement("a");
    enlace.href = URL.createObjectURL(archivo);
    enlace.download = archivo.name;
    enlace.click();
    URL.revokeObjectURL(enlace.href);
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setNotice("Link copied");
    } catch {
      setNotice(`Copy this link: ${url}`);
    }
  }

  return (
    <div>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn" onClick={copy}>
          <Copy size={18} strokeWidth={1.5} />
          Copy link
        </button>
        <a
          className="btn"
          href={`https://wa.me/?text=${encodeURIComponent(`${texto}: ${url}`)}`}
          target="_blank"
          rel="noreferrer"
        >
          <MessageCircle size={18} strokeWidth={1.5} />
          WhatsApp
        </a>
        <button
          type="button"
          className="btn"
          aria-expanded={showQr}
          onClick={() => setShowQr((v) => !v)}
        >
          <QrCode size={18} strokeWidth={1.5} />
          QR code
        </button>
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => {
            if (navigator.share) {
              navigator.share({ title: titulo, text: texto, url }).catch(() => {});
            } else {
              void copy();
            }
          }}
        >
          <Share2 size={18} strokeWidth={1.5} />
          Share
        </button>
      </div>
      <p role="status" className="mt-2 text-xs break-all opacity-70">
        {notice}
      </p>
      {showQr && (
        <div ref={caja} className="text-center">
          {payUrl && (
            <div role="group" aria-label="QR type" className="join mt-3">
              {(["pagar", "abrir"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  aria-pressed={modo === m}
                  className={`btn btn-sm join-item ${modo === m ? "btn-primary" : ""}`}
                  onClick={() => setModo(m)}
                >
                  {m === "pagar" ? "Solana Pay" : "Open page"}
                </button>
              ))}
            </div>
          )}
          {pagar && (
            <label className="input input-sm mx-auto mt-3 flex w-fit">
              <span className="label">Amount each</span>
              <input
                type="number"
                min="0.01"
                step="0.01"
                inputMode="decimal"
                className="w-24"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
              <span className="text-xs font-semibold opacity-70">USDC</span>
            </label>
          )}
          {qr && (
            <QrCodeImage
              valor={qr}
              titulo={pagar ? "Solana Pay QR code" : "Collection page QR code"}
            />
          )}
          {pagar && qr && !url.startsWith("https:") && (
            <p className="mt-2 text-xs font-semibold">
              Testing on devnet? Switch the wallet to devnet first: this QR does not
              set the network, so a mainnet wallet would send real SOL.
            </p>
          )}
          <p className="mt-2 text-xs opacity-70">
            {!pagar
              ? "Scan with your phone camera to open this page."
              : qr
                ? `Each friend sends about ${enSol} SOL. Scan with the scanner inside the wallet, on the same network as this app.`
                : "Enter how much each friend pays to create the QR code."}
          </p>
          <button
            type="button"
            disabled={!qr}
            className="btn btn-sm mt-3"
            onClick={() => {
              const svg = caja.current?.querySelector<SVGSVGElement>("svg[role='img']");
              if (svg) void sendImage(svg);
            }}
          >
            <Download size={16} strokeWidth={1.5} />
            Send QR image
          </button>
        </div>
      )}
    </div>
  );
}

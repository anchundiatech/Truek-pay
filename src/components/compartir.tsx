"use client";

import { useState } from "react";
import { Copy, MessageCircle, QrCode, Share2 } from "lucide-react";
import { QrCodeImage } from "./codigo-qr";

export function Share({ url, titulo }: { url: string; titulo: string }) {
  const [showQr, setShowQr] = useState(false);
  const [notice, setNotice] = useState("");
  const texto = `Aporta a "${titulo}" en TRUEK PAY`;

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setNotice("Enlace copiado.");
    } catch {
      setNotice(`Copia este enlace: ${url}`);
    }
  }

  return (
    <div>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn rounded-xl" onClick={copy}>
          <Copy size={17} />
          Copiar enlace
        </button>
        <a
          className="btn rounded-xl"
          href={`https://wa.me/?text=${encodeURIComponent(`${texto}: ${url}`)}`}
          target="_blank"
          rel="noreferrer"
        >
          <MessageCircle size={17} />
          WhatsApp
        </a>
        <button
          type="button"
          className="btn rounded-xl"
          aria-expanded={showQr}
          onClick={() => setShowQr((v) => !v)}
        >
          <QrCode size={17} />
          Código QR
        </button>
        <button
          type="button"
          className="btn btn-ghost rounded-xl"
          onClick={() => {
            if (navigator.share) {
              navigator.share({ title: titulo, text: texto, url }).catch(() => {});
            } else {
              void copy();
            }
          }}
        >
          <Share2 size={17} />
          Compartir
        </button>
      </div>
      <p role="status" className="mt-2 text-xs break-all opacity-70">
        {notice}
      </p>
      {showQr && <QrCodeImage valor={url} titulo="QR de la colecta" />}
    </div>
  );
}

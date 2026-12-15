"use client";

// Aporte sin cuenta: escanear el QR de Solana Pay, o firmar con la wallet de
// este navegador. Con SOL, la transacción lo cambia a USDC.
import { useState } from "react";
import { Send } from "lucide-react";
import { getErrorMessage, useQuery } from "@/lib/api";
import { fromUnits, toUnits } from "@/lib/montos";
import { buildPayLink } from "@/lib/solana/pay-url";
import { connectExternalWallet, useExternalWallets } from "@/lib/wallet-externa";
import type { Red } from "@/lib/tipos";
import { Notice } from "./aviso";
import { QrCodeImage } from "./codigo-qr";

export function WalletPayment({
  colectaId,
  url,
  payUrl,
  share,
  red,
  onConfirm,
}: {
  colectaId: string;
  url: string;
  /** Transfer request de Solana Pay en USDC, sin monto. */
  payUrl: string | null;
  /** Cuota de cada persona; el monto sale ya escrito. */
  share: string | null;
  /** Red de la app; los avisos de pruebas solo salen en devnet. */
  red: Red;
  onConfirm: () => void;
}) {
  const wallets = useExternalWallets();
  const hayWallet = wallets.length > 0;
  const [amount, setAmount] = useState(share ?? "");
  const [token, setToken] = useState<"USDC" | "SOL">("USDC");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [recibo, setRecibo] = useState<{ firma: string; red: Red } | null>(null);
  const [confirmado, setConfirmado] = useState(false);
  const precio = useQuery<{
    usd: number;
    fetchedAt: string;
    swapRate: number | null;
    lamports: number | null;
  }>(
    token === "SOL" && toUnits(amount)
      ? `/api/prices/sol?usdc=${encodeURIComponent(amount)}`
      : null,
  ).datos;

  async function pay(evento: React.SubmitEvent) {
    evento.preventDefault();
    // El botón pulsado dice con qué wallet pagar.
    const elegida = (evento.nativeEvent as SubmitEvent).submitter?.getAttribute("value");
    setBusy(true);
    setError(null);
    setRecibo(null);
    setConfirmado(false);
    try {
      const wallet = await connectExternalWallet(elegida ?? undefined);
      const respuesta = await fetch(`/api/collections/${colectaId}/pay`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ account: wallet.direccion, amount, token }),
      });
      const datos = await respuesta.json();
      if (!respuesta.ok) throw new Error(datos.error);
      const firmada = await wallet.sign(datos.transaction);

      // La envía esta página, así llega a la red de la app aunque la wallet use otra.
      const { Connection, clusterApiUrl } = await import("@solana/web3.js");
      const redPago = datos.network as Red;
      const rpc = new Connection(clusterApiUrl(redPago), "confirmed");
      const firma = await rpc.sendRawTransaction(
        Uint8Array.from(atob(firmada), (c) => c.charCodeAt(0)),
      );
      setRecibo({ firma, red: redPago });
      const { value } = await rpc.confirmTransaction(
        {
          signature: firma,
          blockhash: datos.blockhash,
          lastValidBlockHeight: datos.lastValidBlockHeight,
        },
        "confirmed",
      );
      if (value.err) throw new Error("The network rejected the transaction.");
      setConfirmado(true);
      setAmount(share ?? "");
      onConfirm();
    } catch (e) {
      setError(getErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  const enSol = precio?.lamports ? fromUnits(precio.lamports, 9) : null;

  const qr =
    payUrl && token === "USDC"
      ? buildPayLink({ appUrl: url, colectaId, transferUrl: payUrl, amount })
      : null;
  const destino = encodeURIComponent(url);

  return (
    <div>
      <div role="group" aria-label="Currency" className="join mb-3">
        {(["USDC", "SOL"] as const).map((t) => (
          <button
            key={t}
            type="button"
            aria-pressed={token === t}
            className={`btn btn-sm join-item ${token === t ? "btn-primary" : ""}`}
            onClick={() => setToken(t)}
          >
            Pay with {t}
          </button>
        ))}
      </div>
      <form onSubmit={pay} className="flex flex-wrap gap-3">
        <label className="input">
          <input
            type="number"
            required
            min="0.01"
            step="0.01"
            inputMode="decimal"
            aria-label="Amount in USDC"
            placeholder="10.00"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
          <span className="text-xs font-semibold opacity-70">USDC</span>
        </label>
        {wallets.map((nombre) => (
          <button
            key={nombre}
            type="submit"
            value={nombre}
            className="btn btn-primary"
            disabled={busy}
          >
            {busy ? (
              <span className="loading loading-spinner loading-sm" />
            ) : (
              <Send size={18} strokeWidth={1.5} />
            )}
            Contribute with {nombre}
          </button>
        ))}
      </form>
      <div className="mt-3">
        {error && <Notice>{error}</Notice>}
        {recibo && (
          <Notice tipo={confirmado ? "ok" : "info"}>
            {confirmado
              ? "Thanks. Your contribution is confirmed."
              : "Sent. Check the transaction before you pay again."}{" "}
            <a
              className="link"
              href={`https://explorer.solana.com/tx/${recibo.firma}${recibo.red === "devnet" ? "?cluster=devnet" : ""}`}
              target="_blank"
              rel="noreferrer"
            >
              View receipt
            </a>
          </Notice>
        )}
      </div>
      {token === "SOL" && (
        <p className="mt-2 text-sm opacity-70">
          {enSol && precio
            ? `About ${enSol} SOL is swapped to USDC in the same transaction, at about ${precio.swapRate?.toFixed(2)} USDC per SOL. Market price (CoinGecko, ${new Date(precio.fetchedAt).toLocaleTimeString("en-US")}): $${precio.usd}. On devnet the swap uses a small Orca test pool.`
            : "Your SOL is swapped to USDC in the same transaction."}
        </p>
      )}
      {token === "USDC" &&
        (qr ? (
          <div className="mt-5 text-center">
            <QrCodeImage valor={qr} titulo="Solana Pay QR code" />
            <p className="mt-2 text-sm opacity-70">
              Scan with the scanner inside your wallet. No account needed.
              {red === "devnet" && " While testing, set the wallet to devnet first."}
            </p>
            <a className="btn btn-ghost btn-sm mt-2" href={qr}>
              Open in my wallet
            </a>
          </div>
        ) : (
          <p className="mt-4 text-sm font-medium">
            Enter an amount to show the QR code
          </p>
        ))}
      {!hayWallet && (
        <div className="mt-6 text-center">
          <p className="text-sm opacity-70">
            {token === "SOL"
              ? "To pay with SOL, open this page inside your wallet"
              : "Or open this page inside your wallet"}
          </p>
          <div className="mt-2 flex flex-wrap justify-center gap-3">
            <a className="btn btn-sm" href={`https://phantom.app/ul/browse/${destino}?ref=${destino}`}>
              Open in Phantom
            </a>
            <a className="btn btn-sm" href={`https://solflare.com/ul/v1/browse/${destino}?ref=${destino}`}>
              Open in Solflare
            </a>
          </div>
        </div>
      )}
    </div>
  );
}

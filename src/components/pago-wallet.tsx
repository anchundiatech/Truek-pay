"use client";

// Aporte sin cuenta: conectar la wallet, firmar y enviar.
import { useState } from "react";
import { Send } from "lucide-react";
import { getErrorMessage, useQuery } from "@/lib/api";
import { fromUnits, toLamports, toUnits } from "@/lib/montos";
import { connectExternalWallet, useExternalWallet } from "@/lib/wallet-externa";
import type { Red } from "@/lib/tipos";
import { Notice } from "./aviso";

export function WalletPayment({
  colectaId,
  url,
  share,
  onConfirm,
}: {
  colectaId: string;
  url: string;
  /** Cuota de cada persona; el monto sale ya escrito. */
  share: string | null;
  onConfirm: () => void;
}) {
  const hayWallet = useExternalWallet();
  const precio = useQuery<{ usd: number }>("/api/prices/sol").datos?.usd;
  const [amount, setAmount] = useState(share ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [recibo, setRecibo] = useState<{ firma: string; red: Red } | null>(null);
  const [confirmado, setConfirmado] = useState(false);

  async function pay(evento: React.SubmitEvent) {
    evento.preventDefault();
    setBusy(true);
    setError(null);
    setRecibo(null);
    setConfirmado(false);
    try {
      const wallet = await connectExternalWallet();
      const respuesta = await fetch(`/api/collections/${colectaId}/pay`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ account: wallet.direccion, amount }),
      });
      const datos = await respuesta.json();
      if (!respuesta.ok) throw new Error(datos.error);
      const firmada = await wallet.sign(datos.transaction);

      // La envía esta página, así llega a la red de la app aunque la wallet use otra.
      const { Connection, clusterApiUrl } = await import("@solana/web3.js");
      const red = datos.network as Red;
      const rpc = new Connection(clusterApiUrl(red), "confirmed");
      const firma = await rpc.sendRawTransaction(
        Uint8Array.from(atob(firmada), (c) => c.charCodeAt(0)),
      );
      setRecibo({ firma, red });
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

  const valor = toUnits(amount);
  const enSol = valor && precio ? fromUnits(toLamports(valor, precio), 9) : null;

  if (!hayWallet) {
    const destino = encodeURIComponent(url);
    return (
      <div>
        <p className="text-sm">Open this page inside your wallet to contribute.</p>
        <div className="mt-3 flex flex-wrap gap-3">
          <a className="btn btn-primary" href={`https://phantom.app/ul/browse/${destino}?ref=${destino}`}>
            Open in Phantom
          </a>
          <a className="btn" href={`https://solflare.com/ul/v1/browse/${destino}?ref=${destino}`}>
            Open in Solflare
          </a>
        </div>
      </div>
    );
  }

  return (
    <div>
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
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {busy ? (
            <span className="loading loading-spinner loading-sm" />
          ) : (
            <Send size={18} strokeWidth={1.5} />
          )}
          Contribute
        </button>
      </form>
      <p className="mt-2 text-sm opacity-70">
        {enSol
          ? `You send about ${enSol} SOL (CoinGecko price).`
          : "You pay in SOL; the amount is its value in USDC."}
      </p>
    </div>
  );
}

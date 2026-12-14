"use client";

// Único punto del navegador que habla con Privy.
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  type ReactNode,
} from "react";
import { PrivyProvider, usePrivy } from "@privy-io/react-auth";
import { useSignTransaction, useWallets } from "@privy-io/react-auth/solana";
import { createSolanaRpc, createSolanaRpcSubscriptions } from "@solana/kit";
import type { Red } from "@/lib/tipos";

export interface Sesion {
  /** `false` si falta NEXT_PUBLIC_PRIVY_APP_ID. */
  configurado: boolean;
  listo: boolean;
  autenticado: boolean;
  usuarioId: string | null;
  signIn(): void;
  signOut(): Promise<void>;
  getToken(): Promise<string | null>;
  /** Firma con la wallet indicada una transacción en base64. */
  signWithWallet(transaccion: string, direccion: string, red: Red): Promise<string>;
}

const sinConfigurar: Sesion = {
  configurado: false,
  listo: true,
  autenticado: false,
  usuarioId: null,
  signIn() {},
  async signOut() {},
  async getToken() {
    return null;
  },
  async signWithWallet() {
    throw new Error("El inicio de sesión no está configurado.");
  },
};

const Contexto = createContext<Sesion>(sinConfigurar);
export const useSession = () => useContext(Contexto);

function SessionBridge({ children }: { children: ReactNode }) {
  const { ready, authenticated, user, login, logout, getAccessToken } =
    usePrivy();
  const { wallets } = useWallets();
  const { signTransaction } = useSignTransaction();

  const signWithWallet = useCallback<Sesion["signWithWallet"]>(
    async (transaccion, direccion, red) => {
      const wallet = wallets.find((w) => w.address === direccion);
      if (!wallet) {
        throw new Error("No encontramos tu wallet. Vuelve a iniciar sesión.");
      }
      const { signedTransaction } = await signTransaction({
        transaction: Uint8Array.from(atob(transaccion), (c) => c.charCodeAt(0)),
        wallet,
        chain: red === "devnet" ? "solana:devnet" : "solana:mainnet",
      });
      return btoa(String.fromCharCode(...signedTransaction));
    },
    [wallets, signTransaction],
  );

  const sesion = useMemo<Sesion>(
    () => ({
      configurado: true,
      listo: ready,
      autenticado: authenticated,
      usuarioId: user?.id ?? null,
      signIn: () => login(),
      signOut: logout,
      getToken: getAccessToken,
      signWithWallet,
    }),
    [ready, authenticated, user?.id, login, logout, getAccessToken, signWithWallet],
  );

  return <Contexto.Provider value={sesion}>{children}</Contexto.Provider>;
}

const rpc = (url: string) => ({
  rpc: createSolanaRpc(url),
  rpcSubscriptions: createSolanaRpcSubscriptions(url.replace(/^http/, "ws")),
});

export function SessionProvider({ children }: { children: ReactNode }) {
  const appId = process.env.NEXT_PUBLIC_PRIVY_APP_ID;
  if (!appId) return <>{children}</>;
  return (
    <PrivyProvider
      appId={appId}
      config={{
        loginMethods: ["email"],
        appearance: {
          theme: "#fff6ec",
          accentColor: "#ff6b4a",
          walletChainType: "solana-only",
        },
        embeddedWallets: {
          solana: { createOnLogin: "users-without-wallets" },
        },
        solana: {
          rpcs: {
            "solana:devnet": rpc("https://api.devnet.solana.com"),
            "solana:mainnet": rpc("https://api.mainnet-beta.solana.com"),
          },
        },
      }}
    >
      <SessionBridge>{children}</SessionBridge>
    </PrivyProvider>
  );
}

"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Mail } from "lucide-react";
import { getErrorMessage, useApi } from "@/lib/api";
import { useSession } from "@/lib/auth/cliente";
import { safePath } from "@/lib/url";
import { Notice, Loading } from "./aviso";
import { Brand } from "./marca";

export function AuthScreen({ modo }: { modo: "login" | "register" }) {
  const { configurado, listo, autenticado, signIn } = useSession();
  const request = useApi();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const esRegistro = modo === "register";

  const [attempt, setAttempt] = useState(0);

  // Guarda la cuenta en la base de datos y sigue a donde se quería ir.
  useEffect(() => {
    if (!autenticado) return;
    request("/api/me", { method: "POST" }).then(
      () => {
        const destino = new URLSearchParams(window.location.search).get("next");
        router.replace(safePath(destino));
      },
      (e) => setError(getErrorMessage(e)),
    );
  }, [autenticado, attempt, request, router]);

  return (
    <main className="flex min-h-screen flex-1 flex-col items-center justify-center bg-base-100 p-6 text-base-content">
      <div className="w-full max-w-sm rounded-2xl border border-base-300 p-8 text-center">
        <div className="flex justify-center">
          <Brand href="/" />
        </div>
        <h1 className="mt-6 text-2xl font-semibold">
          {esRegistro ? "Create your account" : "Log in"}
        </h1>
        <p className="mt-2 mb-6 text-sm opacity-70">
          You only need your email. We send you a code and create your wallet automatically.
        </p>
        {error && (
          <Notice
            retry={() => {
              setError(null);
              setAttempt((n) => n + 1);
            }}
          >
            {error}
          </Notice>
        )}
        {!configurado ? (
          <Notice tipo="aviso">
            Sign-in is not configured. NEXT_PUBLIC_PRIVY_APP_ID is missing.
          </Notice>
        ) : !listo || (autenticado && !error) ? (
          <Loading />
        ) : (
          !autenticado && (
            <button
              type="button"
              className="btn btn-primary w-full"
              onClick={signIn}
            >
              <Mail size={18} strokeWidth={1.5} />
              {esRegistro ? "Sign up with email" : "Continue with email"}
            </button>
          )
        )}
        <p className="mt-6 text-sm">
          {esRegistro ? "Already have an account? " : "First time here? "}
          <Link className="link" href={esRegistro ? "/login" : "/register"}>
            {esRegistro ? "Log in" : "Sign up"}
          </Link>
        </p>
      </div>
    </main>
  );
}

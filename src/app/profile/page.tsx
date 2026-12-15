"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { Notice, Loading } from "@/components/aviso";
import { PageLayout } from "@/components/pagina";
import { getErrorMessage, useApi, useQuery } from "@/lib/api";
import { useSession } from "@/lib/auth/cliente";
import type { PerfilDto } from "@/lib/tipos";

export default function ProfilePage() {
  return (
    <PageLayout activo="perfil">
      <Content />
    </PageLayout>
  );
}

function Content() {
  const { datos, error, reload } = useQuery<PerfilDto>("/api/me");
  const { signOut } = useSession();
  const request = useApi();
  const router = useRouter();
  const [notice, setNotice] = useState<{ ok: boolean; texto: string } | null>(
    null,
  );

  async function save(evento: React.SubmitEvent<HTMLFormElement>) {
    evento.preventDefault();
    const displayName = String(
      new FormData(evento.currentTarget).get("displayName") ?? "",
    );
    try {
      await request("/api/me", { method: "PATCH", body: { displayName } });
      setNotice({ ok: true, texto: "Name saved" });
      reload();
    } catch (e) {
      setNotice({ ok: false, texto: getErrorMessage(e) });
    }
  }

  return (
    <div className="max-w-xl">
      <h1 className="mb-6 text-3xl font-semibold">My profile</h1>
      {error && <Notice retry={reload}>{error}</Notice>}
      {notice && <Notice tipo={notice.ok ? "ok" : "error"}>{notice.texto}</Notice>}
      {!datos ? (
        !error && <Loading />
      ) : (
        <>
          <dl className="space-y-3 rounded-2xl border border-base-300 p-6 text-sm">
            <div>
              <dt className="opacity-70">Email</dt>
              <dd className="font-semibold break-all">{datos.email ?? "—"}</dd>
            </div>
            {datos.phone && (
              <div>
                <dt className="opacity-70">Phone</dt>
                <dd className="font-semibold">{datos.phone}</dd>
              </div>
            )}
            <div>
              <dt className="opacity-70">Your wallet address</dt>
              <dd className="font-mono break-all">
                {datos.walletAddress ?? "Still being created"}
              </dd>
            </div>
          </dl>
          <form
            onSubmit={save}
            className="mt-6 flex flex-wrap items-end gap-3"
          >
            <fieldset className="fieldset min-w-0 flex-1">
              <legend className="fieldset-legend text-sm">
                Public name
              </legend>
              <input
                name="displayName"
                maxLength={40}
                defaultValue={datos.displayName ?? ""}
                placeholder="How others will see you"
                className="input w-full"
              />
            </fieldset>
            <button type="submit" className="btn btn-primary mb-1">
              Save
            </button>
          </form>
        </>
      )}
      <button
        type="button"
        className="btn btn-outline mt-8"
        onClick={async () => {
          await signOut();
          router.replace("/login");
        }}
      >
        <LogOut size={18} strokeWidth={1.5} />
        Log out
      </button>
    </div>
  );
}

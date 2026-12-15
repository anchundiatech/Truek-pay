import { JarMark } from "./landing-art";

const colores = {
  error: "bg-error",
  ok: "bg-success",
  info: "bg-neutral",
  aviso: "bg-warning",
};

export function Notice({
  tipo = "error",
  children,
  retry,
}: {
  tipo?: keyof typeof colores;
  children: React.ReactNode;
  retry?: () => void;
}) {
  return (
    <div
      role={tipo === "error" ? "alert" : "status"}
      className="mb-6 flex items-start gap-3 rounded-box border border-base-300 p-4 text-sm break-words"
    >
      <span
        aria-hidden="true"
        className={`mt-1.5 size-2 shrink-0 rounded-full ${colores[tipo]}`}
      />
      <span className="min-w-0 flex-1">{children}</span>
      {retry && (
        <button type="button" className="btn btn-sm" onClick={retry}>
          Retry
        </button>
      )}
    </div>
  );
}

export function Loading({ texto = "Loading…" }: { texto?: string }) {
  return (
    <p role="status" className="flex items-center gap-3 py-10 text-sm opacity-70">
      <span className="loading loading-spinner loading-sm" />
      {texto}
    </p>
  );
}

/** `jar` adds the product's jar, for lists that have nothing in them yet. */
export function EmptyState({
  children,
  jar = false,
}: {
  children: React.ReactNode;
  jar?: boolean;
}) {
  return (
    <div className="rounded-2xl border border-dashed border-base-300 p-8 text-center text-sm">
      {jar && <JarMark />}
      <div className="opacity-70">{children}</div>
    </div>
  );
}

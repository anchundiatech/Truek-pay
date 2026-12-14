const colores = {
  error: "alert-error",
  ok: "alert-success",
  info: "alert-info",
  aviso: "alert-warning",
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
      className={`alert alert-soft mb-6 rounded-xl break-words ${colores[tipo]}`}
    >
      <span>{children}</span>
      {retry && (
        <button type="button" className="btn btn-sm" onClick={retry}>
          Reintentar
        </button>
      )}
    </div>
  );
}

export function Loading({ texto = "Cargando…" }: { texto?: string }) {
  return (
    <p role="status" className="flex items-center gap-3 py-10 text-sm opacity-70">
      <span className="loading loading-spinner loading-sm" />
      {texto}
    </p>
  );
}

export function EmptyState({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-base-300 p-8 text-center text-sm opacity-70">
      {children}
    </div>
  );
}

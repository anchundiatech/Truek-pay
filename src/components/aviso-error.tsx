export function AvisoError({
  mensaje,
  reintentar,
}: {
  mensaje: string;
  reintentar?: () => void;
}) {
  return (
    <div role="alert" className="alert alert-error alert-soft mb-6 rounded-xl">
      <span>{mensaje}</span>
      {reintentar && (
        <button type="button" className="btn btn-sm" onClick={reintentar}>
          Reintentar
        </button>
      )}
    </div>
  );
}

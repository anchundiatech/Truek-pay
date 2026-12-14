import Link from "next/link";

export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
      <h1 className="text-2xl font-bold">No encontramos esta página</h1>
      <p className="text-sm opacity-70">Revisa que el enlace esté completo.</p>
      <Link href="/dashboard" className="btn btn-primary rounded-xl">
        Ir al inicio
      </Link>
    </main>
  );
}

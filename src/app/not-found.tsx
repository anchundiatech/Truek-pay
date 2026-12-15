import Link from "next/link";

export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
      <h1 className="text-2xl font-semibold">We could not find this page</h1>
      <p className="text-sm opacity-70">Check that the link is complete</p>
      <Link href="/" className="btn btn-primary">
        Go to home
      </Link>
    </main>
  );
}

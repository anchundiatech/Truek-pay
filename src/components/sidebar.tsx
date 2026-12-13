import Link from "next/link";
import { LayoutDashboard, Users, Wallet, Settings } from "lucide-react";

export type Seccion = "dashboard" | "colectas" | "wallet" | "configuracion";

const items: {
  id: Seccion;
  label: string;
  href: string;
  Icon: typeof LayoutDashboard;
}[] = [
  { id: "dashboard", label: "Dashboard", href: "/", Icon: LayoutDashboard },
  { id: "colectas", label: "Mis colectas", href: "/colectas", Icon: Users },
  { id: "wallet", label: "Mi wallet", href: "/wallet", Icon: Wallet },
  { id: "configuracion", label: "Configuración", href: "/configuracion", Icon: Settings },
];

export function Sidebar({ activo }: { activo: Seccion }) {
  return (
    <aside className="w-full border-r border-base-300 bg-secondary p-6 text-secondary-content md:min-h-screen md:w-64">
      <h1 className="text-2xl font-black tracking-tight">
        truek<span className="text-primary"> pay</span>
      </h1>

      <p className="mt-2 text-sm opacity-60">Juntos hacemos más.</p>

      <nav className="mt-10 space-y-2">
        {items.map(({ id, label, href, Icon }) => {
          const clase =
            id === activo
              ? "flex items-center gap-3 rounded-xl bg-primary px-4 py-3 font-semibold text-primary-content"
              : "flex items-center gap-3 rounded-xl px-4 py-3 opacity-75 hover:bg-secondary-content/10";

          return (
            <Link key={id} href={href} className={clase}>
              <Icon size={19} />
              {label}
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}

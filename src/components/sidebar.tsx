"use client";

import Link from "next/link";
import {
  History,
  LayoutDashboard,
  LogOut,
  UserRound,
  Users,
  Wallet,
} from "lucide-react";
import { useSession } from "@/lib/auth/cliente";
import { Brand } from "./marca";

export type Seccion =
  | "dashboard"
  | "colectas"
  | "aportes"
  | "wallet"
  | "perfil";

const items: {
  id: Seccion;
  label: string;
  href: string;
  Icon: typeof LayoutDashboard;
}[] = [
  { id: "dashboard", label: "Dashboard", href: "/dashboard", Icon: LayoutDashboard },
  { id: "colectas", label: "My collections", href: "/colectas", Icon: Users },
  { id: "aportes", label: "My contributions", href: "/aportes", Icon: History },
  { id: "wallet", label: "My wallet", href: "/wallet", Icon: Wallet },
  { id: "perfil", label: "My profile", href: "/profile", Icon: UserRound },
];

export function Sidebar({ activo }: { activo: Seccion }) {
  const { autenticado, signOut } = useSession();
  return (
    <aside className="w-full shrink-0 border-r border-base-300 bg-secondary p-4 text-secondary-content md:min-h-screen md:w-64 md:p-6">
      <Brand />
      <p className="mt-2 hidden text-sm opacity-70 md:block">
        Together we do more
      </p>

      {/* En móvil es una fila que se desliza. */}
      <nav className="mt-4 flex gap-1 overflow-x-auto md:mt-8 md:block md:space-y-1">
        {items.map(({ id, label, href, Icon }) => (
          <Link
            key={id}
            href={href}
            aria-current={id === activo ? "page" : undefined}
            className={`flex shrink-0 items-center gap-3 rounded-field px-3 py-2 text-sm ${
              id === activo
                ? "bg-secondary-content/15 font-medium"
                : "opacity-70 hover:bg-secondary-content/10"
            }`}
          >
            <Icon size={18} strokeWidth={1.5} />
            {label}
          </Link>
        ))}
        {autenticado && (
          <button
            type="button"
            onClick={() => void signOut()}
            className="flex shrink-0 cursor-pointer items-center gap-3 rounded-field px-3 py-2 text-sm opacity-70 hover:bg-secondary-content/10 md:w-full"
          >
            <LogOut size={18} strokeWidth={1.5} />
            Log out
          </button>
        )}
      </nav>
    </aside>
  );
}

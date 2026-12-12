import {
  LayoutDashboard,
  Users,
  Wallet,
  Settings,
  Plus,
  ArrowUpRight,
  Clock,
  CircleDollarSign,
} from "lucide-react";

const collections = [
  {
    title: "Viaje a la playa",
    description: "Vacaciones con amigos",
    collected: 450,
    goal: 600,
    people: 8,
  },
  {
    title: "Regalo de cumpleaños",
    description: "Regalo sorpresa para María",
    collected: 180,
    goal: 300,
    people: 6,
  },
  {
    title: "Cena de graduación",
    description: "Celebración de graduación",
    collected: 720,
    goal: 1000,
    people: 12,
  },
];

export default function Home() {
  return (
    <main className="min-h-screen bg-base-100 text-base-content md:flex">
      {/* Sidebar */}
      <aside className="w-full border-r border-base-300 bg-secondary p-6 text-secondary-content md:min-h-screen md:w-64">
        <h1 className="text-2xl font-black tracking-tight">
          truek<span className="text-primary"> pay</span>
        </h1>

        <p className="mt-2 text-sm opacity-60">Juntos hacemos más.</p>

        <nav className="mt-10 space-y-2">
          <a className="flex items-center gap-3 rounded-xl bg-primary px-4 py-3 font-semibold text-primary-content">
            <LayoutDashboard size={19} />
            Dashboard
          </a>

          <a className="flex items-center gap-3 rounded-xl px-4 py-3 opacity-75 hover:bg-secondary-content/10">
            <Users size={19} />
            Mis colectas
          </a>

          <a className="flex items-center gap-3 rounded-xl px-4 py-3 opacity-75 hover:bg-secondary-content/10">
            <Wallet size={19} />
            Mi wallet
          </a>

          <a className="flex items-center gap-3 rounded-xl px-4 py-3 opacity-75 hover:bg-secondary-content/10">
            <Settings size={19} />
            Configuración
          </a>
        </nav>
      </aside>

      {/* Dashboard */}
      <section className="flex-1 p-6 md:p-10">
        <header className="mb-10 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm opacity-60">Bienvenido a TRUEK PAY</p>
            <h2 className="mt-1 text-3xl font-bold">Tu comunidad crece.</h2>
          </div>

          <button className="btn btn-primary rounded-xl">
            <Plus size={19} />
            Crear colecta
          </button>
        </header>

        {/* Summary */}
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          <article className="rounded-2xl bg-secondary p-6 text-secondary-content">
            <CircleDollarSign className="mb-5 text-primary" size={28} />
            <p className="text-sm opacity-70">Total recaudado</p>
            <h3 className="mt-2 text-3xl font-bold">$1,350.00</h3>
            <p className="mt-3 text-xs opacity-60">USDC acumulados</p>
          </article>

          <article className="rounded-2xl border border-base-300 bg-base-100 p-6">
            <Users className="mb-5 text-primary" size={28} />
            <p className="text-sm opacity-60">Participantes</p>
            <h3 className="mt-2 text-3xl font-bold">26</h3>
            <p className="mt-3 text-xs opacity-60">En todas tus colectas</p>
          </article>

          <article className="rounded-2xl border border-base-300 bg-base-100 p-6">
            <Wallet className="mb-5 text-primary" size={28} />
            <p className="text-sm opacity-60">Colectas activas</p>
            <h3 className="mt-2 text-3xl font-bold">3</h3>
            <p className="mt-3 text-xs opacity-60">Actualmente en progreso</p>
          </article>
        </div>

        {/* Collections */}
        <div className="mt-12">
          <div className="mb-6 flex items-center justify-between">
            <div>
              <h3 className="text-xl font-bold">Tus colectas</h3>
              <p className="mt-1 text-sm opacity-60">
                Sigue el progreso de tus objetivos.
              </p>
            </div>

            <button className="btn btn-ghost btn-sm">
              Ver todas <ArrowUpRight size={16} />
            </button>
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            {collections.map((item) => {
              const progress = Math.round((item.collected / item.goal) * 100);

              return (
                <article
                  key={item.title}
                  className="rounded-2xl border border-base-300 bg-base-100 p-6"
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <h4 className="font-bold text-lg">{item.title}</h4>
                      <p className="mt-1 text-sm opacity-60">
                        {item.description}
                      </p>
                    </div>

                    <span className="badge badge-success badge-outline">
                      Activa
                    </span>
                  </div>

                  <div className="mt-7 flex items-end justify-between">
                    <div>
                      <p className="text-2xl font-bold">
                        ${item.collected.toFixed(2)}
                      </p>
                      <p className="text-xs opacity-60">
                        de ${item.goal.toFixed(2)} USDC
                      </p>
                    </div>

                    <span className="font-bold text-primary">{progress}%</span>
                  </div>

                  <progress
                    className="progress progress-primary mt-4 w-full"
                    value={progress}
                    max="100"
                  />

                  <div className="mt-5 flex justify-between text-sm opacity-60">
                    <span className="flex items-center gap-2">
                      <Users size={15} />
                      {item.people} participantes
                    </span>

                    <span className="flex items-center gap-2">
                      <Clock size={15} />
                      En progreso
                    </span>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </section>
    </main>
  );
}

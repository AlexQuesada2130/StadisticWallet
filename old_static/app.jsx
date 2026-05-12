// ============================================================================
//  App principal — orquesta data + UI + persistencia local
// ============================================================================

const { useState: useStateApp, useMemo: useMemoApp } = React;

// Posición por defecto (lo que muestro la primera vez antes de que el usuario
// introduzca sus participaciones reales). Vacío por defecto para no engañar.
const DEFAULT_POSITIONS = {
  world: { shares: 0, avgPrice: 0 },
  em: { shares: 0, avgPrice: 0 }
};

function App() {
  // Hook personalizado: gestiona loading / error / data y reintento.
  const market = useMarketData(["0P0000WAHE.IR", "0P00018PHQ.IR"]);
  // Hook personalizado: persiste las posiciones del usuario en localStorage.
  const [positions, setPositions] = useLocalStorage("stadistic.positions.v1", DEFAULT_POSITIONS);
  const [range, setRange] = useStateApp("3A");
  const { watchlist } = window.DASHBOARD_DATA;

  // Enriquece los fondos con la posición real del usuario, para que el
  // resto de la UI (Header, CoreFundCard…) refleje su cartera real.
  const fundsWithPositions = useMemoApp(() => {
    if (!market.data) return null;
    return market.data.map((f) => {
      const pos = positions[f.id] ?? { shares: 0, avgPrice: 0 };
      return { ...f, held: pos.shares, avgCost: pos.avgPrice || f.nav };
    });
  }, [market.data, positions]);

  const chartData = useMemoApp(
    () => fundsWithPositions ? window.buildComparisonSeries(fundsWithPositions) : [],
    [fundsWithPositions]
  );

  if (market.loading) return <LoadingState />;
  if (market.error) return <ErrorState message={market.error} onRetry={market.refetch} />;

  const funds = fundsWithPositions;
  const hasPosition = funds.some((f) => f.held > 0);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100" style={{ backgroundColor: "rgb(0, 0, 0)" }}>
      {/* Fondo decorativo sutil */}
      <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
        <div className="absolute -top-40 left-1/2 h-[500px] w-[900px] -translate-x-1/2 rounded-full bg-emerald-500/5 blur-3xl"></div>
        <div className="absolute top-1/3 -right-40 h-[400px] w-[600px] rounded-full bg-sky-500/5 blur-3xl"></div>
      </div>

      <PortfolioHeader funds={funds} />

      <main className="mx-auto max-w-7xl px-6 lg:px-10 py-8 space-y-8">
        {/* Sección: Mi Cartera Real (tracker personal) */}
        <section>
          <MyPortfolio funds={funds} positions={positions} setPositions={setPositions} />
        </section>

        {/* Sección: Fondos Core + Comparador */}
        <section>
          <div className="flex items-end justify-between mb-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-300 uppercase tracking-wider">
                Fondos Core & Comparador
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Tus fondos a la izquierda en el gráfico, recomendados a la derecha. Pulsa "Ver más" para descubrir fondos menos famosos.
              </p>
            </div>
            <div className="hidden sm:flex items-center gap-3 text-[11px] text-slate-500 font-mono">
              <span>{hasPosition ? "Posiciones reales cargadas" : "Sin posición — añádela arriba"}</span>
              {market.lastFetch && <span className="text-slate-700">·</span>}
              {market.lastFetch &&
              <span>Datos: {market.lastFetch.toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" })}</span>
              }
            </div>
          </div>
          <FundsExplorer funds={funds} />
        </section>

        {/* Sección: Detalle de fondos Core */}
        <section>
          <div className="text-sm font-semibold text-slate-300 uppercase tracking-wider mb-4">Detalle de mis fondos</div>
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
            {funds.map((f) => <CoreFundCard key={f.id} fund={f} />)}
          </div>
        </section>

        {/* Sección: Calculadora (Killer feature) */}
        <section>
          <InvestmentCalculator funds={funds} />
        </section>

        {/* Sección: Watchlist */}
        <section>
          <Watchlist rows={watchlist} />
        </section>

        {/* Footer */}
        <footer className="pt-6 pb-2 flex flex-wrap items-center justify-between gap-3 text-[11px] text-slate-600">
          <div className="flex items-center gap-2">
            <lucide.ShieldCheck size={12} />
            <span>Datos ilustrativos · Uso personal · No constituye asesoramiento financiero</span>
          </div>
          <div className="font-mono">v1.3 · StadisticWallet</div>
        </footer>
      </main>
    </div>);

}

ReactDOM.createRoot(document.getElementById("root")).render(<App />);
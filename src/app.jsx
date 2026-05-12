import React, { useState, useMemo } from 'react';
import ReactDOM from 'react-dom/client';
import { useMarketData, useLocalStorage, buildComparisonSeries, DASHBOARD_DATA } from './data';
import { PortfolioHeader, LoadingState, ErrorState, CoreFundCard, lucide } from './components';
import { MyPortfolio } from './portfolio-tracker';
import { FundsExplorer, EXTRA_FUNDS } from './explorer';
import { InvestmentCalculator } from './calculator';
import { Watchlist } from './components';
import { TradingGuide } from './trading-guide';
import './index.css';

const DEFAULT_POSITIONS = {
  world: { shares: 0, avgPrice: 0 },
  em: { shares: 0, avgPrice: 0 }
};

function App() {
  const market = useMarketData(["0P0000WAHE.IR", "0P00018PHQ.IR"]);
  const [positions, setPositions] = useLocalStorage("stadistic.positions.v1", DEFAULT_POSITIONS);
  const { watchlist } = DASHBOARD_DATA;

  const fundsWithPositions = useMemo(() => {
    if (!market.data) return null;
    return market.data.map((f) => {
      const pos = positions[f.id] ?? { shares: 0, avgPrice: 0 };
      return { ...f, held: pos.shares, avgCost: pos.avgPrice || f.nav };
    });
  }, [market.data, positions]);

  if (market.loading) return <LoadingState />;
  if (market.error) return <ErrorState message={market.error} onRetry={market.refetch} />;

  const funds = fundsWithPositions;
  const hasPosition = funds.some((f) => f.held > 0);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100" style={{ backgroundColor: "rgb(0, 0, 0)" }}>
      <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
        <div className="absolute -top-40 left-1/2 h-[500px] w-[900px] -translate-x-1/2 rounded-full bg-emerald-500/5 blur-3xl"></div>
        <div className="absolute top-1/3 -right-40 h-[400px] w-[600px] rounded-full bg-sky-500/5 blur-3xl"></div>
      </div>

      <PortfolioHeader funds={funds} />

      <main className="mx-auto max-w-7xl px-6 lg:px-10 py-8 space-y-8">
        <section>
          <MyPortfolio 
            funds={funds} 
            positions={positions} 
            setPositions={setPositions} 
            extraCatalog={EXTRA_FUNDS}
          />
        </section>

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

        <section>
          <div className="text-sm font-semibold text-slate-300 uppercase tracking-wider mb-4">Detalle de mis fondos</div>
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
            {funds.map((f) => <CoreFundCard key={f.id} fund={f} />)}
          </div>
        </section>

        <section>
          <InvestmentCalculator funds={funds} />
        </section>

        <section>
          <Watchlist rows={watchlist} />
        </section>

        <section>
          <TradingGuide />
        </section>

        <footer className="pt-6 pb-2 flex flex-wrap items-center justify-between gap-3 text-[11px] text-slate-600">
          <div className="flex items-center gap-2">
            <lucide.ShieldCheck size={12} />
            <span>Datos ilustrativos · Uso personal · No constituye asesoramiento financiero</span>
          </div>
          <div className="font-mono">v1.3 · StadisticWallet</div>
        </footer>
      </main>
    </div>
  );
}

ReactDOM.createRoot(document.getElementById("root")).render(<App />);
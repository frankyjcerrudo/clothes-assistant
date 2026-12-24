import Link from "next/link";
import { ArrowLeft, CloudSun, Globe, Sparkles } from "lucide-react";

export default function StylistPage() {
  return (
    <div className="flex flex-col gap-6 max-w-[780px]">
      <div>
        <h1 className="text-[24px] leading-[1.2] font-semibold tracking-[-0.02em] text-[var(--text)]">
          Estilista IA
        </h1>
        <p className="mt-1 text-[14px] text-[var(--muted)]">
          Recomendaciones de conjuntos con Google Gemini usando vuestras prendas
          reales.
        </p>
      </div>

      <section className="rounded-[8px] border border-[var(--border)] bg-[var(--surface)] p-6">
        <div className="flex items-center justify-between gap-3 mb-4">
          <h2 className="text-[16px] font-semibold text-[var(--text)]">
            Pendiente para la Fase 4
          </h2>
          <span className="text-[11px] font-medium px-2 py-0.5 rounded-[4px] bg-[var(--raised)] text-[var(--muted)] border border-[var(--border)]">
            Próximamente
          </span>
        </div>

        <p className="text-[14px] leading-[1.55] text-[var(--muted)] mb-5">
          En esta pantalla podrás elegir para quién crear el look, indicar la
          ocasión y recibir propuestas basadas en la ropa guardada en su armario
          y las tendencias actuales.
        </p>

        <ul className="divide-y divide-[var(--rule)] border-t border-b border-[var(--rule)]">
          <li className="py-3 flex items-start gap-3">
            <Sparkles
              className="w-4 h-4 text-[var(--accent)] mt-0.5 shrink-0"
              strokeWidth={1.6}
            />
            <div>
              <p className="text-[14px] font-medium text-[var(--text)]">
                Combinaciones sobre vuestro inventario real
              </p>
              <p className="text-[13px] text-[var(--muted)]">
                La IA solo propondrá prendas existentes y disponibles en el
                armario seleccionado.
              </p>
            </div>
          </li>
          <li className="py-3 flex items-start gap-3">
            <CloudSun
              className="w-4 h-4 text-[var(--accent)] mt-0.5 shrink-0"
              strokeWidth={1.6}
            />
            <div>
              <p className="text-[14px] font-medium text-[var(--text)]">
                Ajuste por ocasión y clima
              </p>
              <p className="text-[13px] text-[var(--muted)]">
                Adaptación automática a la temperatura del día y al nivel de
                formalidad.
              </p>
            </div>
          </li>
          <li className="py-3 flex items-start gap-3">
            <Globe
              className="w-4 h-4 text-[var(--accent)] mt-0.5 shrink-0"
              strokeWidth={1.6}
            />
            <div>
              <p className="text-[14px] font-medium text-[var(--text)]">
                Tendencias actuales con búsqueda web
              </p>
              <p className="text-[13px] text-[var(--muted)]">
                Referencia de tendencias de temporada integradas mediante Google
                Search.
              </p>
            </div>
          </li>
        </ul>

        <div className="mt-5">
          <Link
            href="/"
            className="pressable hover-surface inline-flex items-center gap-1.5 h-9 px-3.5 rounded-[6px] border border-[var(--control)] bg-[var(--surface)] text-[13px] font-medium text-[var(--text)]"
          >
            <ArrowLeft className="w-4 h-4" strokeWidth={1.6} />
            <span>Volver al armario</span>
          </Link>
        </div>
      </section>
    </div>
  );
}

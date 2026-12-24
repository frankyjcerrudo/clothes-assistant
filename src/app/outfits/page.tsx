import Link from "next/link";
import { ArrowLeft, Image as ImageIcon, Layers, Users } from "lucide-react";

export default function OutfitsPage() {
  return (
    <div className="flex flex-col gap-6 max-w-[780px]">
      <div>
        <h1 className="text-[24px] leading-[1.2] font-semibold tracking-[-0.02em] text-[var(--text)]">
          Outfits
        </h1>
        <p className="mt-1 text-[14px] text-[var(--muted)]">
          Colección de conjuntos guardados, collage visual y probador con IA.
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
          Una vez integrada la subida de prendas reales y la IA, aquí podréis
          montar combinaciones por capas, guardar looks favoritos y probar cómo
          quedan juntos.
        </p>

        <ul className="divide-y divide-[var(--rule)] border-t border-b border-[var(--rule)]">
          <li className="py-3 flex items-start gap-3">
            <Layers
              className="w-4 h-4 text-[var(--accent)] mt-0.5 shrink-0"
              strokeWidth={1.6}
            />
            <div>
              <p className="text-[14px] font-medium text-[var(--text)]">
                Creador manual con vista collage
              </p>
              <p className="text-[13px] text-[var(--muted)]">
                Elige abrigo, parte de arriba, parte de abajo, calzado y
                accesorios viendo la composición al instante.
              </p>
            </div>
          </li>
          <li className="py-3 flex items-start gap-3">
            <ImageIcon
              className="w-4 h-4 text-[var(--accent)] mt-0.5 shrink-0"
              strokeWidth={1.6}
            />
            <div>
              <p className="text-[14px] font-medium text-[var(--text)]">
                Lookbook editorial y probador virtual IA
              </p>
              <p className="text-[13px] text-[var(--muted)]">
                Generación de una vista visual del conjunto o sobre una foto de
                cuerpo entero opcional.
              </p>
            </div>
          </li>
          <li className="py-3 flex items-start gap-3">
            <Users
              className="w-4 h-4 text-[var(--accent)] mt-0.5 shrink-0"
              strokeWidth={1.6}
            />
            <div>
              <p className="text-[14px] font-medium text-[var(--text)]">
                Sugerencias entre ambos perfiles
              </p>
              <p className="text-[13px] text-[var(--muted)]">
                Crea y guarda propuestas de outfit también para el armario de tu
                pareja.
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

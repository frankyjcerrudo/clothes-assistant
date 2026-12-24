"use client";

import React, { useEffect, useState } from "react";
import { Check, RotateCcw, Trash2 } from "lucide-react";
import { MEMBER_TONE_STYLES, type WardrobeMember } from "@/types/wardrobe";
import { useWardrobe } from "@/components/WardrobeProvider";

const ROADMAP = [
  {
    phase: "Fase 1",
    title: "Concepto y estructura del proyecto",
    status: "Hecho",
    done: true,
  },
  {
    phase: "Fase 2",
    title: "Interfaz base, dos armarios y catálogo de ejemplo",
    status: "Hecho",
    done: true,
  },
  {
    phase: "Fase 3",
    title: "Subida de fotos y recorte automático de fondo",
    status: "Hecho",
    done: true,
  },
  {
    phase: "Fase 4",
    title: "IA con Gemini: auto-etiquetado, estilista y probador visual",
    status: "Pendiente",
    done: false,
  },
  {
    phase: "Fase 5",
    title: "Sincronización en la nube con Supabase para los dos",
    status: "Pendiente",
    done: false,
  },
  {
    phase: "Fase 6",
    title: "Despliegue e instalación como app PWA en los móviles",
    status: "Pendiente",
    done: false,
  },
] as const;

export default function SettingsPage() {
  const { members, garments, updateMember, clearDemo, resetDemo } = useWardrobe();
  const [drafts, setDrafts] = useState<WardrobeMember[]>(members);
  const [savedId, setSavedId] = useState<string | null>(null);

  const hasDemoGarments = garments.some(
    (g) => g.isDemo === true || g.id.startsWith("g-m1-") || g.id.startsWith("g-m2-")
  );

  useEffect(() => {
    setDrafts(members);
  }, [members]);

  const handleChange = (
    id: string,
    field: "name" | "styleNotes",
    value: string
  ) => {
    setDrafts((prev) =>
      prev.map((m) => (m.id === id ? { ...m, [field]: value } : m))
    );
  };

  const handleSave = async (member: WardrobeMember) => {
    const clean: WardrobeMember = {
      ...member,
      name: member.name.trim() || "Perfil",
      styleNotes: member.styleNotes.trim(),
    };
    await updateMember(clean);
    setSavedId(member.id);
    window.setTimeout(() => {
      setSavedId((curr) => (curr === member.id ? null : curr));
    }, 1800);
  };

  return (
    <div className="flex flex-col gap-6 max-w-[820px]">
      <div>
        <h1 className="text-[24px] leading-[1.2] font-semibold tracking-[-0.02em] text-[var(--text)]">
          Ajustes
        </h1>
        <p className="mt-1 text-[14px] text-[var(--muted)]">
          Personaliza los dos perfiles del armario y revisa el estado de las
          fases.
        </p>
      </div>

      {/* Partner Profiles */}
      <section className="rounded-[8px] border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6">
        <h2 className="text-[16px] font-semibold text-[var(--text)]">
          Perfiles de la pareja
        </h2>
        <p className="text-[13px] text-[var(--muted)] mt-1 mb-5">
          Estos nombres aparecen en el selector de armario y servirán luego para
          orientar las recomendaciones del estilista.
        </p>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {drafts.map((member) => {
            const tone = MEMBER_TONE_STYLES[member.tone];
            const isSaved = savedId === member.id;
            const initial = member.name.trim().charAt(0).toUpperCase() || "?";

            return (
              <div
                key={member.id}
                className="rounded-[8px] border border-[var(--border)] bg-[var(--ground)] p-4 flex flex-col gap-3.5"
              >
                <div className="flex items-center gap-2.5">
                  <span
                    className="w-7 h-7 rounded-full text-[12px] font-semibold flex items-center justify-center shrink-0"
                    style={{ backgroundColor: tone.bg, color: tone.ink }}
                  >
                    {initial}
                  </span>
                  <span className="text-[14px] font-semibold text-[var(--text)]">
                    {member.name || "Perfil"}
                  </span>
                </div>

                <div>
                  <label
                    htmlFor={`name-${member.id}`}
                    className="block text-[12px] font-medium text-[var(--muted)] mb-1"
                  >
                    Nombre
                  </label>
                  <input
                    id={`name-${member.id}`}
                    type="text"
                    value={member.name}
                    onChange={(e) =>
                      handleChange(member.id, "name", e.target.value)
                    }
                    className="w-full h-9 px-3 rounded-[6px] border border-[var(--control)] bg-[var(--surface)] text-[14px] text-[var(--text)]"
                  />
                </div>

                <div>
                  <label
                    htmlFor={`style-${member.id}`}
                    className="block text-[12px] font-medium text-[var(--muted)] mb-1"
                  >
                    Notas de estilo
                  </label>
                  <textarea
                    id={`style-${member.id}`}
                    rows={3}
                    value={member.styleNotes}
                    onChange={(e) =>
                      handleChange(member.id, "styleNotes", e.target.value)
                    }
                    className="w-full px-3 py-2 rounded-[6px] border border-[var(--control)] bg-[var(--surface)] text-[14px] text-[var(--text)] resize-none"
                  />
                </div>

                <div className="pt-1 flex justify-end">
                  <button
                    type="button"
                    onClick={() => handleSave(member)}
                    className="pressable hover-primary h-9 px-3.5 rounded-[6px] bg-[var(--primary)] text-[var(--primary-ink)] text-[13px] font-medium flex items-center gap-1.5 cursor-pointer"
                  >
                    {isSaved ? (
                      <>
                        <Check className="w-4 h-4" strokeWidth={1.8} />
                        <span>Guardado</span>
                      </>
                    ) : (
                      <span>Guardar perfil</span>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Local Data Management */}
      <section className="rounded-[8px] border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-[16px] font-semibold text-[var(--text)]">
            Datos locales de ejemplo
          </h2>
          <p className="text-[13px] text-[var(--muted)] mt-1">
            Ahora mismo los cambios se guardan en este navegador (IndexedDB).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {hasDemoGarments && (
            <button
              type="button"
              onClick={clearDemo}
              className="pressable hover-danger h-9 px-3.5 rounded-[6px] border border-[var(--control)] bg-[var(--surface)] text-[13px] font-medium text-[var(--negative)] flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Trash2 className="w-4 h-4" strokeWidth={1.6} />
              <span>Quitar ejemplo</span>
            </button>
          )}
          <button
            type="button"
            onClick={resetDemo}
            className="pressable hover-surface h-9 px-3.5 rounded-[6px] border border-[var(--control)] bg-[var(--surface)] text-[13px] font-medium text-[var(--text)] flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" strokeWidth={1.6} />
            <span>Restaurar ejemplo</span>
          </button>
        </div>
      </section>

      {/* Roadmap */}
      <section className="rounded-[8px] border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6">
        <h2 className="text-[16px] font-semibold text-[var(--text)] mb-3">
          Hoja de ruta por fases
        </h2>
        <ul className="divide-y divide-[var(--rule)]">
          {ROADMAP.map((item) => (
            <li
              key={item.phase}
              className="py-3 flex items-center justify-between gap-4"
            >
              <div className="min-w-0">
                <p className="text-[14px] font-medium text-[var(--text)]">
                  {item.phase} · {item.title}
                </p>
              </div>
              <span
                className={`text-[11px] font-medium px-2 py-0.5 rounded-[4px] shrink-0 whitespace-nowrap ${
                  item.done
                    ? "bg-[var(--accent-soft)] text-[var(--accent)]"
                    : "bg-[var(--raised)] text-[var(--muted)]"
                }`}
              >
                {item.status}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

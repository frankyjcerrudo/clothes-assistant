"use client";

import React, { useEffect, useState } from "react";
import { Check, RefreshCw, RotateCcw, Trash2, Upload } from "lucide-react";
import { MEMBER_TONE_STYLES, type WardrobeMember } from "@/types/wardrobe";
import { normalizeAndCompressImage } from "@/lib/image/process";
import { useWardrobe } from "@/components/WardrobeProvider";
import { CloudSyncCard } from "@/components/CloudSyncCard";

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
    status: "Hecho",
    done: true,
  },
  {
    phase: "Fase 5",
    title: "Sincronización en la nube con Supabase para los dos",
    status: "Hecho",
    done: true,
  },
  {
    phase: "Fase 6",
    title: "Edge Function + exportación estática para GitHub Pages",
    status: "Hecho",
    done: true,
  },
] as const;

export default function SettingsPage() {
  const {
    members,
    garments,
    storageMode,
    authUser,
    geminiConfigured,
    healthChecked,
    updateMember,
    claimMember,
    clearDemo,
    resetDemo,
    refreshHealth,
    notify,
  } = useWardrobe();
  const [drafts, setDrafts] = useState<WardrobeMember[]>(members);
  const [savedId, setSavedId] = useState<string | null>(null);
  const [checkingHealth, setCheckingHealth] = useState(false);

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

  const handlePhotoUpload = async (member: WardrobeMember, file: File) => {
    if (!file.type.startsWith("image/")) {
      notify("Selecciona una imagen válida.");
      return;
    }
    try {
      const processed = await normalizeAndCompressImage(file, 1024);
      const updated: WardrobeMember = {
        ...member,
        tryOnPhotoUrl: processed.dataUrl,
      };
      setDrafts((prev) =>
        prev.map((m) => (m.id === member.id ? updated : m))
      );
      await updateMember(updated);
      notify(`Foto de probador guardada para ${member.name}.`);
    } catch {
      notify("No se pudo procesar la foto.");
    }
  };

  const handleRemovePhoto = async (member: WardrobeMember) => {
    const updated: WardrobeMember = { ...member, tryOnPhotoUrl: undefined };
    setDrafts((prev) => prev.map((m) => (m.id === member.id ? updated : m)));
    await updateMember(updated);
    notify(`Foto de probador eliminada para ${member.name}.`);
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

  const handleRecheck = async () => {
    setCheckingHealth(true);
    await refreshHealth();
    setCheckingHealth(false);
  };

  return (
    <div className="flex flex-col gap-6 max-w-[820px]">
      <div>
        <h1 className="text-[24px] leading-[1.2] font-semibold tracking-[-0.02em] text-[var(--text)]">
          Ajustes
        </h1>
        <p className="mt-1 text-[14px] text-[var(--muted)]">
          Personaliza los dos perfiles, la conexión con Gemini IA y el estado de
          las fases.
        </p>
      </div>

      {/* Cloud Sync (Supabase) */}
      <CloudSyncCard />

      {/* Gemini Status */}
      <section className="rounded-[8px] border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <h2 className="text-[16px] font-semibold text-[var(--text)]">
              Conexión con Google Gemini IA
            </h2>
            {healthChecked && (
              <span
                className={`text-[11px] font-medium px-2 py-0.5 rounded-[4px] ${
                  geminiConfigured
                    ? "bg-[var(--accent-soft)] text-[var(--accent)]"
                    : "bg-[#fffbeb] text-[#73510d] border border-[#e5d9b8]"
                }`}
              >
                {geminiConfigured ? "Conectado" : "Falta API key"}
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={() => void handleRecheck()}
            disabled={checkingHealth}
            className="pressable hover-surface h-8 px-3 rounded-[6px] border border-[var(--control)] bg-[var(--surface)] text-[12px] font-medium text-[var(--text)] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className="w-3.5 h-3.5" strokeWidth={1.6} />
            <span>{checkingHealth ? "Comprobando..." : "Comprobar"}</span>
          </button>
        </div>

        <p className="text-[13px] leading-[1.5] text-[var(--muted)]">
          {geminiConfigured
            ? "Auto-etiquetado, estilista con tendencias (Google Search) y generación visual funcionan mediante la Edge Function clothes-ai de Supabase (igual que en Sabory), manteniendo la clave oculta y segura."
            : "Despliega la Supabase Edge Function clothes-ai y añade el secreto GEMINI_API_KEY en el panel de Supabase (Edge Functions → Secrets). Así funciona en GitHub Pages sin necesitar Vercel ni exponer tu clave."}
        </p>
      </section>

      {/* Partner Profiles */}
      <section className="rounded-[8px] border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6">
        <h2 className="text-[16px] font-semibold text-[var(--text)]">
          Perfiles de la pareja
        </h2>
        <p className="text-[13px] text-[var(--muted)] mt-1 mb-5">
          Los nombres y notas de estilo guían al estilista IA. La foto de cuerpo
          entero es opcional y solo se usa para el probador virtual.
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
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="w-7 h-7 rounded-full text-[12px] font-semibold flex items-center justify-center shrink-0"
                      style={{ backgroundColor: tone.bg, color: tone.ink }}
                    >
                      {initial}
                    </span>
                    <span className="text-[14px] font-semibold text-[var(--text)] truncate">
                      {member.name || "Perfil"}
                    </span>
                  </div>

                  {storageMode === "cloud" && authUser && (
                    member.userId === authUser.id ? (
                      <span className="text-[11px] font-medium px-2 py-0.5 rounded-[4px] bg-[var(--accent-soft)] text-[var(--accent)] shrink-0">
                        Tu cuenta
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void claimMember(member.id)}
                        className="pressable text-[11px] font-medium text-[var(--accent)] underline underline-offset-2 shrink-0 cursor-pointer"
                      >
                        Asociar a mi cuenta
                      </button>
                    )
                  )}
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

                {/* Try-on Photo */}
                <div>
                  <p className="text-[12px] font-medium text-[var(--muted)] mb-1.5">
                    Foto para probador virtual (opcional)
                  </p>
                  {member.tryOnPhotoUrl ? (
                    <div className="flex items-center gap-3 rounded-[6px] border border-[var(--border)] bg-[var(--surface)] p-2">
                      <img
                        src={member.tryOnPhotoUrl}
                        alt={`Foto de referencia de ${member.name}`}
                        className="w-12 h-16 rounded-[4px] object-cover bg-[var(--raised)] shrink-0"
                      />
                      <div className="flex flex-col gap-1 min-w-0">
                        <label className="text-[12px] font-medium text-[var(--text)] underline underline-offset-2 cursor-pointer">
                          Cambiar foto
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) void handlePhotoUpload(member, file);
                              e.target.value = "";
                            }}
                          />
                        </label>
                        <button
                          type="button"
                          onClick={() => void handleRemovePhoto(member)}
                          className="text-left text-[12px] text-[var(--negative)] cursor-pointer"
                        >
                          Quitar foto
                        </button>
                      </div>
                    </div>
                  ) : (
                    <label className="pressable hover-surface h-9 px-3 rounded-[6px] border border-dashed border-[var(--control)] bg-[var(--surface)] text-[12px] font-medium text-[var(--muted)] inline-flex items-center gap-1.5 cursor-pointer">
                      <Upload className="w-3.5 h-3.5" strokeWidth={1.6} />
                      <span>Subir foto de cuerpo entero</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) void handlePhotoUpload(member, file);
                          e.target.value = "";
                        }}
                      />
                    </label>
                  )}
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
      {storageMode === "local" && (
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
      )}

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

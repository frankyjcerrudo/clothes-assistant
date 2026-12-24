"use client";

import React, { useEffect, useRef, useState } from "react";
import { Check, Heart, Scissors, Sparkles, Trash2, X } from "lucide-react";
import {
  dataUrlToBlob,
  rasterizeToPngDataUrl,
  removeGarmentBackground,
} from "@/lib/image/process";
import { generateStudioGarmentPhoto } from "@/lib/ai/client";
import {
  CATEGORY_LABELS,
  CATEGORY_ORDER,
  MEMBER_TONE_STYLES,
  SEASON_LABELS,
  SEASON_ORDER,
  STATUS_LABELS,
  type Garment,
  type GarmentCategory,
  type GarmentStatus,
  type Season,
  type WardrobeMember,
} from "@/types/wardrobe";

interface GarmentDetailDialogProps {
  garment: Garment | null;
  members: WardrobeMember[];
  onClose: () => void;
  onSave: (garment: Garment) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

export function GarmentDetailDialog({
  garment,
  members,
  onClose,
  onSave,
  onDelete,
}: GarmentDetailDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const [draft, setDraft] = useState<Garment | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [isCutting, setIsCutting] = useState(false);
  const [cutPct, setCutPct] = useState(0);
  const [isStudioLoading, setIsStudioLoading] = useState(false);
  const [cutError, setCutError] = useState<string | null>(null);
  const [showOriginal, setShowOriginal] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (garment) {
      setDraft(garment);
      setConfirmDelete(false);
      setSavedNotice(false);
      setIsCutting(false);
      setCutPct(0);
      setIsStudioLoading(false);
      setCutError(null);
      setShowOriginal(false);
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [garment]);

  const handleBackdropClick = (e: React.MouseEvent<HTMLDialogElement>) => {
    if (e.target === dialogRef.current) {
      onClose();
    }
  };

  const toggleSeason = (season: Season) => {
    setDraft((prev) => {
      if (!prev) return prev;
      const exists = prev.seasons.includes(season);
      const next = exists
        ? prev.seasons.filter((s) => s !== season)
        : [...prev.seasons, season];
      return { ...prev, seasons: next.length > 0 ? next : [season] };
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft) return;
    await onSave({
      ...draft,
      name: draft.name.trim() || "Prenda sin título",
      notes: draft.notes?.trim() || "",
    });
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 1800);
  };

  const handleDelete = async () => {
    if (!draft) return;
    await onDelete(draft.id);
    onClose();
  };

  const handleStudioExisting = async () => {
    if (!draft || isStudioLoading || isCutting) return;
    const sourceUrl = draft.originalImageUrl || draft.imageUrl;
    if (sourceUrl.startsWith("data:image/svg+xml")) return;

    setIsStudioLoading(true);
    setCutError(null);
    try {
      const pngDataUrl = await rasterizeToPngDataUrl(sourceUrl, 1024);
      const hint = [draft.name, draft.subcategory].filter(Boolean).join(" · ");
      const res = await generateStudioGarmentPhoto(pngDataUrl, hint || undefined);
      if (!res.data?.imageDataUrl) {
        setCutError(
          res.error || "No se pudo crear la foto profesional de catálogo."
        );
        return;
      }
      const updated: Garment = {
        ...draft,
        imageUrl: res.data.imageDataUrl,
        imageStoragePath: undefined,
        originalImageUrl: sourceUrl,
        bgRemoved: true,
        studioEnhanced: true,
      };
      setDraft(updated);
      setShowOriginal(false);
      await onSave(updated);
    } catch {
      setCutError("Error de conexión al generar la foto de catálogo IA.");
    } finally {
      setIsStudioLoading(false);
    }
  };

  const handleCutoutExisting = async () => {
    if (!draft || isCutting || isStudioLoading) return;
    const sourceUrl = draft.originalImageUrl || draft.imageUrl;
    if (sourceUrl.startsWith("data:image/svg+xml")) return;

    setIsCutting(true);
    setCutPct(5);
    setCutError(null);
    try {
      const blob = await dataUrlToBlob(sourceUrl);
      const cutout = await removeGarmentBackground(blob, (pct) => {
        setCutPct(pct);
      });
      const updated: Garment = {
        ...draft,
        imageUrl: cutout,
        imageStoragePath: undefined,
        originalImageUrl: sourceUrl,
        bgRemoved: true,
        studioEnhanced: false,
      };
      setDraft(updated);
      setShowOriginal(false);
      await onSave(updated);
    } catch {
      setCutError("No se pudo recortar el fondo. Inténtalo de nuevo.");
    } finally {
      setIsCutting(false);
    }
  };

  const isRealPhoto = Boolean(
    draft && !draft.imageUrl.startsWith("data:image/svg+xml")
  );
  const hasBothVersions = Boolean(draft?.originalImageUrl && draft?.bgRemoved);
  const displayedImageUrl =
    draft && showOriginal && draft.originalImageUrl
      ? draft.originalImageUrl
      : draft?.imageUrl ?? "";

  const owner = draft
    ? members.find((m) => m.id === draft.ownerId)
    : undefined;
  const ownerTone = owner ? MEMBER_TONE_STYLES[owner.tone] : null;

  return (
    <dialog
      ref={dialogRef}
      className="wardrobe-dialog"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={handleBackdropClick}
      aria-labelledby="garment-dialog-title"
    >
      {draft && (
        <div className="flex flex-col max-h-[92dvh] sm:max-h-[min(88dvh,760px)]">
          {/* Header */}
          <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-[var(--border)] bg-[var(--surface)] shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <h2
                id="garment-dialog-title"
                className="text-[15px] font-semibold text-[var(--text)] truncate"
              >
                Detalle de prenda
              </h2>
              {owner && ownerTone && (
                <span
                  className="text-[11px] font-medium px-2 py-0.5 rounded-[4px] shrink-0"
                  style={{ backgroundColor: ownerTone.bg, color: ownerTone.ink }}
                >
                  {owner.name}
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() =>
                  setDraft((prev) =>
                    prev ? { ...prev, isFavorite: !prev.isFavorite } : prev
                  )
                }
                aria-label={
                  draft.isFavorite ? "Quitar de favoritas" : "Marcar favorita"
                }
                className="pressable hover-surface w-9 h-9 rounded-[6px] border border-[var(--border)] flex items-center justify-center cursor-pointer"
              >
                <Heart
                  className="w-4 h-4"
                  strokeWidth={1.6}
                  fill={draft.isFavorite ? "var(--accent)" : "none"}
                  stroke={draft.isFavorite ? "var(--accent)" : "var(--muted)"}
                />
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Cerrar"
                className="pressable hover-surface w-9 h-9 rounded-[6px] border border-[var(--border)] flex items-center justify-center cursor-pointer text-[var(--muted)]"
              >
                <X className="w-4 h-4" strokeWidth={1.6} />
              </button>
            </div>
          </div>

          {/* Body */}
          <form
            onSubmit={handleSave}
            className="overflow-y-auto overscroll-contain flex-1 grid grid-cols-1 md:grid-cols-[280px_1fr]"
          >
            {/* Preview Pedestal */}
            <div className="bg-[var(--raised)] p-6 flex flex-col items-center justify-center border-b md:border-b-0 md:border-r border-[var(--border)]">
              <div
                className={`w-full max-w-[230px] aspect-[3/4] rounded-[8px] overflow-hidden flex items-center justify-center ${
                  !showOriginal && draft.studioEnhanced ? "bg-[var(--surface)]" : ""
                }`}
              >
                <img
                  src={displayedImageUrl}
                  alt={draft.name}
                  className={
                    !showOriginal && draft.studioEnhanced
                      ? "w-full h-full object-cover"
                      : "w-full h-full object-contain"
                  }
                />
              </div>
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2 text-[12px] text-[var(--muted)]">
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="w-2.5 h-2.5 rounded-full border border-[var(--control)] shrink-0"
                    style={{ backgroundColor: draft.primaryColorHex }}
                  />
                  {draft.primaryColor}
                </span>
                <span aria-hidden="true">·</span>
                <span>{draft.material}</span>
              </div>

              {hasBothVersions && (
                <div className="mt-3 grid grid-cols-2 gap-1 p-0.5 rounded-[6px] border border-[var(--control)] bg-[var(--surface)] w-full max-w-[220px]">
                  <button
                    type="button"
                    onClick={() => setShowOriginal(false)}
                    className={`pressable h-7 rounded-[4px] text-[12px] font-medium cursor-pointer ${
                      !showOriginal
                        ? "bg-[var(--primary)] text-[var(--primary-ink)]"
                        : "text-[var(--muted)]"
                    }`}
                  >
                    {draft.studioEnhanced ? "Catálogo IA" : "Sin fondo"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowOriginal(true)}
                    className={`pressable h-7 rounded-[4px] text-[12px] font-medium cursor-pointer ${
                      showOriginal
                        ? "bg-[var(--primary)] text-[var(--primary-ink)]"
                        : "text-[var(--muted)]"
                    }`}
                  >
                    Original
                  </button>
                </div>
              )}

              {isRealPhoto && (
                <div className="mt-3 flex flex-col items-center gap-1.5 w-full max-w-[220px]">
                  <button
                    type="button"
                    onClick={handleStudioExisting}
                    disabled={isStudioLoading || isCutting}
                    className="pressable hover-surface w-full h-8 px-3 rounded-[6px] border border-[var(--control)] bg-[var(--surface)] text-[12px] font-medium text-[var(--text)] inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Sparkles
                      className="w-3.5 h-3.5 text-[var(--accent)]"
                      strokeWidth={1.7}
                    />
                    <span>
                      {isStudioLoading
                        ? "Creando catálogo..."
                        : draft.studioEnhanced
                          ? "Regenerar catálogo IA"
                          : "Convertir a catálogo IA"}
                    </span>
                  </button>

                  {!draft.bgRemoved && (
                    <button
                      type="button"
                      onClick={handleCutoutExisting}
                      disabled={isCutting || isStudioLoading}
                      className="pressable text-[12px] font-medium text-[var(--muted)] inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                    >
                      <Scissors className="w-3.5 h-3.5" strokeWidth={1.6} />
                      <span className="num">
                        {isCutting ? `Recortando ${cutPct}%` : "Solo quitar fondo"}
                      </span>
                    </button>
                  )}
                </div>
              )}

              {cutError && (
                <p className="mt-2 text-[12px] text-[var(--negative)] text-center">
                  {cutError}
                </p>
              )}
            </div>

            {/* Editable Fields */}
            <div className="p-5 flex flex-col gap-4 bg-[var(--surface)]">
              <div>
                <label
                  htmlFor="g-name"
                  className="block text-[12px] font-medium text-[var(--muted)] mb-1.5"
                >
                  Nombre
                </label>
                <input
                  id="g-name"
                  type="text"
                  value={draft.name}
                  onChange={(e) =>
                    setDraft((prev) =>
                      prev ? { ...prev, name: e.target.value } : prev
                    )
                  }
                  className="w-full h-10 px-3 rounded-[6px] border border-[var(--control)] bg-[var(--surface)] text-[14px] text-[var(--text)]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label
                    htmlFor="g-category"
                    className="block text-[12px] font-medium text-[var(--muted)] mb-1.5"
                  >
                    Categoría
                  </label>
                  <select
                    id="g-category"
                    value={draft.category}
                    onChange={(e) =>
                      setDraft((prev) =>
                        prev
                          ? {
                              ...prev,
                              category: e.target.value as GarmentCategory,
                            }
                          : prev
                      )
                    }
                    className="w-full h-10 px-2.5 rounded-[6px] border border-[var(--control)] bg-[var(--surface)] text-[14px] text-[var(--text)]"
                  >
                    {CATEGORY_ORDER.map((cat) => (
                      <option key={cat} value={cat}>
                        {CATEGORY_LABELS[cat]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="g-status"
                    className="block text-[12px] font-medium text-[var(--muted)] mb-1.5"
                  >
                    Estado
                  </label>
                  <select
                    id="g-status"
                    value={draft.status}
                    onChange={(e) =>
                      setDraft((prev) =>
                        prev
                          ? { ...prev, status: e.target.value as GarmentStatus }
                          : prev
                      )
                    }
                    className="w-full h-10 px-2.5 rounded-[6px] border border-[var(--control)] bg-[var(--surface)] text-[14px] text-[var(--text)]"
                  >
                    <option value="active">{STATUS_LABELS.active}</option>
                    <option value="laundry">{STATUS_LABELS.laundry}</option>
                  </select>
                </div>
              </div>

              <div>
                <label
                  htmlFor="g-owner"
                  className="block text-[12px] font-medium text-[var(--muted)] mb-1.5"
                >
                  Pertenece a
                </label>
                <div
                  id="g-owner"
                  className="inline-flex rounded-[6px] border border-[var(--control)] p-0.5 bg-[var(--raised)]"
                >
                  {members.map((member) => {
                    const selected = draft.ownerId === member.id;
                    return (
                      <button
                        key={member.id}
                        type="button"
                        onClick={() =>
                          setDraft((prev) =>
                            prev ? { ...prev, ownerId: member.id } : prev
                          )
                        }
                        className={`pressable h-8 px-3.5 rounded-[4px] text-[13px] cursor-pointer ${
                          selected
                            ? "bg-[var(--surface)] text-[var(--text)] font-medium border border-[var(--border)]"
                            : "text-[var(--muted)] border border-transparent"
                        }`}
                      >
                        {member.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <p className="text-[12px] font-medium text-[var(--muted)] mb-1.5">
                  Temporadas
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {SEASON_ORDER.map((season) => {
                    const active = draft.seasons.includes(season);
                    return (
                      <button
                        key={season}
                        type="button"
                        onClick={() => toggleSeason(season)}
                        className={`pressable h-8 px-3 rounded-[6px] text-[12px] font-medium border cursor-pointer ${
                          active
                            ? "bg-[var(--primary)] text-[var(--primary-ink)] border-[var(--primary)]"
                            : "bg-[var(--surface)] text-[var(--muted)] border-[var(--control)]"
                        }`}
                      >
                        {SEASON_LABELS[season]}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label
                  htmlFor="g-notes"
                  className="block text-[12px] font-medium text-[var(--muted)] mb-1.5"
                >
                  Notas
                </label>
                <textarea
                  id="g-notes"
                  rows={2}
                  value={draft.notes ?? ""}
                  onChange={(e) =>
                    setDraft((prev) =>
                      prev ? { ...prev, notes: e.target.value } : prev
                    )
                  }
                  placeholder="Corte, tejido o con qué te gusta combinarla..."
                  className="w-full px-3 py-2 rounded-[6px] border border-[var(--control)] bg-[var(--surface)] text-[14px] text-[var(--text)] resize-none placeholder:text-[var(--faint)]"
                />
              </div>

              {/* Footer Actions */}
              <div className="pt-3 mt-1 border-t border-[var(--rule)] flex flex-wrap items-center justify-between gap-2.5">
                {!confirmDelete ? (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="pressable hover-danger h-9 px-3 rounded-[6px] text-[13px] font-medium text-[var(--negative)] flex items-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" strokeWidth={1.6} />
                    <span>Eliminar</span>
                  </button>
                ) : (
                  <div className="flex items-center gap-2">
                    <span className="text-[12px] text-[var(--negative)] font-medium">
                      ¿Eliminar esta prenda?
                    </span>
                    <button
                      type="button"
                      onClick={handleDelete}
                      className="pressable h-8 px-3 rounded-[6px] bg-[var(--negative)] text-white text-[12px] font-medium cursor-pointer"
                    >
                      Confirmar
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="pressable h-8 px-2.5 rounded-[6px] text-[12px] text-[var(--muted)] cursor-pointer"
                    >
                      Cancelar
                    </button>
                  </div>
                )}

                <button
                  type="submit"
                  className="pressable hover-primary h-9 px-4 rounded-[6px] bg-[var(--primary)] text-[var(--primary-ink)] text-[13px] font-medium flex items-center gap-1.5 cursor-pointer"
                >
                  {savedNotice ? (
                    <>
                      <Check className="w-4 h-4" strokeWidth={1.8} />
                      <span>Guardado</span>
                    </>
                  ) : (
                    <span>Guardar cambios</span>
                  )}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </dialog>
  );
}

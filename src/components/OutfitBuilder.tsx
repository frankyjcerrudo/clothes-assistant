"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { Check, Image as ImageIcon, LayoutGrid, Sparkles, User } from "lucide-react";
import {
  CATEGORY_LABELS,
  CATEGORY_ORDER,
  OCCASION_OPTIONS,
  type Outfit,
} from "@/types/wardrobe";
import { rasterizeToPngDataUrl } from "@/lib/image/process";
import { generateOutfitVisualWithAi } from "@/lib/ai/client";
import { useWardrobe } from "./WardrobeProvider";
import { OutfitCollage } from "./OutfitCollage";

interface OutfitBuilderProps {
  initialOutfit?: Outfit | null;
  onSaved: () => void;
  onCancel?: () => void;
}

export function OutfitBuilder({
  initialOutfit = null,
  onSaved,
  onCancel,
}: OutfitBuilderProps) {
  const {
    members,
    garments,
    activeScope,
    currentMemberId,
    geminiConfigured,
    addOutfit,
    updateOutfit,
    notify,
  } = useWardrobe();

  const isEditing = Boolean(initialOutfit);

  const defaultOwner =
    activeScope !== "all" && members.some((m) => m.id === activeScope)
      ? activeScope
      : currentMemberId || members[0]?.id || "";

  const [ownerId, setOwnerId] = useState(
    initialOutfit?.ownerId ?? defaultOwner
  );
  const [createdById, setCreatedById] = useState(
    initialOutfit?.createdByMemberId ?? (currentMemberId || defaultOwner)
  );
  const [name, setName] = useState(initialOutfit?.name ?? "");
  const [occasion, setOccasion] = useState<string>(
    initialOutfit?.occasion ?? OCCASION_OPTIONS[0]
  );
  const [selectedIds, setSelectedIds] = useState<string[]>(
    initialOutfit?.garmentIds ?? []
  );
  const [previewImageUrl, setPreviewImageUrl] = useState<string | undefined>(
    initialOutfit?.previewImageUrl
  );
  const [generatingMode, setGeneratingMode] = useState<
    null | "flatlay" | "tryon"
  >(null);
  const [genError, setGenError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const owner = useMemo(
    () => members.find((m) => m.id === ownerId) ?? members[0],
    [members, ownerId]
  );

  const availableGarments = useMemo(
    () =>
      garments.filter(
        (g) =>
          g.ownerId === ownerId &&
          g.status !== "archived" &&
          g.status !== "wishlist"
      ),
    [garments, ownerId]
  );

  const selectedGarments = useMemo(
    () => availableGarments.filter((g) => selectedIds.includes(g.id)),
    [availableGarments, selectedIds]
  );

  const groupedByCategory = useMemo(() => {
    return CATEGORY_ORDER.map((category) => ({
      category,
      items: availableGarments.filter((g) => g.category === category),
    })).filter((group) => group.items.length > 0);
  }, [availableGarments]);

  const handleOwnerChange = (nextOwnerId: string) => {
    setOwnerId(nextOwnerId);
    setSelectedIds([]);
    setPreviewImageUrl(undefined);
    setGenError(null);
  };

  const toggleGarment = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
    setGenError(null);
  };

  const handleGenerateAiView = async (mode: "flatlay" | "tryon") => {
    if (selectedGarments.length === 0) {
      setGenError("Elige al menos una prenda para generar la vista.");
      return;
    }
    if (mode === "tryon" && !owner?.tryOnPhotoUrl) {
      setGenError(
        `Sube primero una foto de cuerpo entero de ${owner?.name ?? "este perfil"} en Ajustes.`
      );
      return;
    }

    setGeneratingMode(mode);
    setGenError(null);
    try {
      const preparedGarments = await Promise.all(
        selectedGarments.slice(0, 6).map(async (g) => ({
          name: g.name,
          category: CATEGORY_LABELS[g.category],
          imageDataUrl: await rasterizeToPngDataUrl(g.imageUrl, 1024),
        }))
      );

      const personPhotoDataUrl =
        mode === "tryon" && owner?.tryOnPhotoUrl
          ? await rasterizeToPngDataUrl(owner.tryOnPhotoUrl, 1024)
          : undefined;

      const res = await generateOutfitVisualWithAi({
        mode,
        memberName: owner?.name ?? "Usuario",
        occasion,
        garments: preparedGarments,
        personPhotoDataUrl,
      });

      if (!res.data?.imageDataUrl) {
        setGenError(res.error || "No se pudo generar la imagen con IA.");
        return;
      }

      setPreviewImageUrl(res.data.imageDataUrl);
      notify(
        mode === "tryon"
          ? "Probador virtual generado."
          : "Lookbook editorial generado."
      );
    } catch {
      setGenError("Error de conexión al generar la vista con IA.");
    } finally {
      setGeneratingMode(null);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedIds.length === 0 || isSaving) return;

    setIsSaving(true);
    const resolvedName =
      name.trim() || `${occasion} (${selectedGarments.length} prendas)`;

    if (initialOutfit) {
      await updateOutfit({
        ...initialOutfit,
        ownerId,
        createdByMemberId: createdById || ownerId,
        name: resolvedName,
        occasion,
        garmentIds: selectedIds,
        previewImageUrl,
        previewStoragePath: initialOutfit.previewStoragePath,
        isAiGenerated: initialOutfit.isAiGenerated || Boolean(previewImageUrl),
      });
      notify("Outfit actualizado.");
    } else {
      const outfit: Outfit = {
        id: crypto.randomUUID(),
        ownerId,
        createdByMemberId: createdById || ownerId,
        name: resolvedName,
        occasion,
        garmentIds: selectedIds,
        previewImageUrl,
        isAiGenerated: Boolean(previewImageUrl),
        isFavorite: false,
        createdAt: new Date().toISOString(),
      };

      await addOutfit(outfit);
    }

    setIsSaving(false);
    onSaved();
  };

  return (
    <form
      onSubmit={handleSave}
      className="grid grid-cols-1 lg:grid-cols-[340px_1fr] gap-6 items-start"
    >
      {/* Left: Live Collage & Actions */}
      <div className="rounded-[8px] border border-[var(--border)] bg-[var(--surface)] overflow-hidden lg:sticky lg:top-6">
        <OutfitCollage
          garments={selectedGarments}
          previewImageUrl={previewImageUrl}
          altTitle={name || "Vista previa del outfit"}
        />

        <div className="p-4 flex flex-col gap-3">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={
                selectedGarments.length === 0 ||
                generatingMode !== null ||
                !geminiConfigured
              }
              onClick={() => void handleGenerateAiView("flatlay")}
              className="pressable hover-surface h-9 px-2.5 rounded-[6px] border border-[var(--control)] bg-[var(--surface)] text-[12px] font-medium text-[var(--text)] flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
            >
              <ImageIcon className="w-3.5 h-3.5 shrink-0" strokeWidth={1.6} />
              <span className="truncate">
                {generatingMode === "flatlay" ? "Generando..." : "Lookbook IA"}
              </span>
            </button>

            <button
              type="button"
              disabled={
                selectedGarments.length === 0 ||
                generatingMode !== null ||
                !geminiConfigured
              }
              onClick={() => void handleGenerateAiView("tryon")}
              className="pressable hover-surface h-9 px-2.5 rounded-[6px] border border-[var(--control)] bg-[var(--surface)] text-[12px] font-medium text-[var(--text)] flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
            >
              <User className="w-3.5 h-3.5 shrink-0" strokeWidth={1.6} />
              <span className="truncate">
                {generatingMode === "tryon" ? "Generando..." : "Probador IA"}
              </span>
            </button>
          </div>

          {previewImageUrl && (
            <button
              type="button"
              onClick={() => setPreviewImageUrl(undefined)}
              className="pressable hover-surface h-8 px-3 rounded-[6px] border border-[var(--control)] bg-[var(--surface)] text-[12px] font-medium text-[var(--muted)] flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <LayoutGrid className="w-3.5 h-3.5 shrink-0" strokeWidth={1.6} />
              <span>Usar collage de prendas</span>
            </button>
          )}

          {!geminiConfigured && (
            <p className="text-[12px] text-[var(--faint)]">
              Configura el secreto <code className="font-mono">GEMINI_API_KEY</code>{" "}
              en Supabase (ver{" "}
              <Link href="/settings" className="text-[var(--accent)] underline">
                Ajustes
              </Link>
              ) para generar vistas IA.
            </p>
          )}

          {genError && (
            <p className="text-[12px] leading-[1.4] text-[var(--negative)] bg-[var(--negative-soft)] border border-[#e7c5c2] rounded-[6px] px-3 py-2">
              {genError}
            </p>
          )}

          <div className="flex flex-col gap-2">
            <button
              type="submit"
              disabled={selectedGarments.length === 0 || isSaving}
              className="pressable hover-primary h-10 px-4 rounded-[6px] bg-[var(--primary)] text-[var(--primary-ink)] text-[13px] font-medium flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
            >
              <Check className="w-4 h-4" strokeWidth={1.8} />
              <span>
                {isSaving
                  ? "Guardando..."
                  : isEditing
                    ? `Guardar cambios (${selectedGarments.length})`
                    : `Guardar outfit (${selectedGarments.length})`}
              </span>
            </button>

            {isEditing && onCancel && (
              <button
                type="button"
                onClick={onCancel}
                className="pressable hover-surface h-9 px-4 rounded-[6px] border border-[var(--control)] bg-[var(--surface)] text-[13px] font-medium text-[var(--muted)] cursor-pointer"
              >
                Cancelar
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Right: Metadata & Garment Picker */}
      <div className="flex flex-col gap-5">
        <div className="rounded-[8px] border border-[var(--border)] bg-[var(--surface)] p-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <p className="text-[12px] font-medium text-[var(--muted)] mb-1.5">
              Para el armario de
            </p>
            <div className="inline-flex rounded-[6px] border border-[var(--control)] p-0.5 bg-[var(--raised)]">
              {members.map((member) => (
                <button
                  key={member.id}
                  type="button"
                  onClick={() => handleOwnerChange(member.id)}
                  className={`pressable h-8 px-3.5 rounded-[4px] text-[13px] cursor-pointer ${
                    ownerId === member.id
                      ? "bg-[var(--surface)] text-[var(--text)] font-medium border border-[var(--border)]"
                      : "text-[var(--muted)] border border-transparent"
                  }`}
                >
                  {member.name}
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="text-[12px] font-medium text-[var(--muted)] mb-1.5">
              Creado / sugerido por
            </p>
            <div className="inline-flex rounded-[6px] border border-[var(--control)] p-0.5 bg-[var(--raised)]">
              {members.map((member) => (
                <button
                  key={member.id}
                  type="button"
                  onClick={() => setCreatedById(member.id)}
                  className={`pressable h-8 px-3.5 rounded-[4px] text-[13px] cursor-pointer ${
                    createdById === member.id
                      ? "bg-[var(--surface)] text-[var(--text)] font-medium border border-[var(--border)]"
                      : "text-[var(--muted)] border border-transparent"
                  }`}
                >
                  {member.name}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label
              htmlFor="outfit-name"
              className="block text-[12px] font-medium text-[var(--muted)] mb-1.5"
            >
              Nombre del look
            </label>
            <input
              id="outfit-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ej. Cena de viernes en tonos neutros"
              className="w-full h-10 px-3 rounded-[6px] border border-[var(--control)] bg-[var(--surface)] text-[14px] text-[var(--text)] placeholder:text-[var(--faint)]"
            />
          </div>

          <div>
            <label
              htmlFor="outfit-occasion"
              className="block text-[12px] font-medium text-[var(--muted)] mb-1.5"
            >
              Ocasión
            </label>
            <select
              id="outfit-occasion"
              value={occasion}
              onChange={(e) => setOccasion(e.target.value)}
              className="w-full h-10 px-2.5 rounded-[6px] border border-[var(--control)] bg-[var(--surface)] text-[14px] text-[var(--text)]"
            >
              {!(OCCASION_OPTIONS as readonly string[]).includes(occasion) && (
                <option value={occasion}>{occasion}</option>
              )}
              {OCCASION_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Picker */}
        <div className="rounded-[8px] border border-[var(--border)] bg-[var(--surface)] p-5 flex flex-col gap-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[15px] font-semibold text-[var(--text)]">
              Prendas de {owner?.name ?? "este perfil"}
            </h2>
            <span className="text-[12px] text-[var(--muted)] num">
              {selectedIds.length} seleccionada
              {selectedIds.length === 1 ? "" : "s"}
            </span>
          </div>

          {groupedByCategory.length === 0 ? (
            <div className="py-8 text-center">
              <p className="text-[14px] text-[var(--muted)]">
                Este armario todavía no tiene prendas.
              </p>
              <Link
                href="/"
                className="inline-flex items-center gap-1.5 mt-3 text-[13px] font-medium text-[var(--accent)] underline"
              >
                <Sparkles className="w-3.5 h-3.5" strokeWidth={1.6} />
                <span>Volver al armario</span>
              </Link>
            </div>
          ) : (
            groupedByCategory.map(({ category, items }) => (
              <div key={category}>
                <p className="text-[12px] font-medium text-[var(--faint)] mb-2">
                  {CATEGORY_LABELS[category]}
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
                  {items.map((item) => {
                    const isSelected = selectedIds.includes(item.id);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => toggleGarment(item.id)}
                        className={`pressable relative rounded-[6px] border p-2 text-left flex flex-col gap-1.5 cursor-pointer ${
                          isSelected
                            ? "border-[var(--accent)] bg-[var(--accent-soft)]"
                            : "border-[var(--border)] bg-[var(--ground)] hover-border"
                        }`}
                      >
                        <div
                          className={`aspect-[4/5] w-full rounded-[4px] bg-[var(--surface)] flex items-center justify-center ${
                            item.studioEnhanced ? "overflow-hidden" : "p-2"
                          }`}
                        >
                          <img
                            src={item.imageUrl}
                            alt={item.name}
                            className={
                              item.studioEnhanced
                                ? "w-full h-full object-cover"
                                : "w-full h-full object-contain"
                            }
                          />
                        </div>
                        <span className="text-[12px] font-medium text-[var(--text)] line-clamp-1">
                          {item.name}
                        </span>
                        {isSelected && (
                          <span className="absolute top-3 right-3 w-5 h-5 rounded-full bg-[var(--accent)] text-white flex items-center justify-center">
                            <Check className="w-3 h-3" strokeWidth={2.4} />
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </form>
  );
}

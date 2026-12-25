"use client";

import React, { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Camera,
  Check,
  ExternalLink,
  Heart,
  RotateCw,
  Scissors,
  ShoppingBag,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
  X,
} from "lucide-react";
import {
  dataUrlToBlob,
  isAcceptedImageFile,
  normalizeAndCompressImage,
  rasterizeToPngDataUrl,
  removeGarmentBackground,
  rotateImageDataUrl,
} from "@/lib/image/process";
import {
  analyzeGarmentWithAi,
  generateStudioGarmentPhoto,
} from "@/lib/ai/client";
import { useWardrobe } from "./WardrobeProvider";
import {
  CATEGORY_LABELS,
  CATEGORY_ORDER,
  MEMBER_TONE_STYLES,
  SEASON_LABELS,
  SEASON_ORDER,
  STATUS_LABELS,
  sanitizeHttpUrl,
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
  onSave: (garment: Garment) => Promise<Garment | void>;
  onDelete: (id: string) => Promise<void>;
}

export function GarmentDetailDialog({
  garment,
  members,
  onClose,
  onSave,
  onDelete,
}: GarmentDetailDialogProps) {
  const router = useRouter();
  const { geminiConfigured, authUser } = useWardrobe();
  const canUseAi = geminiConfigured && Boolean(authUser);

  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const openGarmentIdRef = useRef<string | null>(null);
  const runIdRef = useRef(0);

  const [draft, setDraft] = useState<Garment | null>(null);
  const [priceInput, setPriceInput] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [isReplacingPhoto, setIsReplacingPhoto] = useState(false);
  const [isRotating, setIsRotating] = useState(false);
  const [isCutting, setIsCutting] = useState(false);
  const [cutPct, setCutPct] = useState(0);
  const [isStudioLoading, setIsStudioLoading] = useState(false);
  const [isReanalyzing, setIsReanalyzing] = useState(false);
  const [cutError, setCutError] = useState<string | null>(null);
  const [aiRefreshNotice, setAiRefreshNotice] = useState<string | null>(null);
  const [showOriginal, setShowOriginal] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (garment) {
      if (openGarmentIdRef.current !== garment.id) {
        openGarmentIdRef.current = garment.id;
        runIdRef.current += 1;
        setDraft(garment);
        setPriceInput(garment.price != null ? String(garment.price) : "");
        setConfirmDelete(false);
        setSavedNotice(false);
        setIsReplacingPhoto(false);
        setIsRotating(false);
        setIsCutting(false);
        setCutPct(0);
        setIsStudioLoading(false);
        setIsReanalyzing(false);
        setCutError(null);
        setAiRefreshNotice(null);
        setShowOriginal(false);
      }
      if (!dialog.open) {
        dialog.showModal();
      }
    } else {
      openGarmentIdRef.current = null;
      runIdRef.current += 1;
      if (dialog.open) {
        dialog.close();
      }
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

  const persistPhotoUpdate = async (
    nextDraft: Garment,
    currentRun: number
  ) => {
    setDraft(nextDraft);
    const saved = await onSave(nextDraft);
    if (saved && runIdRef.current === currentRun) {
      setDraft((prev) =>
        prev
          ? {
              ...prev,
              imageUrl: saved.imageUrl,
              imageStoragePath: saved.imageStoragePath,
              originalImageUrl: saved.originalImageUrl,
              originalStoragePath: saved.originalStoragePath,
              bgRemoved: saved.bgRemoved,
              studioEnhanced: saved.studioEnhanced,
            }
          : prev
      );
    }
  };

  const resolvePrice = (): number | undefined => {
    const raw = priceInput.trim();
    if (!raw) return undefined;
    const parsed = Number(raw.replace(",", "."));
    return Number.isFinite(parsed) && parsed >= 0
      ? Number(parsed.toFixed(2))
      : undefined;
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft) return;
    await onSave({
      ...draft,
      name: draft.name.trim() || "Prenda sin título",
      brand: draft.brand?.trim() || undefined,
      notes: draft.notes?.trim() || "",
      purchaseUrl: sanitizeHttpUrl(draft.purchaseUrl),
      price: resolvePrice(),
    });
    setAiRefreshNotice(null);
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 1800);
  };

  const handleMoveWishlistToWardrobe = async () => {
    if (!draft) return;
    const updated: Garment = {
      ...draft,
      status: "active",
      name: draft.name.trim() || "Prenda sin título",
      brand: draft.brand?.trim() || undefined,
      notes: draft.notes?.trim() || "",
      purchaseUrl: sanitizeHttpUrl(draft.purchaseUrl),
      price: resolvePrice(),
    };
    setDraft(updated);
    await onSave(updated);
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 1800);
  };

  const handleStyleWithGarment = () => {
    if (!draft) return;
    onClose();
    router.push(`/stylist?anchor=${encodeURIComponent(draft.id)}`);
  };

  const handleDelete = async () => {
    if (!draft) return;
    await onDelete(draft.id);
    onClose();
  };

  const handleReplacePhotoFile = async (file: File) => {
    if (!draft || isPhotoBusy) return;
    if (!isAcceptedImageFile(file)) {
      setCutError(
        "Selecciona un archivo de imagen válido (JPG, PNG, WebP o HEIC)."
      );
      return;
    }

    const currentRun = ++runIdRef.current;
    const baseDraft = draft;
    const prevImagePath = baseDraft.imageStoragePath;
    const prevOriginalPath = baseDraft.originalStoragePath;

    setIsReplacingPhoto(true);
    setCutError(null);
    setAiRefreshNotice(null);

    try {
      const processed = await normalizeAndCompressImage(file, 1280);
      if (runIdRef.current !== currentRun) return;

      const previewDraft: Garment = {
        ...baseDraft,
        imageUrl: processed.dataUrl,
        originalImageUrl: undefined,
        bgRemoved: false,
        studioEnhanced: false,
      };
      setDraft(previewDraft);
      setShowOriginal(false);
      setIsReplacingPhoto(false);

      if (canUseAi) {
        setIsStudioLoading(true);
        try {
          const pngDataUrl = await rasterizeToPngDataUrl(
            processed.dataUrl,
            1024
          );
          if (runIdRef.current !== currentRun) return;
          const hint = [baseDraft.name, baseDraft.subcategory]
            .filter(Boolean)
            .join(" · ");
          const res = await generateStudioGarmentPhoto(
            pngDataUrl,
            hint || undefined
          );
          if (runIdRef.current !== currentRun) return;

          if (res.data?.imageDataUrl) {
            await persistPhotoUpdate(
              {
                ...baseDraft,
                imageUrl: res.data.imageDataUrl,
                imageStoragePath: prevImagePath,
                originalImageUrl: processed.dataUrl,
                originalStoragePath: prevOriginalPath,
                bgRemoved: true,
                studioEnhanced: true,
              },
              currentRun
            );
            setShowOriginal(false);
            return;
          }

          setCutError(
            res.error ||
              "No se pudo crear la foto de catálogo IA. Se guardó la nueva foto original."
          );
        } catch {
          if (runIdRef.current !== currentRun) return;
          setCutError(
            "Error de conexión con la IA. Se guardó la nueva foto original."
          );
        } finally {
          if (runIdRef.current === currentRun) {
            setIsStudioLoading(false);
          }
        }
      }

      if (runIdRef.current !== currentRun) return;
      await persistPhotoUpdate(
        {
          ...baseDraft,
          imageUrl: processed.dataUrl,
          imageStoragePath: prevImagePath,
          originalImageUrl: undefined,
          originalStoragePath: undefined,
          bgRemoved: false,
          studioEnhanced: false,
        },
        currentRun
      );
    } catch {
      if (runIdRef.current !== currentRun) return;
      setCutError("No se pudo leer la nueva foto. Inténtalo de nuevo.");
    } finally {
      if (runIdRef.current === currentRun) {
        setIsReplacingPhoto(false);
      }
    }
  };

  const handlePhotoInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (file) {
      void handleReplacePhotoFile(file);
    }
  };

  const handleStudioExisting = async () => {
    if (!draft || isPhotoBusy) return;
    const sourceUrl = draft.originalImageUrl || draft.imageUrl;
    if (sourceUrl.startsWith("data:image/svg+xml")) return;

    const currentRun = ++runIdRef.current;
    const baseDraft = draft;
    const preservedOriginalUrl = baseDraft.originalImageUrl || baseDraft.imageUrl;
    const preservedOriginalPath =
      baseDraft.originalStoragePath || baseDraft.imageStoragePath;

    setIsStudioLoading(true);
    setCutError(null);
    setAiRefreshNotice(null);
    try {
      const pngDataUrl = await rasterizeToPngDataUrl(sourceUrl, 1024);
      if (runIdRef.current !== currentRun) return;
      const hint = [baseDraft.name, baseDraft.subcategory]
        .filter(Boolean)
        .join(" · ");
      const res = await generateStudioGarmentPhoto(pngDataUrl, hint || undefined);
      if (runIdRef.current !== currentRun) return;

      if (!res.data?.imageDataUrl) {
        setCutError(
          res.error || "No se pudo crear la foto profesional de catálogo."
        );
        return;
      }

      const updated: Garment = {
        ...baseDraft,
        imageUrl: res.data.imageDataUrl,
        imageStoragePath: baseDraft.imageStoragePath,
        originalImageUrl: preservedOriginalUrl,
        originalStoragePath: preservedOriginalPath,
        bgRemoved: true,
        studioEnhanced: true,
      };
      setShowOriginal(false);
      await persistPhotoUpdate(updated, currentRun);
    } catch {
      if (runIdRef.current !== currentRun) return;
      setCutError("Error de conexión al generar la foto de catálogo IA.");
    } finally {
      if (runIdRef.current === currentRun) {
        setIsStudioLoading(false);
      }
    }
  };

  const handleRotatePhoto = async () => {
    if (!draft || isPhotoBusy) return;
    const editingOriginal = Boolean(showOriginal && draft.originalImageUrl);
    const targetUrl = editingOriginal
      ? draft.originalImageUrl!
      : draft.imageUrl;
    if (targetUrl.startsWith("data:image/svg+xml")) return;

    const currentRun = ++runIdRef.current;
    const baseDraft = draft;
    const preserveAlpha =
      !editingOriginal && baseDraft.bgRemoved && !baseDraft.studioEnhanced;

    setIsRotating(true);
    setCutError(null);
    setAiRefreshNotice(null);
    try {
      const rotatedDataUrl = await rotateImageDataUrl(
        targetUrl,
        90,
        preserveAlpha
      );
      if (runIdRef.current !== currentRun) return;

      const updated: Garment = editingOriginal
        ? {
            ...baseDraft,
            originalImageUrl: rotatedDataUrl,
          }
        : {
            ...baseDraft,
            imageUrl: rotatedDataUrl,
          };

      await persistPhotoUpdate(updated, currentRun);
    } catch {
      if (runIdRef.current !== currentRun) return;
      setCutError("No se pudo girar la imagen. Inténtalo de nuevo.");
    } finally {
      if (runIdRef.current === currentRun) {
        setIsRotating(false);
      }
    }
  };

  const handleCutoutExisting = async () => {
    if (!draft || isPhotoBusy) return;
    const sourceUrl = draft.originalImageUrl || draft.imageUrl;
    if (sourceUrl.startsWith("data:image/svg+xml")) return;

    const currentRun = ++runIdRef.current;
    const baseDraft = draft;
    const preservedOriginalUrl = baseDraft.originalImageUrl || baseDraft.imageUrl;
    const preservedOriginalPath =
      baseDraft.originalStoragePath || baseDraft.imageStoragePath;

    setIsCutting(true);
    setCutPct(5);
    setCutError(null);
    setAiRefreshNotice(null);
    try {
      const blob = await dataUrlToBlob(sourceUrl);
      if (runIdRef.current !== currentRun) return;
      const cutout = await removeGarmentBackground(blob, (pct) => {
        if (runIdRef.current === currentRun) {
          setCutPct(pct);
        }
      });
      if (runIdRef.current !== currentRun) return;

      const updated: Garment = {
        ...baseDraft,
        imageUrl: cutout,
        imageStoragePath: baseDraft.imageStoragePath,
        originalImageUrl: preservedOriginalUrl,
        originalStoragePath: preservedOriginalPath,
        bgRemoved: true,
        studioEnhanced: false,
      };
      setShowOriginal(false);
      await persistPhotoUpdate(updated, currentRun);
    } catch {
      if (runIdRef.current !== currentRun) return;
      setCutError("No se pudo recortar el fondo. Inténtalo de nuevo.");
    } finally {
      if (runIdRef.current === currentRun) {
        setIsCutting(false);
      }
    }
  };

  const handleUseOriginal = async () => {
    if (!draft || !draft.originalImageUrl || isPhotoBusy) return;
    const currentRun = ++runIdRef.current;
    const updated: Garment = {
      ...draft,
      imageUrl: draft.originalImageUrl,
      imageStoragePath: draft.originalStoragePath,
      originalImageUrl: undefined,
      originalStoragePath: undefined,
      bgRemoved: false,
      studioEnhanced: false,
    };
    setCutError(null);
    setAiRefreshNotice(null);
    setShowOriginal(false);
    await persistPhotoUpdate(updated, currentRun);
  };

  const handleReanalyzeWithAi = async () => {
    if (!draft || isPhotoBusy || isReanalyzing || !canUseAi) return;
    const sourceUrl = draft.originalImageUrl || draft.imageUrl;
    if (sourceUrl.startsWith("data:image/svg+xml")) return;

    const currentRun = ++runIdRef.current;
    setIsReanalyzing(true);
    setCutError(null);
    setAiRefreshNotice(null);
    try {
      const pngDataUrl = await rasterizeToPngDataUrl(sourceUrl, 1024);
      if (runIdRef.current !== currentRun) return;
      const res = await analyzeGarmentWithAi(pngDataUrl);
      if (runIdRef.current !== currentRun) return;

      if (!res.data?.analysis) {
        setCutError(res.error || "No se pudo re-analizar la prenda con IA.");
        return;
      }

      const a = res.data.analysis;
      setDraft((prev) =>
        prev
          ? {
              ...prev,
              name: a.name,
              category: a.category,
              subcategory: a.subcategory,
              primaryColor: a.primaryColor,
              primaryColorHex: a.primaryColorHex,
              seasons: a.seasons,
              styles: a.styles,
              formality: Math.round(Math.min(5, Math.max(1, a.formality))),
              material: a.material,
              brand: a.brand?.trim() || prev.brand,
              notes: a.notes,
            }
          : prev
      );
      setAiRefreshNotice("Datos actualizados · Pulsa Guardar cambios");
    } catch {
      if (runIdRef.current !== currentRun) return;
      setCutError("Error de conexión al analizar la prenda con Gemini.");
    } finally {
      if (runIdRef.current === currentRun) {
        setIsReanalyzing(false);
      }
    }
  };

  const isPhotoBusy =
    isReplacingPhoto || isStudioLoading || isCutting || isRotating;
  const busyLabel = isReplacingPhoto
    ? "Preparando foto..."
    : isStudioLoading
      ? "Creando catálogo IA..."
      : isRotating
        ? "Girando foto..."
        : isCutting
          ? `Recortando ${cutPct}%`
          : "";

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
              <input
                ref={cameraInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handlePhotoInputChange}
                className="hidden"
              />
              <input
                ref={galleryInputRef}
                type="file"
                accept="image/*"
                onChange={handlePhotoInputChange}
                className="hidden"
              />

              <div
                className={`relative w-full max-w-[230px] aspect-[3/4] rounded-[8px] overflow-hidden flex items-center justify-center ${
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
                {isPhotoBusy && (
                  <div className="absolute inset-0 bg-[var(--surface)]/85 flex items-center justify-center px-4 text-center">
                    <span className="text-[12px] font-medium text-[var(--text)] num">
                      {busyLabel}
                    </span>
                  </div>
                )}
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

              {/* Replace Photo Row */}
              <div className="mt-3 w-full max-w-[220px]">
                <p className="text-[11px] font-medium text-[var(--muted)] mb-1.5 text-center">
                  Cambiar foto
                </p>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => cameraInputRef.current?.click()}
                    disabled={isPhotoBusy}
                    className="pressable hover-surface h-8 px-2.5 rounded-[6px] border border-[var(--control)] bg-[var(--surface)] text-[12px] font-medium text-[var(--text)] inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Camera className="w-3.5 h-3.5" strokeWidth={1.6} />
                    <span>Cámara</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => galleryInputRef.current?.click()}
                    disabled={isPhotoBusy}
                    className="pressable hover-surface h-8 px-2.5 rounded-[6px] border border-[var(--control)] bg-[var(--surface)] text-[12px] font-medium text-[var(--text)] inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Upload className="w-3.5 h-3.5" strokeWidth={1.6} />
                    <span>Galería</span>
                  </button>
                </div>
              </div>

              {isRealPhoto && (
                <div className="mt-2.5 flex flex-col items-center gap-2 w-full max-w-[220px]">
                  <button
                    type="button"
                    onClick={handleStudioExisting}
                    disabled={isPhotoBusy}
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

                  <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5">
                    <button
                      type="button"
                      onClick={handleRotatePhoto}
                      disabled={isPhotoBusy}
                      className="pressable text-[12px] font-medium text-[var(--muted)] inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                    >
                      <RotateCw className="w-3.5 h-3.5" strokeWidth={1.6} />
                      <span>Girar 90°</span>
                    </button>

                    {(!draft.bgRemoved || draft.studioEnhanced) && (
                      <button
                        type="button"
                        onClick={handleCutoutExisting}
                        disabled={isPhotoBusy}
                        className="pressable text-[12px] font-medium text-[var(--muted)] inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        <Scissors className="w-3.5 h-3.5" strokeWidth={1.6} />
                        <span className="num">
                          {isCutting ? `Recortando ${cutPct}%` : "Quitar fondo"}
                        </span>
                      </button>
                    )}

                    {canUseAi && (
                      <button
                        type="button"
                        onClick={handleReanalyzeWithAi}
                        disabled={isPhotoBusy || isReanalyzing}
                        className="pressable text-[12px] font-medium text-[var(--muted)] inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        <Wand2 className="w-3.5 h-3.5" strokeWidth={1.6} />
                        <span>
                          {isReanalyzing ? "Analizando..." : "Re-analizar IA"}
                        </span>
                      </button>
                    )}
                  </div>

                  {hasBothVersions && showOriginal && (
                    <button
                      type="button"
                      onClick={handleUseOriginal}
                      disabled={isPhotoBusy}
                      className="pressable hover-surface w-full h-8 px-3 rounded-[6px] border border-[var(--control)] bg-[var(--surface)] text-[12px] font-medium text-[var(--text)] cursor-pointer disabled:opacity-50"
                    >
                      Usar original en el armario
                    </button>
                  )}
                </div>
              )}

              {aiRefreshNotice && (
                <p className="mt-2 text-[12px] text-[var(--muted)] text-center">
                  {aiRefreshNotice}
                </p>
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
                    <option value="wishlist">{STATUS_LABELS.wishlist}</option>
                  </select>
                </div>
              </div>

              {(draft.status === "wishlist" ||
                draft.price !== undefined ||
                Boolean(draft.purchaseUrl)) && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 rounded-[6px] border border-[var(--border)] bg-[var(--ground)] p-3">
                  <div>
                    <label
                      htmlFor="g-price"
                      className="block text-[12px] font-medium text-[var(--muted)] mb-1.5"
                    >
                      Precio (€, opcional)
                    </label>
                    <input
                      id="g-price"
                      type="text"
                      inputMode="decimal"
                      value={priceInput}
                      onChange={(e) => {
                        const raw = e.target.value;
                        if (!/^[0-9]*[.,]?[0-9]{0,2}$/.test(raw)) return;
                        setPriceInput(raw);
                        const trimmed = raw.trim();
                        const parsed = trimmed
                          ? Number(trimmed.replace(",", "."))
                          : NaN;
                        setDraft((prev) =>
                          prev
                            ? {
                                ...prev,
                                price:
                                  trimmed &&
                                  Number.isFinite(parsed) &&
                                  parsed >= 0
                                    ? parsed
                                    : undefined,
                              }
                            : prev
                        );
                      }}
                      placeholder="Ej. 49,95"
                      className="w-full h-9 px-3 rounded-[6px] border border-[var(--control)] bg-[var(--surface)] text-[14px] text-[var(--text)] placeholder:text-[var(--faint)] num"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label
                        htmlFor="g-url"
                        className="text-[12px] font-medium text-[var(--muted)]"
                      >
                        Enlace de tienda (opcional)
                      </label>
                      {sanitizeHttpUrl(draft.purchaseUrl) && (
                        <a
                          href={sanitizeHttpUrl(draft.purchaseUrl)}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--accent)] underline underline-offset-2"
                        >
                          <span>Abrir enlace</span>
                          <ExternalLink className="w-3 h-3" strokeWidth={1.7} />
                        </a>
                      )}
                    </div>
                    <input
                      id="g-url"
                      type="url"
                      value={draft.purchaseUrl ?? ""}
                      onChange={(e) =>
                        setDraft((prev) =>
                          prev ? { ...prev, purchaseUrl: e.target.value } : prev
                        )
                      }
                      placeholder="https://..."
                      className="w-full h-9 px-3 rounded-[6px] border border-[var(--control)] bg-[var(--surface)] text-[14px] text-[var(--text)] placeholder:text-[var(--faint)]"
                    />
                  </div>
                </div>
              )}

              {draft.status !== "archived" && (
                <div className="flex flex-wrap gap-2">
                  {draft.status === "wishlist" && (
                    <button
                      type="button"
                      onClick={() => void handleMoveWishlistToWardrobe()}
                      className="pressable hover-primary h-9 px-3.5 rounded-[6px] bg-[var(--primary)] text-[var(--primary-ink)] text-[12px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <ShoppingBag className="w-3.5 h-3.5" strokeWidth={1.7} />
                      <span>Ya la tengo · Pasar al armario</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={handleStyleWithGarment}
                    className="pressable hover-surface h-9 px-3.5 rounded-[6px] border border-[var(--control)] bg-[var(--surface)] text-[12px] font-medium text-[var(--text)] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Sparkles
                      className="w-3.5 h-3.5 text-[var(--accent)]"
                      strokeWidth={1.7}
                    />
                    <span>
                      {draft.status === "wishlist"
                        ? "Ver cómo combinaría"
                        : "Crear look con esta prenda"}
                    </span>
                  </button>
                </div>
              )}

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
                  htmlFor="g-brand"
                  className="block text-[12px] font-medium text-[var(--muted)] mb-1.5"
                >
                  Marca (opcional)
                </label>
                <input
                  id="g-brand"
                  type="text"
                  value={draft.brand ?? ""}
                  onChange={(e) =>
                    setDraft((prev) =>
                      prev ? { ...prev, brand: e.target.value } : prev
                    )
                  }
                  placeholder="Ej. Zara, COS, Nike..."
                  className="w-full h-10 px-3 rounded-[6px] border border-[var(--control)] bg-[var(--surface)] text-[14px] text-[var(--text)] placeholder:text-[var(--faint)]"
                />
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

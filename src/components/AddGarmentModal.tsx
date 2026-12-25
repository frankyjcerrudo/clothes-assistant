"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Camera,
  Check,
  Image as ImageIcon,
  Scissors,
  Sparkles,
  Upload,
  X,
} from "lucide-react";
import Link from "next/link";
import {
  CATEGORY_LABELS,
  CATEGORY_ORDER,
  SEASON_LABELS,
  SEASON_ORDER,
  sanitizeHttpUrl,
  type Garment,
  type GarmentCategory,
  type Season,
} from "@/types/wardrobe";
import {
  extractDominantColor,
  isAcceptedImageFile,
  normalizeAndCompressImage,
  rasterizeToPngDataUrl,
  removeGarmentBackground,
} from "@/lib/image/process";
import {
  analyzeGarmentWithAi,
  generateStudioGarmentPhoto,
} from "@/lib/ai/client";
import { useWardrobe } from "./WardrobeProvider";

type PhotoMode = "studio" | "cutout" | "original";

export function AddGarmentModal() {
  const {
    members,
    activeScope,
    currentMemberId,
    isAddModalOpen,
    addModalInitialStatus,
    geminiConfigured,
    authUser,
    closeAddModal,
    addGarment,
  } = useWardrobe();

  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const originalBlobRef = useRef<Blob | null>(null);
  const runIdRef = useRef(0);
  const wasOpenRef = useRef(false);

  const [isDragging, setIsDragging] = useState(false);
  const [originalUrl, setOriginalUrl] = useState<string | null>(null);
  const [studioUrl, setStudioUrl] = useState<string | null>(null);
  const [cutoutUrl, setCutoutUrl] = useState<string | null>(null);
  const [photoMode, setPhotoMode] = useState<PhotoMode>("original");

  const [autoStudio, setAutoStudio] = useState(true);
  const [isStudioLoading, setIsStudioLoading] = useState(false);
  const [studioError, setStudioError] = useState<string | null>(null);

  const [isCutting, setIsCutting] = useState(false);
  const [cutProgressPct, setCutProgressPct] = useState(0);
  const [cutProgressLabel, setCutProgressLabel] = useState("");
  const [photoError, setPhotoError] = useState<string | null>(null);

  const [autoAnalyze, setAutoAnalyze] = useState(true);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [aiDone, setAiDone] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiMissingKey, setAiMissingKey] = useState(false);

  const [ownerId, setOwnerId] = useState<string>("");
  const [name, setName] = useState("");
  const [category, setCategory] = useState<GarmentCategory>("tops");
  const [subcategory, setSubcategory] = useState("");
  const [primaryColor, setPrimaryColor] = useState("Gris");
  const [primaryColorHex, setPrimaryColorHex] = useState("#8A857C");
  const [seasons, setSeasons] = useState<Season[]>(["spring", "autumn"]);
  const [styles, setStyles] = useState<string[]>([]);
  const [formality, setFormality] = useState(3);
  const [material, setMaterial] = useState("");
  const [brand, setBrand] = useState("");
  const [notes, setNotes] = useState("");
  const [status, setStatus] = useState<"active" | "wishlist">("active");
  const [priceInput, setPriceInput] = useState("");
  const [purchaseUrl, setPurchaseUrl] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const canUseAi = geminiConfigured && Boolean(authUser);

  // Only reset when transitioning from closed -> open, so resuming from a
  // mobile camera app (which can trigger background auth/member refreshes)
  // never wipes the photo the user just took.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isAddModalOpen && !wasOpenRef.current) {
      wasOpenRef.current = true;
      runIdRef.current += 1;
      originalBlobRef.current = null;
      setIsDragging(false);
      setOriginalUrl(null);
      setStudioUrl(null);
      setCutoutUrl(null);
      setPhotoMode("original");
      setIsStudioLoading(false);
      setStudioError(null);
      setIsCutting(false);
      setCutProgressPct(0);
      setCutProgressLabel("");
      setPhotoError(null);
      setIsAnalyzing(false);
      setAiDone(false);
      setAiError(null);
      setAiMissingKey(false);
      setName("");
      setCategory("tops");
      setSubcategory("");
      setPrimaryColor("Gris");
      setPrimaryColorHex("#8A857C");
      setSeasons(["spring", "autumn"]);
      setStyles([]);
      setFormality(3);
      setMaterial("");
      setBrand("");
      setNotes("");
      setStatus(addModalInitialStatus);
      setPriceInput("");
      setPurchaseUrl("");
      setIsSaving(false);

      const preferredOwner =
        activeScope !== "all" && members.some((m) => m.id === activeScope)
          ? activeScope
          : currentMemberId || members[0]?.id || "";
      setOwnerId(preferredOwner);

      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (!isAddModalOpen && wasOpenRef.current) {
      wasOpenRef.current = false;
      if (dialog.open) {
        dialog.close();
      }
    }
  }, [isAddModalOpen, addModalInitialStatus, activeScope, currentMemberId, members]);

  const runGeminiAnalysis = useCallback(
    async (sourceUrl: string, currentRun: number) => {
      setIsAnalyzing(true);
      setAiError(null);
      setAiMissingKey(false);
      setAiDone(false);

      try {
        const pngDataUrl = await rasterizeToPngDataUrl(sourceUrl, 1024);
        const res = await analyzeGarmentWithAi(pngDataUrl);

        if (runIdRef.current !== currentRun) return;

        if (!res.data?.analysis) {
          if (res.missingApiKey) {
            setAiMissingKey(true);
          } else {
            setAiError(res.error || "No se pudo analizar la prenda con IA.");
          }
          return;
        }

        const a = res.data.analysis;
        setName(a.name);
        setCategory(a.category);
        setSubcategory(a.subcategory);
        setPrimaryColor(a.primaryColor);
        setPrimaryColorHex(a.primaryColorHex);
        setSeasons(a.seasons);
        setStyles(a.styles);
        setFormality(Math.round(Math.min(5, Math.max(1, a.formality))));
        setMaterial(a.material);
        if (a.brand?.trim()) {
          setBrand(a.brand.trim());
        }
        setNotes(a.notes);
        setAiDone(true);
      } catch {
        if (runIdRef.current !== currentRun) return;
        setAiError("Error de conexión al analizar la prenda con Gemini.");
      } finally {
        if (runIdRef.current === currentRun) {
          setIsAnalyzing(false);
        }
      }
    },
    []
  );

  const runStudioEnhancement = useCallback(
    async (sourceUrl: string, currentRun: number, hint?: string) => {
      setIsStudioLoading(true);
      setStudioError(null);

      try {
        const pngDataUrl = await rasterizeToPngDataUrl(sourceUrl, 1024);
        const res = await generateStudioGarmentPhoto(pngDataUrl, hint);

        if (runIdRef.current !== currentRun) return;

        if (!res.data?.imageDataUrl) {
          setStudioError(
            res.error ||
              "No se pudo generar la foto de catálogo. Puedes guardar la original o reintentarlo."
          );
          return;
        }

        setStudioUrl(res.data.imageDataUrl);
        setPhotoMode("studio");
      } catch {
        if (runIdRef.current !== currentRun) return;
        setStudioError(
          "No se pudo conectar con la IA para crear la foto de catálogo."
        );
      } finally {
        if (runIdRef.current === currentRun) {
          setIsStudioLoading(false);
        }
      }
    },
    []
  );

  const runLocalCutout = useCallback(async (blob: Blob, currentRun: number) => {
    setIsCutting(true);
    setPhotoError(null);
    setCutProgressPct(4);
    setCutProgressLabel("Preparando imagen...");

    try {
      const resultDataUrl = await removeGarmentBackground(blob, (pct, label) => {
        if (runIdRef.current !== currentRun) return;
        setCutProgressPct(pct);
        setCutProgressLabel(label);
      });
      if (runIdRef.current !== currentRun) return;
      setCutoutUrl(resultDataUrl);
      setPhotoMode("cutout");

      const detected = await extractDominantColor(resultDataUrl);
      if (runIdRef.current !== currentRun) return;
      setPrimaryColor(detected.name);
      setPrimaryColorHex(detected.hex);
    } catch {
      if (runIdRef.current !== currentRun) return;
      setPhotoError(
        "No se pudo recortar el fondo localmente. Puedes usar la foto de catálogo IA o la original."
      );
    } finally {
      if (runIdRef.current === currentRun) {
        setIsCutting(false);
      }
    }
  }, []);

  const handleFile = useCallback(
    async (file: File) => {
      if (!isAcceptedImageFile(file)) {
        setPhotoError(
          "Selecciona un archivo de imagen válido (JPG, PNG, WebP o HEIC)."
        );
        return;
      }

      const currentRun = ++runIdRef.current;
      setPhotoError(null);
      setStudioError(null);
      setStudioUrl(null);
      setCutoutUrl(null);
      setPhotoMode("original");

      try {
        const processed = await normalizeAndCompressImage(file, 1280);
        if (runIdRef.current !== currentRun) return;

        originalBlobRef.current = processed.blob;
        setOriginalUrl(processed.dataUrl);

        if (!name.trim()) {
          const cleanName = file.name
            .replace(/\.[^.]+$/, "")
            .replace(/[_-]+/g, " ")
            .trim();
          if (
            cleanName &&
            !/^(img|pxl|dsc|photo|image|screenshot|\d)/i.test(cleanName)
          ) {
            setName(cleanName.charAt(0).toUpperCase() + cleanName.slice(1));
          }
        }

        const initialColor = await extractDominantColor(processed.dataUrl);
        if (runIdRef.current !== currentRun) return;
        setPrimaryColor(initialColor.name);
        setPrimaryColorHex(initialColor.hex);

        const tasks: Promise<void>[] = [];
        if (autoStudio && canUseAi) {
          tasks.push(runStudioEnhancement(processed.dataUrl, currentRun));
        }
        if (autoAnalyze && canUseAi) {
          tasks.push(runGeminiAnalysis(processed.dataUrl, currentRun));
        }
        await Promise.all(tasks);
      } catch {
        if (runIdRef.current !== currentRun) return;
        setPhotoError(
          "No se pudo leer la foto de la cámara. Prueba a elegirla desde la galería o hacerla de nuevo."
        );
      }
    },
    [autoAnalyze, autoStudio, canUseAi, name, runGeminiAnalysis, runStudioEnhancement]
  );

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void handleFile(file);
    }
    e.target.value = "";
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void handleFile(file);
    }
  };

  const handleManualStudio = () => {
    if (!originalUrl || isStudioLoading) return;
    const currentRun = ++runIdRef.current;
    const hint = [name.trim(), subcategory.trim()].filter(Boolean).join(" · ");
    void runStudioEnhancement(originalUrl, currentRun, hint || undefined);
  };

  const handleManualCutout = () => {
    if (!originalBlobRef.current || isCutting) return;
    const currentRun = ++runIdRef.current;
    void runLocalCutout(originalBlobRef.current, currentRun);
  };

  const toggleSeason = (season: Season) => {
    setSeasons((prev) => {
      if (prev.includes(season)) {
        return prev.length > 1 ? prev.filter((s) => s !== season) : prev;
      }
      return [...prev, season];
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!originalUrl || isSaving) return;

    setIsSaving(true);
    const isStudio = photoMode === "studio" && Boolean(studioUrl);
    const isCutout = photoMode === "cutout" && Boolean(cutoutUrl);
    const finalImageUrl = isStudio
      ? studioUrl!
      : isCutout
        ? cutoutUrl!
        : originalUrl;

    const parsedPrice = priceInput.trim()
      ? Number(priceInput.replace(",", "."))
      : NaN;
    const validPrice =
      status === "wishlist" && Number.isFinite(parsedPrice) && parsedPrice >= 0
        ? Number(parsedPrice.toFixed(2))
        : undefined;
    const validPurchaseUrl =
      status === "wishlist" ? sanitizeHttpUrl(purchaseUrl) : undefined;

    const garment: Garment = {
      id: crypto.randomUUID(),
      ownerId: ownerId || currentMemberId || members[0]?.id || "member-1",
      name:
        name.trim() ||
        `${CATEGORY_LABELS[category]} ${primaryColor.toLowerCase()}`,
      category,
      subcategory: subcategory.trim() || CATEGORY_LABELS[category],
      primaryColor: primaryColor.trim() || "Neutro",
      primaryColorHex,
      seasons: seasons.length > 0 ? seasons : ["spring", "autumn"],
      styles,
      formality,
      material: material.trim() || "Sin especificar",
      brand: brand.trim() || undefined,
      notes: notes.trim() || undefined,
      imageUrl: finalImageUrl,
      originalImageUrl: isStudio || isCutout ? originalUrl : undefined,
      bgRemoved: isStudio || isCutout,
      studioEnhanced: isStudio,
      isDemo: false,
      isFavorite: false,
      status,
      price: validPrice,
      purchaseUrl: validPurchaseUrl,
      createdAt: new Date().toISOString(),
    };

    await addGarment(garment);
    setIsSaving(false);
    closeAddModal();
  };

  const previewUrl =
    photoMode === "studio" && studioUrl
      ? studioUrl
      : photoMode === "cutout" && cutoutUrl
        ? cutoutUrl
        : originalUrl;
  const isBusyImage = isStudioLoading || isCutting;

  return (
    <dialog
      ref={dialogRef}
      className="wardrobe-dialog"
      onCancel={(e) => {
        e.preventDefault();
        closeAddModal();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) {
          closeAddModal();
        }
      }}
      aria-labelledby="add-garment-title"
    >
      <div className="flex flex-col max-h-[92dvh] sm:max-h-[min(88dvh,780px)]">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-[var(--border)] bg-[var(--surface)] shrink-0">
          <h2
            id="add-garment-title"
            className="text-[15px] font-semibold text-[var(--text)]"
          >
            Añadir prenda
          </h2>
          <button
            type="button"
            onClick={closeAddModal}
            aria-label="Cerrar"
            className="pressable hover-surface w-9 h-9 rounded-[6px] border border-[var(--border)] flex items-center justify-center cursor-pointer text-[var(--muted)]"
          >
            <X className="w-4 h-4" strokeWidth={1.6} />
          </button>
        </div>

        {/* Body */}
        <form
          onSubmit={handleSubmit}
          className="overflow-y-auto overscroll-contain flex-1 grid grid-cols-1 md:grid-cols-[296px_1fr]"
        >
          {/* Left: Upload & Studio Photo IA */}
          <div className="bg-[var(--raised)] p-5 flex flex-col gap-3.5 border-b md:border-b-0 md:border-r border-[var(--border)]">
            <input
              ref={cameraInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handleFileChange}
              className="hidden"
            />
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleFileChange}
              className="hidden"
            />

            {!previewUrl ? (
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
                className={`aspect-[3/4] rounded-[8px] border border-dashed flex flex-col items-center justify-center gap-4 p-5 text-center transition-colors ${
                  isDragging
                    ? "border-[var(--accent)] bg-[var(--accent-soft)]"
                    : "border-[var(--control)] bg-[var(--surface)]"
                }`}
              >
                <Upload
                  className="w-6 h-6 text-[var(--muted)]"
                  strokeWidth={1.5}
                />
                <div>
                  <p className="text-[14px] font-medium text-[var(--text)]">
                    Sube una foto de la prenda
                  </p>
                  <p className="text-[12px] text-[var(--muted)] mt-1">
                    La IA la convierte en foto de catálogo limpia y sin arrugas
                  </p>
                </div>

                <div className="flex flex-col w-full gap-2">
                  <button
                    type="button"
                    onClick={() => cameraInputRef.current?.click()}
                    className="pressable hover-primary h-10 px-3 rounded-[6px] bg-[var(--primary)] text-[var(--primary-ink)] text-[13px] font-medium flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Camera className="w-4 h-4" strokeWidth={1.6} />
                    <span>Hacer foto</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="pressable hover-surface h-10 px-3 rounded-[6px] border border-[var(--control)] bg-[var(--surface)] text-[var(--text)] text-[13px] font-medium flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <ImageIcon className="w-4 h-4" strokeWidth={1.6} />
                    <span>Elegir de galería</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                <div className="relative aspect-[3/4] rounded-[8px] border border-[var(--border)] bg-[var(--surface)] overflow-hidden flex items-center justify-center">
                  <img
                    src={previewUrl}
                    alt={name || "Vista previa de prenda"}
                    className={
                      photoMode === "studio" && studioUrl
                        ? "w-full h-full object-cover"
                        : "w-full h-full object-contain p-3"
                    }
                  />
                </div>

                {/* Studio AI progress */}
                {isStudioLoading && (
                  <div className="rounded-[6px] border border-[var(--border)] bg-[var(--surface)] p-3">
                    <div className="flex items-center gap-2 text-[12px] font-medium text-[var(--text)]">
                      <Sparkles
                        className="w-3.5 h-3.5 text-[var(--accent)] shrink-0"
                        strokeWidth={1.7}
                      />
                      <span>Creando foto profesional de catálogo...</span>
                    </div>
                    <p className="text-[11px] text-[var(--faint)] mt-1">
                      Eliminando arrugas, objetos y ajustando iluminación de
                      estudio. Suele tardar 6–12 s.
                    </p>
                  </div>
                )}

                {/* Local cutout progress */}
                {isCutting && (
                  <div className="rounded-[6px] border border-[var(--border)] bg-[var(--surface)] p-3">
                    <div className="flex items-center justify-between gap-2 text-[12px] mb-1.5">
                      <span className="font-medium text-[var(--text)] truncate">
                        {cutProgressLabel}
                      </span>
                      <span className="num text-[var(--muted)] shrink-0">
                        {cutProgressPct}%
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-[var(--active)] overflow-hidden">
                      <div
                        className="h-full bg-[var(--accent)] transition-all duration-200"
                        style={{ width: `${Math.max(4, cutProgressPct)}%` }}
                      />
                    </div>
                  </div>
                )}

                {/* Mode switcher when enhanced / cutout versions exist */}
                {!isBusyImage && (studioUrl || cutoutUrl) && (
                  <div
                    className={`grid gap-1 p-0.5 rounded-[6px] border border-[var(--control)] bg-[var(--surface)] ${
                      studioUrl && cutoutUrl ? "grid-cols-3" : "grid-cols-2"
                    }`}
                  >
                    {studioUrl && (
                      <button
                        type="button"
                        onClick={() => setPhotoMode("studio")}
                        className={`pressable h-8 rounded-[4px] text-[12px] font-medium cursor-pointer ${
                          photoMode === "studio"
                            ? "bg-[var(--primary)] text-[var(--primary-ink)]"
                            : "text-[var(--muted)]"
                        }`}
                      >
                        Catálogo IA
                      </button>
                    )}
                    {cutoutUrl && (
                      <button
                        type="button"
                        onClick={() => setPhotoMode("cutout")}
                        className={`pressable h-8 rounded-[4px] text-[12px] font-medium cursor-pointer ${
                          photoMode === "cutout"
                            ? "bg-[var(--primary)] text-[var(--primary-ink)]"
                            : "text-[var(--muted)]"
                        }`}
                      >
                        Sin fondo
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setPhotoMode("original")}
                      className={`pressable h-8 rounded-[4px] text-[12px] font-medium cursor-pointer ${
                        photoMode === "original"
                          ? "bg-[var(--primary)] text-[var(--primary-ink)]"
                          : "text-[var(--muted)]"
                      }`}
                    >
                      Original
                    </button>
                  </div>
                )}

                {/* Manual Studio / Cutout actions */}
                {!isBusyImage && (
                  <div className="flex flex-col gap-1.5">
                    {canUseAi && (
                      <button
                        type="button"
                        onClick={handleManualStudio}
                        className="pressable hover-surface h-9 px-3 rounded-[6px] border border-[var(--control)] bg-[var(--surface)] text-[12px] font-medium text-[var(--text)] flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Sparkles
                          className="w-3.5 h-3.5 text-[var(--accent)]"
                          strokeWidth={1.7}
                        />
                        <span>
                          {studioUrl
                            ? "Regenerar catálogo IA"
                            : "Convertir a foto de catálogo IA"}
                        </span>
                      </button>
                    )}

                    {!cutoutUrl && (
                      <button
                        type="button"
                        onClick={handleManualCutout}
                        className="pressable hover-surface h-8 px-3 rounded-[6px] text-[12px] font-medium text-[var(--muted)] flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Scissors className="w-3.5 h-3.5" strokeWidth={1.6} />
                        <span>Solo quitar fondo (rápido local)</span>
                      </button>
                    )}
                  </div>
                )}

                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="pressable text-[12px] font-medium text-[var(--muted)] underline underline-offset-2 cursor-pointer"
                  >
                    Galería
                  </button>
                  <button
                    type="button"
                    onClick={() => cameraInputRef.current?.click()}
                    className="pressable text-[12px] font-medium text-[var(--muted)] underline underline-offset-2 cursor-pointer"
                  >
                    Hacer otra foto
                  </button>
                </div>
              </div>
            )}

            {/* Toggles */}
            <div className="flex flex-col gap-2">
              <label className="flex items-center gap-2 text-[12px] text-[var(--muted)] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={autoStudio && canUseAi}
                  disabled={!canUseAi}
                  onChange={(e) => setAutoStudio(e.target.checked)}
                  className="w-4 h-4 accent-[var(--accent)] disabled:opacity-50"
                />
                <span>
                  Foto profesional de catálogo IA
                  {!canUseAi ? " (requiere sesión e IA)" : ""}
                </span>
              </label>

              <label className="flex items-center gap-2 text-[12px] text-[var(--muted)] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={autoAnalyze && canUseAi}
                  disabled={!canUseAi}
                  onChange={(e) => setAutoAnalyze(e.target.checked)}
                  className="w-4 h-4 accent-[var(--accent)] disabled:opacity-50"
                />
                <span>
                  Auto-etiquetar con Gemini IA
                  {!canUseAi ? " (sin clave)" : ""}
                </span>
              </label>
            </div>

            {studioError && (
              <p className="text-[12px] leading-[1.4] text-[var(--negative)] bg-[var(--negative-soft)] border border-[#e7c5c2] rounded-[6px] px-3 py-2">
                {studioError}
              </p>
            )}

            {photoError && (
              <p className="text-[12px] leading-[1.4] text-[var(--negative)] bg-[var(--negative-soft)] border border-[#e7c5c2] rounded-[6px] px-3 py-2">
                {photoError}
              </p>
            )}
          </div>

          {/* Right: Metadata Form */}
          <div className="p-5 flex flex-col gap-4 bg-[var(--surface)]">
            {originalUrl && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-[6px] border border-[var(--border)] bg-[var(--ground)] px-3 py-2.5">
                <div className="flex items-center gap-2 text-[12px] min-w-0">
                  <Sparkles
                    className="w-4 h-4 text-[var(--accent)] shrink-0"
                    strokeWidth={1.6}
                  />
                  <span className="text-[var(--text)] font-medium truncate">
                    {isAnalyzing
                      ? "Analizando prenda con Gemini..."
                      : aiDone
                        ? "Datos completados con Gemini"
                        : aiMissingKey
                          ? "Falta secreto GEMINI_API_KEY en Supabase"
                          : "Autocompletar ficha con IA"}
                  </span>
                </div>

                {aiMissingKey ? (
                  <Link
                    href="/settings"
                    onClick={closeAddModal}
                    className="text-[12px] font-medium text-[var(--accent)] underline underline-offset-2 shrink-0"
                  >
                    Ver Ajustes
                  </Link>
                ) : (
                  <button
                    type="button"
                    disabled={isAnalyzing || !canUseAi}
                    onClick={() =>
                      void runGeminiAnalysis(
                        previewUrl ?? originalUrl,
                        runIdRef.current
                      )
                    }
                    className="pressable hover-surface h-7 px-2.5 rounded-[5px] border border-[var(--control)] bg-[var(--surface)] text-[12px] font-medium text-[var(--text)] cursor-pointer disabled:opacity-50 shrink-0"
                  >
                    {isAnalyzing
                      ? "Analizando..."
                      : aiDone
                        ? "Reanalizar"
                        : "Analizar con Gemini"}
                  </button>
                )}
              </div>
            )}

            {aiError && (
              <p className="text-[12px] leading-[1.4] text-[var(--negative)] bg-[var(--negative-soft)] border border-[#e7c5c2] rounded-[6px] px-3 py-2">
                {aiError}
              </p>
            )}

            <div>
              <p className="text-[12px] font-medium text-[var(--muted)] mb-1.5">
                Guardar en
              </p>
              <div className="inline-flex rounded-[6px] border border-[var(--control)] p-0.5 bg-[var(--raised)]">
                <button
                  type="button"
                  onClick={() => setStatus("active")}
                  className={`pressable h-8 px-3.5 rounded-[4px] text-[13px] cursor-pointer ${
                    status === "active"
                      ? "bg-[var(--surface)] text-[var(--text)] font-medium border border-[var(--border)]"
                      : "text-[var(--muted)] border border-transparent"
                  }`}
                >
                  Mi armario
                </button>
                <button
                  type="button"
                  onClick={() => setStatus("wishlist")}
                  className={`pressable h-8 px-3.5 rounded-[4px] text-[13px] cursor-pointer ${
                    status === "wishlist"
                      ? "bg-[var(--surface)] text-[var(--text)] font-medium border border-[var(--border)]"
                      : "text-[var(--muted)] border border-transparent"
                  }`}
                >
                  Lista de deseos
                </button>
              </div>
            </div>

            {status === "wishlist" && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 rounded-[6px] border border-[var(--border)] bg-[var(--ground)] p-3">
                <div>
                  <label
                    htmlFor="add-g-price"
                    className="block text-[12px] font-medium text-[var(--muted)] mb-1.5"
                  >
                    Precio aprox. (€, opcional)
                  </label>
                  <input
                    id="add-g-price"
                    type="text"
                    inputMode="decimal"
                    value={priceInput}
                    onChange={(e) => {
                      const next = e.target.value;
                      if (/^[0-9]*[.,]?[0-9]{0,2}$/.test(next)) {
                        setPriceInput(next);
                      }
                    }}
                    placeholder="Ej. 49,95"
                    className="w-full h-10 px-3 rounded-[6px] border border-[var(--control)] bg-[var(--surface)] text-[14px] text-[var(--text)] placeholder:text-[var(--faint)] num"
                  />
                </div>

                <div>
                  <label
                    htmlFor="add-g-url"
                    className="block text-[12px] font-medium text-[var(--muted)] mb-1.5"
                  >
                    Enlace de compra (opcional)
                  </label>
                  <input
                    id="add-g-url"
                    type="url"
                    value={purchaseUrl}
                    onChange={(e) => setPurchaseUrl(e.target.value)}
                    placeholder="https://..."
                    className="w-full h-10 px-3 rounded-[6px] border border-[var(--control)] bg-[var(--surface)] text-[14px] text-[var(--text)] placeholder:text-[var(--faint)]"
                  />
                </div>
              </div>
            )}

            <div>
              <p className="text-[12px] font-medium text-[var(--muted)] mb-1.5">
                Pertenece a
              </p>
              <div className="inline-flex rounded-[6px] border border-[var(--control)] p-0.5 bg-[var(--raised)]">
                {members.map((member) => {
                  const selected = ownerId === member.id;
                  return (
                    <button
                      key={member.id}
                      type="button"
                      onClick={() => setOwnerId(member.id)}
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
              <label
                htmlFor="add-g-name"
                className="block text-[12px] font-medium text-[var(--muted)] mb-1.5"
              >
                Nombre de la prenda
              </label>
              <input
                id="add-g-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ej. Camisa de lino blanca"
                className="w-full h-10 px-3 rounded-[6px] border border-[var(--control)] bg-[var(--surface)] text-[14px] text-[var(--text)] placeholder:text-[var(--faint)]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label
                  htmlFor="add-g-category"
                  className="block text-[12px] font-medium text-[var(--muted)] mb-1.5"
                >
                  Categoría
                </label>
                <select
                  id="add-g-category"
                  value={category}
                  onChange={(e) =>
                    setCategory(e.target.value as GarmentCategory)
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
                  htmlFor="add-g-sub"
                  className="block text-[12px] font-medium text-[var(--muted)] mb-1.5"
                >
                  Tipo / subcategoría
                </label>
                <input
                  id="add-g-sub"
                  type="text"
                  value={subcategory}
                  onChange={(e) => setSubcategory(e.target.value)}
                  placeholder="Ej. Camisa, Vaquero, Blazer..."
                  className="w-full h-10 px-3 rounded-[6px] border border-[var(--control)] bg-[var(--surface)] text-[14px] text-[var(--text)] placeholder:text-[var(--faint)]"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="add-g-color-name"
                className="block text-[12px] font-medium text-[var(--muted)] mb-1.5"
              >
                Color principal (detectado de la foto)
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  aria-label="Selector de color"
                  value={primaryColorHex}
                  onChange={(e) => setPrimaryColorHex(e.target.value)}
                  className="w-10 h-10 p-0.5 rounded-[6px] border border-[var(--control)] bg-[var(--surface)] cursor-pointer shrink-0"
                />
                <input
                  id="add-g-color-name"
                  type="text"
                  value={primaryColor}
                  onChange={(e) => setPrimaryColor(e.target.value)}
                  className="flex-1 h-10 px-3 rounded-[6px] border border-[var(--control)] bg-[var(--surface)] text-[14px] text-[var(--text)]"
                />
              </div>
            </div>

            <div>
              <p className="text-[12px] font-medium text-[var(--muted)] mb-1.5">
                Temporadas
              </p>
              <div className="flex flex-wrap gap-1.5">
                {SEASON_ORDER.map((season) => {
                  const active = seasons.includes(season);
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

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label
                  htmlFor="add-g-material"
                  className="block text-[12px] font-medium text-[var(--muted)] mb-1.5"
                >
                  Material
                </label>
                <input
                  id="add-g-material"
                  type="text"
                  value={material}
                  onChange={(e) => setMaterial(e.target.value)}
                  placeholder="Ej. Algodón, Lino, Lana..."
                  className="w-full h-10 px-3 rounded-[6px] border border-[var(--control)] bg-[var(--surface)] text-[14px] text-[var(--text)] placeholder:text-[var(--faint)]"
                />
              </div>

              <div>
                <label
                  htmlFor="add-g-brand"
                  className="block text-[12px] font-medium text-[var(--muted)] mb-1.5"
                >
                  Marca (opcional)
                </label>
                <input
                  id="add-g-brand"
                  type="text"
                  value={brand}
                  onChange={(e) => setBrand(e.target.value)}
                  placeholder="Ej. Zara, COS, Mango..."
                  className="w-full h-10 px-3 rounded-[6px] border border-[var(--control)] bg-[var(--surface)] text-[14px] text-[var(--text)] placeholder:text-[var(--faint)]"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="add-g-notes"
                className="block text-[12px] font-medium text-[var(--muted)] mb-1.5"
              >
                Notas (opcional)
              </label>
              <textarea
                id="add-g-notes"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Corte, talla o cómo te gusta combinarla..."
                className="w-full px-3 py-2 rounded-[6px] border border-[var(--control)] bg-[var(--surface)] text-[14px] text-[var(--text)] resize-none placeholder:text-[var(--faint)]"
              />
            </div>

            <div className="pt-3 mt-1 border-t border-[var(--rule)] flex flex-wrap items-center justify-between gap-3">
              <p className="text-[12px] text-[var(--faint)]">
                {styles.length > 0
                  ? `Estilos: ${styles.join(", ")}`
                  : "Puedes editar cualquier campo antes de guardar."}
              </p>

              <button
                type="submit"
                disabled={!originalUrl || isBusyImage || isSaving}
                className="pressable hover-primary h-10 px-4 rounded-[6px] bg-[var(--primary)] text-[var(--primary-ink)] text-[13px] font-medium flex items-center gap-1.5 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed shrink-0"
              >
                <Check className="w-4 h-4" strokeWidth={1.8} />
                <span>
                  {isSaving
                    ? "Guardando..."
                    : isStudioLoading
                      ? "Mejorando foto..."
                      : isCutting
                        ? "Recortando..."
                        : status === "wishlist"
                          ? "Guardar en deseos"
                          : "Guardar prenda"}
                </span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </dialog>
  );
}

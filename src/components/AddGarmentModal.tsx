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
  type Garment,
  type GarmentAnalysis,
  type GarmentCategory,
  type Season,
} from "@/types/wardrobe";
import {
  extractDominantColor,
  normalizeAndCompressImage,
  rasterizeToPngDataUrl,
  removeGarmentBackground,
} from "@/lib/image/process";
import { useWardrobe } from "./WardrobeProvider";

export function AddGarmentModal() {
  const {
    members,
    activeScope,
    isAddModalOpen,
    geminiConfigured,
    closeAddModal,
    addGarment,
  } = useWardrobe();

  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const originalBlobRef = useRef<Blob | null>(null);
  const runIdRef = useRef(0);

  const [isDragging, setIsDragging] = useState(false);
  const [originalUrl, setOriginalUrl] = useState<string | null>(null);
  const [cutoutUrl, setCutoutUrl] = useState<string | null>(null);
  const [useCutout, setUseCutout] = useState(true);
  const [autoCutout, setAutoCutout] = useState(true);

  const [isProcessing, setIsProcessing] = useState(false);
  const [progressPct, setProgressPct] = useState(0);
  const [progressLabel, setProgressLabel] = useState("");
  const [cutoutError, setCutoutError] = useState<string | null>(null);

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
  const [isSaving, setIsSaving] = useState(false);

  const resetForm = useCallback(() => {
    runIdRef.current += 1;
    originalBlobRef.current = null;
    setIsDragging(false);
    setOriginalUrl(null);
    setCutoutUrl(null);
    setUseCutout(true);
    setIsProcessing(false);
    setProgressPct(0);
    setProgressLabel("");
    setCutoutError(null);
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
    setIsSaving(false);
    const preferredOwner =
      activeScope !== "all" && members.some((m) => m.id === activeScope)
        ? activeScope
        : members[0]?.id ?? "";
    setOwnerId(preferredOwner);
  }, [activeScope, members]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isAddModalOpen) {
      resetForm();
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [isAddModalOpen, resetForm]);

  const runGeminiAnalysis = useCallback(
    async (sourceUrl: string, currentRun: number) => {
      setIsAnalyzing(true);
      setAiError(null);
      setAiMissingKey(false);
      setAiDone(false);

      try {
        const pngDataUrl = await rasterizeToPngDataUrl(sourceUrl, 1024);
        const res = await fetch("/api/ai/analyze-garment", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ imageDataUrl: pngDataUrl }),
        });

        const data = (await res.json()) as {
          analysis?: GarmentAnalysis;
          error?: string;
          missingApiKey?: boolean;
        };

        if (runIdRef.current !== currentRun) return;

        if (!res.ok || !data.analysis) {
          if (data.missingApiKey) {
            setAiMissingKey(true);
          } else {
            setAiError(data.error || "No se pudo analizar la prenda con IA.");
          }
          return;
        }

        const a = data.analysis;
        setName(a.name);
        setCategory(a.category);
        setSubcategory(a.subcategory);
        setPrimaryColor(a.primaryColor);
        setPrimaryColorHex(a.primaryColorHex);
        setSeasons(a.seasons);
        setStyles(a.styles);
        setFormality(Math.round(Math.min(5, Math.max(1, a.formality))));
        setMaterial(a.material);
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

  const runBackgroundRemoval = useCallback(async (blob: Blob, currentRun: number) => {
    setIsProcessing(true);
    setCutoutError(null);
    setProgressPct(4);
    setProgressLabel("Preparando imagen...");

    try {
      const resultDataUrl = await removeGarmentBackground(blob, (pct, label) => {
        if (runIdRef.current !== currentRun) return;
        setProgressPct(pct);
        setProgressLabel(label);
      });
      if (runIdRef.current !== currentRun) return;
      setCutoutUrl(resultDataUrl);
      setUseCutout(true);

      const detected = await extractDominantColor(resultDataUrl);
      if (runIdRef.current !== currentRun) return;
      setPrimaryColor(detected.name);
      setPrimaryColorHex(detected.hex);
    } catch {
      if (runIdRef.current !== currentRun) return;
      setCutoutError(
        "No se pudo recortar el fondo automáticamente. Puedes guardar la foto original o reintentarlo."
      );
      setUseCutout(false);
    } finally {
      if (runIdRef.current === currentRun) {
        setIsProcessing(false);
      }
    }
  }, []);

  const handleFile = useCallback(
    async (file: File) => {
      if (!file.type.startsWith("image/")) {
        setCutoutError("Selecciona un archivo de imagen válido (JPG, PNG o WebP).");
        return;
      }

      const currentRun = ++runIdRef.current;
      setCutoutError(null);
      setCutoutUrl(null);
      setUseCutout(false);

      try {
        const processed = await normalizeAndCompressImage(file, 1280);
        if (runIdRef.current !== currentRun) return;

        originalBlobRef.current = processed.blob;
        setOriginalUrl(processed.dataUrl);

        // Suggest base garment name from filename if user hasn't typed one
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
        if (autoCutout) {
          tasks.push(runBackgroundRemoval(processed.blob, currentRun));
        }
        if (autoAnalyze && geminiConfigured) {
          tasks.push(runGeminiAnalysis(processed.dataUrl, currentRun));
        }
        await Promise.all(tasks);
      } catch {
        if (runIdRef.current !== currentRun) return;
        setCutoutError("No se pudo procesar esa imagen. Prueba con otra foto.");
      }
    },
    [autoAnalyze, autoCutout, geminiConfigured, name, runBackgroundRemoval, runGeminiAnalysis]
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

  const handleManualCutout = () => {
    if (!originalBlobRef.current || isProcessing) return;
    const currentRun = ++runIdRef.current;
    void runBackgroundRemoval(originalBlobRef.current, currentRun);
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
    const hasCutout = Boolean(cutoutUrl && useCutout);
    const finalImageUrl = hasCutout && cutoutUrl ? cutoutUrl : originalUrl;

    const garment: Garment = {
      id: `g-${crypto.randomUUID()}`,
      ownerId: ownerId || members[0]?.id || "member-1",
      name: name.trim() || `${CATEGORY_LABELS[category]} ${primaryColor.toLowerCase()}`,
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
      originalImageUrl: cutoutUrl ? originalUrl : undefined,
      bgRemoved: hasCutout,
      isDemo: false,
      isFavorite: false,
      status: "active",
      createdAt: new Date().toISOString(),
    };

    await addGarment(garment);
    setIsSaving(false);
    closeAddModal();
  };

  const previewUrl = useCutout && cutoutUrl ? cutoutUrl : originalUrl;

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
          className="overflow-y-auto overscroll-contain flex-1 grid grid-cols-1 md:grid-cols-[290px_1fr]"
        >
          {/* Left: Upload & Background Removal */}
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
                    Mejor con luz natural y fondo liso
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
                <div className="aspect-[3/4] rounded-[8px] border border-[var(--border)] bg-[var(--surface)] p-4 flex items-center justify-center overflow-hidden">
                  <img
                    src={previewUrl}
                    alt={name || "Vista previa de prenda"}
                    className="w-full h-full object-contain"
                  />
                </div>

                {/* Progress bar when cutting out background */}
                {isProcessing && (
                  <div className="rounded-[6px] border border-[var(--border)] bg-[var(--surface)] p-3">
                    <div className="flex items-center justify-between gap-2 text-[12px] mb-1.5">
                      <span className="font-medium text-[var(--text)] truncate">
                        {progressLabel}
                      </span>
                      <span className="num text-[var(--muted)] shrink-0">
                        {progressPct}%
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-[var(--active)] overflow-hidden">
                      <div
                        className="h-full bg-[var(--accent)] transition-all duration-200"
                        style={{ width: `${Math.max(4, progressPct)}%` }}
                      />
                    </div>
                    <p className="text-[11px] text-[var(--faint)] mt-1.5">
                      La primera vez descarga el modelo local (~40 MB); luego es
                      mucho más rápido.
                    </p>
                  </div>
                )}

                {/* Compare cutout vs original */}
                {!isProcessing && cutoutUrl && (
                  <div className="grid grid-cols-2 gap-1 p-0.5 rounded-[6px] border border-[var(--control)] bg-[var(--surface)]">
                    <button
                      type="button"
                      onClick={() => setUseCutout(true)}
                      className={`pressable h-8 rounded-[4px] text-[12px] font-medium cursor-pointer ${
                        useCutout
                          ? "bg-[var(--primary)] text-[var(--primary-ink)]"
                          : "text-[var(--muted)]"
                      }`}
                    >
                      Sin fondo
                    </button>
                    <button
                      type="button"
                      onClick={() => setUseCutout(false)}
                      className={`pressable h-8 rounded-[4px] text-[12px] font-medium cursor-pointer ${
                        !useCutout
                          ? "bg-[var(--primary)] text-[var(--primary-ink)]"
                          : "text-[var(--muted)]"
                      }`}
                    >
                      Original
                    </button>
                  </div>
                )}

                {/* Manual retry/trigger */}
                {!isProcessing && !cutoutUrl && (
                  <button
                    type="button"
                    onClick={handleManualCutout}
                    className="pressable hover-surface h-9 px-3 rounded-[6px] border border-[var(--control)] bg-[var(--surface)] text-[13px] font-medium text-[var(--text)] flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Scissors className="w-4 h-4" strokeWidth={1.6} />
                    <span>Quitar fondo ahora</span>
                  </button>
                )}

                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="pressable text-[12px] font-medium text-[var(--muted)] underline underline-offset-2 cursor-pointer"
                  >
                    Cambiar foto
                  </button>
                  <button
                    type="button"
                    onClick={() => cameraInputRef.current?.click()}
                    className="pressable text-[12px] font-medium text-[var(--muted)] underline underline-offset-2 cursor-pointer"
                  >
                    Nueva foto
                  </button>
                </div>
              </div>
            )}

            {/* Auto-cutout & AI toggles */}
            <div className="flex flex-col gap-2">
              <label className="flex items-center gap-2 text-[12px] text-[var(--muted)] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={autoCutout}
                  onChange={(e) => setAutoCutout(e.target.checked)}
                  className="w-4 h-4 accent-[var(--accent)]"
                />
                <span>Recortar fondo automáticamente al subir</span>
              </label>

              <label className="flex items-center gap-2 text-[12px] text-[var(--muted)] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={autoAnalyze && geminiConfigured}
                  disabled={!geminiConfigured}
                  onChange={(e) => setAutoAnalyze(e.target.checked)}
                  className="w-4 h-4 accent-[var(--accent)] disabled:opacity-50"
                />
                <span>
                  Auto-etiquetar con Gemini IA
                  {!geminiConfigured ? " (sin clave)" : ""}
                </span>
              </label>
            </div>

            {cutoutError && (
              <p className="text-[12px] leading-[1.4] text-[var(--negative)] bg-[var(--negative-soft)] border border-[#e7c5c2] rounded-[6px] px-3 py-2">
                {cutoutError}
              </p>
            )}
          </div>

          {/* Right: Metadata Form */}
          <div className="p-5 flex flex-col gap-4 bg-[var(--surface)]">
            {/* AI Analyze Bar */}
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
                          ? "Falta GEMINI_API_KEY en .env.local"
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
                    disabled={isAnalyzing}
                    onClick={() =>
                      void runGeminiAnalysis(previewUrl ?? originalUrl, runIdRef.current)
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
                disabled={!originalUrl || isProcessing || isSaving}
                className="pressable hover-primary h-10 px-4 rounded-[6px] bg-[var(--primary)] text-[var(--primary-ink)] text-[13px] font-medium flex items-center gap-1.5 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed shrink-0"
              >
                <Check className="w-4 h-4" strokeWidth={1.8} />
                <span>
                  {isSaving
                    ? "Guardando..."
                    : isProcessing
                      ? "Recortando..."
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

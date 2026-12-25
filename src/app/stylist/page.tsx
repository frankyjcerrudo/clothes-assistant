"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Check,
  CloudSun,
  ExternalLink,
  Image as ImageIcon,
  Sparkles,
  User,
} from "lucide-react";
import {
  CATEGORY_LABELS,
  MEMBER_TONE_STYLES,
  OCCASION_OPTIONS,
  WEATHER_OPTIONS,
  type OutfitRecommendation,
  type TrendSource,
} from "@/types/wardrobe";
import { rasterizeToPngDataUrl } from "@/lib/image/process";
import {
  generateOutfitVisualWithAi,
  recommendOutfitsWithAi,
} from "@/lib/ai/client";
import { useWardrobe } from "@/components/WardrobeProvider";
import { OutfitCollage } from "@/components/OutfitCollage";

export default function StylistPage() {
  const {
    members,
    garments,
    activeScope,
    currentMemberId,
    geminiConfigured,
    authUser,
    healthChecked,
    addOutfit,
    notify,
  } = useWardrobe();

  const defaultMemberId =
    activeScope !== "all" && members.some((m) => m.id === activeScope)
      ? activeScope
      : currentMemberId || members[0]?.id || "";

  const [targetMemberId, setTargetMemberId] = useState(defaultMemberId);
  const [anchorGarmentId, setAnchorGarmentId] = useState<string | null>(null);
  const anchorParamAppliedRef = React.useRef(false);
  const userOrAnchorLockedMemberRef = React.useRef(false);

  useEffect(() => {
    if (anchorParamAppliedRef.current || garments.length === 0) return;
    if (typeof window === "undefined") return;
    const param = new URLSearchParams(window.location.search).get("anchor");
    if (!param) {
      anchorParamAppliedRef.current = true;
      return;
    }
    const found = garments.find(
      (g) => g.id === param && g.status !== "archived"
    );
    if (found) {
      userOrAnchorLockedMemberRef.current = true;
      setAnchorGarmentId(found.id);
      setTargetMemberId(found.ownerId);
      anchorParamAppliedRef.current = true;
    }
  }, [garments]);

  useEffect(() => {
    if (userOrAnchorLockedMemberRef.current) return;
    if (activeScope !== "all" && members.some((m) => m.id === activeScope)) {
      setTargetMemberId(activeScope);
    }
  }, [activeScope, members]);
  const [occasion, setOccasion] = useState<string>(OCCASION_OPTIONS[0]);
  const [weatherId, setWeatherId] = useState<string>("mild");
  const [temperatureC, setTemperatureC] = useState<number | undefined>(undefined);
  const [weatherNote, setWeatherNote] = useState<string | null>(null);
  const [customPrompt, setCustomPrompt] = useState("");
  const [includeTrends, setIncludeTrends] = useState(true);

  const [isDetectingWeather, setIsDetectingWeather] = useState(false);
  const [isLoadingRecs, setIsLoadingRecs] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [recommendations, setRecommendations] = useState<
    OutfitRecommendation[]
  >([]);
  const [trendSources, setTrendSources] = useState<TrendSource[]>([]);
  const [generatedImages, setGeneratedImages] = useState<Record<number, string>>(
    {}
  );
  const [generatingIndex, setGeneratingIndex] = useState<string | null>(null);
  const [savedIndices, setSavedIndices] = useState<Set<number>>(new Set());

  const targetMember = useMemo(
    () => members.find((m) => m.id === targetMemberId) ?? members[0],
    [members, targetMemberId]
  );

  const availableGarments = useMemo(
    () =>
      garments.filter(
        (g) =>
          g.ownerId === targetMember?.id && g.status === "active"
      ),
    [garments, targetMember]
  );

  const wishlistGarments = useMemo(
    () =>
      garments.filter(
        (g) =>
          g.ownerId === targetMember?.id && g.status === "wishlist"
      ),
    [garments, targetMember]
  );

  const anchorGarment = useMemo(
    () =>
      anchorGarmentId
        ? garments.find(
            (g) =>
              g.id === anchorGarmentId &&
              g.ownerId === targetMember?.id &&
              g.status !== "archived"
          ) ?? null
        : null,
    [anchorGarmentId, garments, targetMember]
  );

  const handleDetectWeather = async () => {
    if (!navigator.geolocation) {
      notify("Tu navegador no permite geolocalización.");
      return;
    }
    setIsDetectingWeather(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const { latitude, longitude } = pos.coords;
          const url = `https://api.open-meteo.com/v1/forecast?latitude=${latitude.toFixed(3)}&longitude=${longitude.toFixed(3)}&current=temperature_2m,precipitation`;
          const res = await fetch(url);
          const data = (await res.json()) as {
            current?: { temperature_2m?: number; precipitation?: number };
          };
          const temp = data.current?.temperature_2m;
          const rain = (data.current?.precipitation ?? 0) > 0.2;
          if (typeof temp === "number") {
            setTemperatureC(temp);
            if (rain) {
              setWeatherId("rain");
            } else if (temp < 12) {
              setWeatherId("cold");
            } else if (temp > 22) {
              setWeatherId("warm");
            } else {
              setWeatherId("mild");
            }
            setWeatherNote(
              `${Math.round(temp)} °C${rain ? " · lluvia detectada" : ""}`
            );
          }
        } catch {
          notify("No se pudo consultar el clima actual.");
        } finally {
          setIsDetectingWeather(false);
        }
      },
      () => {
        setIsDetectingWeather(false);
        notify("Permiso de ubicación denegado; elige el clima manualmente.");
      },
      { timeout: 8000 }
    );
  };

  const handleRecommend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetMember) return;
    const catalogGarments =
      anchorGarment &&
      !availableGarments.some((g) => g.id === anchorGarment.id)
        ? [anchorGarment, ...availableGarments]
        : availableGarments;

    if (catalogGarments.length < 2) {
      setError(
        `El armario de ${targetMember.name} necesita al menos 2 prendas disponibles para crear combinaciones.`
      );
      return;
    }

    setIsLoadingRecs(true);
    setError(null);
    setRecommendations([]);
    setTrendSources([]);
    setGeneratedImages({});
    setSavedIndices(new Set());

    const weatherLabel =
      WEATHER_OPTIONS.find((w) => w.id === weatherId)?.label ?? weatherId;

    try {
      const res = await recommendOutfitsWithAi({
        memberName: targetMember.name,
        memberStyleNotes: targetMember.styleNotes,
        occasion,
        weather: weatherLabel,
        temperatureC,
        customPrompt,
        includeTrends,
        anchorGarmentId: anchorGarment?.id,
        garments: catalogGarments.map((g) => ({
          id: g.id,
          name: g.name,
          category: CATEGORY_LABELS[g.category],
          subcategory: g.subcategory,
          primaryColor: g.primaryColor,
          seasons: g.seasons,
          material: g.material,
          styles: g.styles,
          notes: g.notes,
        })),
      });

      if (!res.data?.recommendations) {
        setError(res.error || "No se pudieron generar propuestas.");
        return;
      }

      setRecommendations(res.data.recommendations);
      setTrendSources(res.data.trendSources ?? []);
    } catch {
      setError("Error de conexión con el servicio de IA.");
    } finally {
      setIsLoadingRecs(false);
    }
  };

  const handleGenerateVisual = async (
    idx: number,
    rec: OutfitRecommendation,
    mode: "flatlay" | "tryon"
  ) => {
    if (!targetMember) return;
    if (mode === "tryon" && !targetMember.tryOnPhotoUrl) {
      notify(
        `Sube primero una foto de cuerpo entero de ${targetMember.name} en Ajustes.`
      );
      return;
    }

    const recGarments = rec.garmentIds
      .map((id) => garments.find((g) => g.id === id))
      .filter((g): g is NonNullable<typeof g> => Boolean(g));
    if (recGarments.length === 0) return;

    const key = `${idx}-${mode}`;
    setGeneratingIndex(key);
    try {
      const prepared = await Promise.all(
        recGarments.slice(0, 6).map(async (g) => ({
          name: g.name,
          category: CATEGORY_LABELS[g.category],
          imageDataUrl: await rasterizeToPngDataUrl(g.imageUrl, 1024),
        }))
      );
      const personPhotoDataUrl =
        mode === "tryon" && targetMember.tryOnPhotoUrl
          ? await rasterizeToPngDataUrl(targetMember.tryOnPhotoUrl, 1024)
          : undefined;

      const res = await generateOutfitVisualWithAi({
        mode,
        memberName: targetMember.name,
        occasion,
        garments: prepared,
        personPhotoDataUrl,
      });

      if (!res.data?.imageDataUrl) {
        notify(res.error || "No se pudo generar la imagen con IA.");
        return;
      }

      setGeneratedImages((prev) => ({ ...prev, [idx]: res.data!.imageDataUrl }));
      notify(
        mode === "tryon"
          ? "Probador virtual listo."
          : "Lookbook editorial listo."
      );
    } catch {
      notify("Error al generar la imagen con IA.");
    } finally {
      setGeneratingIndex(null);
    }
  };

  const handleSaveRecommendation = async (
    idx: number,
    rec: OutfitRecommendation
  ) => {
    if (!targetMember) return;
    await addOutfit({
      id: crypto.randomUUID(),
      ownerId: targetMember.id,
      createdByMemberId: targetMember.id,
      name: rec.title,
      occasion,
      garmentIds: rec.garmentIds,
      aiReasoning: rec.whyItWorks,
      trendNote: rec.trendConnection,
      trendSources: trendSources.length > 0 ? trendSources : undefined,
      previewImageUrl: generatedImages[idx],
      isAiGenerated: true,
      isFavorite: false,
      createdAt: new Date().toISOString(),
    });
    setSavedIndices((prev) => {
      const next = new Set(prev);
      next.add(idx);
      return next;
    });
  };

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-[24px] leading-[1.2] font-semibold tracking-[-0.02em] text-[var(--text)]">
          Estilista IA
        </h1>
        <p className="mt-1 text-[14px] text-[var(--muted)]">
          Propuestas de outfits con Gemini usando solo prendas disponibles de
          vuestro armario y tendencias actuales.
        </p>
      </div>

      {healthChecked && (!geminiConfigured || !authUser) && (
        <div className="rounded-[8px] border border-[#e5d9b8] bg-[#fffbeb] px-4 py-3 text-[13px] text-[#73510d] flex flex-wrap items-center justify-between gap-3">
          <p>
            {!geminiConfigured
              ? "Falta desplegar la Edge Function clothes-ai con el secreto GEMINI_API_KEY en Supabase."
              : "Inicia sesión en tu cuenta de Supabase para usar el estilista IA."}
          </p>
          <Link
            href="/settings"
            className="font-medium underline underline-offset-2 shrink-0"
          >
            Ir a Ajustes
          </Link>
        </div>
      )}

      {/* Request Form */}
      <form
        onSubmit={handleRecommend}
        className="rounded-[8px] border border-[var(--border)] bg-[var(--surface)] p-5 flex flex-col gap-4"
      >
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Member selector */}
          <div>
            <p className="text-[12px] font-medium text-[var(--muted)] mb-1.5">
              ¿Para quién es el look?
            </p>
            <div className="flex flex-wrap gap-1.5">
              {members.map((member) => {
                const selected = targetMember?.id === member.id;
                const count = garments.filter(
                  (g) => g.ownerId === member.id && g.status === "active"
                ).length;
                const tone = MEMBER_TONE_STYLES[member.tone];
                return (
                  <button
                    key={member.id}
                    type="button"
                    onClick={() => {
                      userOrAnchorLockedMemberRef.current = true;
                      setTargetMemberId(member.id);
                      setAnchorGarmentId(null);
                    }}
                    className={`pressable h-9 px-3 rounded-[6px] border text-[13px] flex items-center gap-2 cursor-pointer ${
                      selected
                        ? "bg-[var(--primary)] text-[var(--primary-ink)] border-[var(--primary)] font-medium"
                        : "bg-[var(--surface)] text-[var(--text)] border-[var(--control)] hover-surface"
                    }`}
                  >
                    <span
                      className="w-4 h-4 rounded-full text-[10px] font-semibold flex items-center justify-center"
                      style={{ backgroundColor: tone.bg, color: tone.ink }}
                    >
                      {member.name.charAt(0).toUpperCase()}
                    </span>
                    <span>{member.name}</span>
                    <span
                      className={`num text-[11px] ${
                        selected ? "text-[#cfcbc2]" : "text-[var(--faint)]"
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Occasion */}
          <div>
            <label
              htmlFor="sty-occasion"
              className="block text-[12px] font-medium text-[var(--muted)] mb-1.5"
            >
              Ocasión
            </label>
            <select
              id="sty-occasion"
              value={occasion}
              onChange={(e) => setOccasion(e.target.value)}
              className="w-full h-9 px-2.5 rounded-[6px] border border-[var(--control)] bg-[var(--surface)] text-[14px] text-[var(--text)]"
            >
              {OCCASION_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>

          {/* Weather */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="sty-weather"
                className="text-[12px] font-medium text-[var(--muted)]"
              >
                Clima
              </label>
              <button
                type="button"
                disabled={isDetectingWeather}
                onClick={() => void handleDetectWeather()}
                className="pressable text-[12px] font-medium text-[var(--accent)] inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
              >
                <CloudSun className="w-3.5 h-3.5" strokeWidth={1.7} />
                <span>
                  {isDetectingWeather ? "Detectando..." : "Usar clima actual"}
                </span>
              </button>
            </div>
            <select
              id="sty-weather"
              value={weatherId}
              onChange={(e) => {
                setWeatherId(e.target.value);
                setWeatherNote(null);
                setTemperatureC(undefined);
              }}
              className="w-full h-9 px-2.5 rounded-[6px] border border-[var(--control)] bg-[var(--surface)] text-[14px] text-[var(--text)]"
            >
              {WEATHER_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
            {weatherNote && (
              <p className="text-[11px] text-[var(--accent)] mt-1 num">
                Detectado: {weatherNote}
              </p>
            )}
          </div>
        </div>

        <div>
          <label
            htmlFor="sty-anchor"
            className="block text-[12px] font-medium text-[var(--muted)] mb-1.5"
          >
            Prenda protagonista (opcional)
          </label>
          <select
            id="sty-anchor"
            value={anchorGarment?.id ?? ""}
            onChange={(e) =>
              setAnchorGarmentId(e.target.value ? e.target.value : null)
            }
            className="w-full h-9 px-2.5 rounded-[6px] border border-[var(--control)] bg-[var(--surface)] text-[14px] text-[var(--text)]"
          >
            <option value="">Sin prenda fija (libre)</option>
            {availableGarments.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name} ({item.primaryColor})
              </option>
            ))}
            {wishlistGarments.length > 0 && (
              <optgroup label="Lista de deseos">
                {wishlistGarments.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name} ({item.primaryColor}) · Deseo
                  </option>
                ))}
              </optgroup>
            )}
          </select>

          {anchorGarment && (
            <div className="mt-2.5 flex items-center justify-between gap-3 rounded-[6px] border border-[var(--accent)] bg-[var(--accent-soft)] px-3 py-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-10 h-12 rounded-[4px] bg-[var(--surface)] overflow-hidden shrink-0 flex items-center justify-center">
                  <img
                    src={anchorGarment.imageUrl}
                    alt={anchorGarment.name}
                    className={
                      anchorGarment.studioEnhanced
                        ? "w-full h-full object-cover"
                        : "w-full h-full object-contain p-0.5"
                    }
                  />
                </div>
                <div className="min-w-0">
                  <p className="text-[13px] font-medium text-[var(--text)] truncate">
                    {anchorGarment.name}
                  </p>
                  <p className="text-[11px] text-[var(--muted)] truncate">
                    {anchorGarment.primaryColor}
                    {anchorGarment.status === "wishlist"
                      ? " · Lista de deseos"
                      : ""}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setAnchorGarmentId(null)}
                className="pressable h-7 px-2.5 rounded-[5px] border border-[var(--control)] bg-[var(--surface)] text-[12px] font-medium text-[var(--text)] shrink-0 cursor-pointer"
              >
                Quitar
              </button>
            </div>
          )}
        </div>

        <div>
          <label
            htmlFor="sty-notes"
            className="block text-[12px] font-medium text-[var(--muted)] mb-1.5"
          >
            Preferencia para hoy (opcional)
          </label>
          <input
            id="sty-notes"
            type="text"
            value={customPrompt}
            onChange={(e) => setCustomPrompt(e.target.value)}
            placeholder="Ej. Quiero algo cómodo pero arreglado, evitando el negro..."
            className="w-full h-10 px-3 rounded-[6px] border border-[var(--control)] bg-[var(--surface)] text-[14px] text-[var(--text)] placeholder:text-[var(--faint)]"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--rule)]">
          <label className="flex items-center gap-2 text-[13px] text-[var(--muted)] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={includeTrends}
              onChange={(e) => setIncludeTrends(e.target.checked)}
              className="w-4 h-4 accent-[var(--accent)]"
            />
            <span>Incluir tendencias actuales (Google Search)</span>
          </label>

          <button
            type="submit"
            disabled={isLoadingRecs || !geminiConfigured || !authUser}
            className="pressable hover-primary h-10 px-5 rounded-[6px] bg-[var(--primary)] text-[var(--primary-ink)] text-[13px] font-medium flex items-center gap-2 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
          >
            <Sparkles className="w-4 h-4" strokeWidth={1.7} />
            <span>
              {isLoadingRecs
                ? "Pensando outfits..."
                : anchorGarment
                  ? "Proponer 3 looks con esta prenda"
                  : "Proponer 3 outfits"}
            </span>
          </button>
        </div>
      </form>

      {error && (
        <div className="rounded-[8px] border border-[#e7c5c2] bg-[var(--negative-soft)] px-4 py-3 text-[13px] text-[var(--negative)]">
          {error}
        </div>
      )}

      {/* Results */}
      {isLoadingRecs && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {[0, 1, 2].map((idx) => (
            <div
              key={idx}
              className="rounded-[8px] border border-[var(--border)] bg-[var(--surface)] overflow-hidden"
            >
              <div className="aspect-[3/4] bg-[var(--raised)]" />
              <div className="p-4 space-y-2.5">
                <div className="h-5 w-2/3 bg-[var(--raised)] rounded-[4px]" />
                <div className="h-3.5 w-full bg-[var(--raised)] rounded-[4px]" />
                <div className="h-3.5 w-5/6 bg-[var(--raised)] rounded-[4px]" />
              </div>
            </div>
          ))}
        </div>
      )}

      {recommendations.length > 0 && (
        <div className="flex flex-col gap-5">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-stretch">
            {recommendations.map((rec, idx) => {
              const recGarments = rec.garmentIds
                .map((id) => garments.find((g) => g.id === id))
                .filter((g): g is NonNullable<typeof g> => Boolean(g));
              const isSaved = savedIndices.has(idx);
              const isFlatlayLoading = generatingIndex === `${idx}-flatlay`;
              const isTryonLoading = generatingIndex === `${idx}-tryon`;

              return (
                <article
                  key={`${rec.title}-${idx}`}
                  className="rounded-[8px] border border-[var(--border)] bg-[var(--surface)] overflow-hidden flex flex-col"
                >
                  <OutfitCollage
                    garments={recGarments}
                    previewImageUrl={generatedImages[idx]}
                    altTitle={rec.title}
                  />

                  <div className="p-4 flex-1 flex flex-col gap-3">
                    <div>
                      <span className="inline-block text-[11px] font-medium px-2 py-0.5 rounded-[4px] bg-[var(--raised)] text-[var(--muted)] border border-[var(--border)] mb-1.5">
                        {rec.vibe}
                      </span>
                      <h2 className="font-serif text-[23px] leading-[1.15] text-[var(--text)]">
                        {rec.title}
                      </h2>
                    </div>

                    <ul className="space-y-1 text-[12px] text-[var(--text)]">
                      {recGarments.map((item) => (
                        <li
                          key={item.id}
                          className="flex items-center gap-1.5 min-w-0"
                        >
                          <span
                            className="w-2 h-2 rounded-full border border-[var(--control)] shrink-0"
                            style={{ backgroundColor: item.primaryColorHex }}
                          />
                          <span className="truncate">{item.name}</span>
                        </li>
                      ))}
                    </ul>

                    <p className="text-[13px] leading-[1.45] text-[var(--muted)]">
                      {rec.whyItWorks}
                    </p>

                    {rec.trendConnection && (
                      <p className="text-[12px] leading-[1.4] text-[var(--accent)] bg-[var(--accent-soft)] rounded-[6px] px-2.5 py-2">
                        {rec.trendConnection}
                      </p>
                    )}

                    {rec.stylingTips.length > 0 && (
                      <ul className="space-y-1 text-[12px] text-[var(--muted)] list-disc pl-4">
                        {rec.stylingTips.map((tip, tipIdx) => (
                          <li key={tipIdx}>{tip}</li>
                        ))}
                      </ul>
                    )}

                    <div className="mt-auto pt-3 border-t border-[var(--rule)] flex flex-col gap-2">
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          disabled={generatingIndex !== null}
                          onClick={() =>
                            void handleGenerateVisual(idx, rec, "flatlay")
                          }
                          className="pressable hover-surface h-8 px-2 rounded-[6px] border border-[var(--control)] bg-[var(--surface)] text-[12px] font-medium text-[var(--text)] flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
                        >
                          <ImageIcon
                            className="w-3.5 h-3.5 shrink-0"
                            strokeWidth={1.6}
                          />
                          <span className="truncate">
                            {isFlatlayLoading ? "Creando..." : "Lookbook IA"}
                          </span>
                        </button>
                        <button
                          type="button"
                          disabled={generatingIndex !== null}
                          onClick={() =>
                            void handleGenerateVisual(idx, rec, "tryon")
                          }
                          className="pressable hover-surface h-8 px-2 rounded-[6px] border border-[var(--control)] bg-[var(--surface)] text-[12px] font-medium text-[var(--text)] flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
                        >
                          <User
                            className="w-3.5 h-3.5 shrink-0"
                            strokeWidth={1.6}
                          />
                          <span className="truncate">
                            {isTryonLoading ? "Creando..." : "Probador IA"}
                          </span>
                        </button>
                      </div>

                      <button
                        type="button"
                        disabled={isSaved}
                        onClick={() => void handleSaveRecommendation(idx, rec)}
                        className={`pressable h-9 px-3 rounded-[6px] text-[13px] font-medium flex items-center justify-center gap-1.5 cursor-pointer ${
                          isSaved
                            ? "bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent)]"
                            : "bg-[var(--primary)] text-[var(--primary-ink)] hover-primary"
                        }`}
                      >
                        <Check className="w-4 h-4" strokeWidth={1.8} />
                        <span>
                          {isSaved ? "Guardado en Outfits" : "Guardar outfit"}
                        </span>
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          {trendSources.length > 0 && (
            <section className="rounded-[8px] border border-[var(--border)] bg-[var(--surface)] p-4">
              <p className="text-[12px] font-medium text-[var(--muted)] mb-2">
                Fuentes de tendencias consultadas
              </p>
              <div className="flex flex-wrap gap-2">
                {trendSources.map((src) => (
                  <a
                    key={src.url}
                    href={src.url}
                    target="_blank"
                    rel="noreferrer"
                    className="pressable hover-surface inline-flex items-center gap-1.5 h-7 px-2.5 rounded-[5px] border border-[var(--border)] bg-[var(--ground)] text-[12px] text-[var(--text)]"
                  >
                    <span className="max-w-[220px] truncate">{src.title}</span>
                    <ExternalLink
                      className="w-3 h-3 text-[var(--faint)] shrink-0"
                      strokeWidth={1.6}
                    />
                  </a>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}

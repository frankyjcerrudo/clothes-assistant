"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Briefcase,
  Check,
  Plus,
  Sparkles,
  Trash2,
} from "lucide-react";
import {
  CATEGORY_LABELS,
  LUGGAGE_SIZE_LABELS,
  MEMBER_TONE_STYLES,
  WEATHER_OPTIONS,
  type LuggageSize,
  type Suitcase,
  type SuitcasePlanResult,
} from "@/types/wardrobe";
import { packSuitcaseWithAi } from "@/lib/ai/client";
import { useWardrobe } from "@/components/WardrobeProvider";

const LUGGAGE_ORDER: LuggageSize[] = ["backpack", "cabin", "checked"];

export default function SuitcasePage() {
  const {
    members,
    garments,
    suitcases,
    activeScope,
    currentMemberId,
    geminiConfigured,
    authUser,
    healthChecked,
    addSuitcase,
    deleteSuitcase,
    toggleSuitcasePackedItem,
    addOutfit,
    notify,
  } = useWardrobe();

  const defaultMemberId =
    activeScope !== "all" && members.some((m) => m.id === activeScope)
      ? activeScope
      : currentMemberId || members[0]?.id || "";

  const [tab, setTab] = useState<"saved" | "create">("saved");
  const [ownerFilter, setOwnerFilter] = useState<"all" | string>(activeScope);
  const userTouchedFilterRef = useRef(false);
  const [selectedSuitcaseId, setSelectedSuitcaseId] = useState<string | null>(
    null
  );
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [savedDayKeys, setSavedDayKeys] = useState<Set<string>>(new Set());

  // Planner form state
  const [targetMemberId, setTargetMemberId] = useState(defaultMemberId);
  const userTouchedTargetRef = useRef(false);

  useEffect(() => {
    if (!userTouchedFilterRef.current && activeScope !== "all") {
      setOwnerFilter(activeScope);
    }
  }, [activeScope]);

  useEffect(() => {
    if (userTouchedTargetRef.current) return;
    if (activeScope !== "all" && members.some((m) => m.id === activeScope)) {
      setTargetMemberId(activeScope);
    } else if (!targetMemberId && currentMemberId) {
      setTargetMemberId(currentMemberId);
    }
  }, [activeScope, currentMemberId, members, targetMemberId]);
  const [tripName, setTripName] = useState("");
  const [destination, setDestination] = useState("");
  const [days, setDays] = useState(4);
  const [weatherId, setWeatherId] = useState<string>("mild");
  const [weatherDetail, setWeatherDetail] = useState("");
  const [luggageSize, setLuggageSize] = useState<LuggageSize>("cabin");
  const [activities, setActivities] = useState("");
  const [isGenerating, setIsGenerating] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);
  const [draftPlan, setDraftPlan] = useState<SuitcasePlanResult | null>(null);
  const [isSavingDraft, setIsSavingDraft] = useState(false);

  const targetMember = useMemo(
    () => members.find((m) => m.id === targetMemberId) ?? members[0],
    [members, targetMemberId]
  );

  const garmentIdSet = useMemo(
    () => new Set(garments.map((g) => g.id)),
    [garments]
  );

  const activeGarments = useMemo(
    () =>
      garments.filter(
        (g) => g.ownerId === targetMember?.id && g.status === "active"
      ),
    [garments, targetMember]
  );

  const visibleSuitcases = useMemo(
    () =>
      suitcases.filter(
        (s) => ownerFilter === "all" || s.ownerId === ownerFilter
      ),
    [suitcases, ownerFilter]
  );

  const selectedSuitcase = useMemo(() => {
    if (visibleSuitcases.length === 0) return null;
    if (selectedSuitcaseId) {
      const found = visibleSuitcases.find((s) => s.id === selectedSuitcaseId);
      if (found) return found;
    }
    return visibleSuitcases[0];
  }, [selectedSuitcaseId, visibleSuitcases]);

  const weatherLabel = useMemo(() => {
    const base =
      WEATHER_OPTIONS.find((w) => w.id === weatherId)?.label ?? weatherId;
    return weatherDetail.trim() ? `${base} · ${weatherDetail.trim()}` : base;
  }, [weatherId, weatherDetail]);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetMember) return;
    if (activeGarments.length < 2) {
      setGenError(
        `El armario de ${targetMember.name} necesita al menos 2 prendas disponibles para crear una maleta.`
      );
      return;
    }

    setIsGenerating(true);
    setGenError(null);
    setDraftPlan(null);

    try {
      const res = await packSuitcaseWithAi({
        memberName: targetMember.name,
        memberStyleNotes: targetMember.styleNotes,
        destination: destination.trim(),
        days: Math.round(Math.min(30, Math.max(1, days))),
        weather: weatherLabel,
        luggageSize,
        activities: activities.trim(),
        garments: activeGarments.map((g) => ({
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

      if (!res.data?.plan) {
        setGenError(res.error || "No se pudo generar la maleta con IA.");
        return;
      }

      setDraftPlan(res.data.plan);
    } catch {
      setGenError("Error de conexión al generar la maleta con IA.");
    } finally {
      setIsGenerating(false);
    }
  };

  const handleSaveDraft = async () => {
    if (!draftPlan || !targetMember || isSavingDraft) return;
    setIsSavingDraft(true);

    const newSuitcase: Suitcase = {
      id: crypto.randomUUID(),
      ownerId: targetMember.id,
      name: tripName.trim() || draftPlan.title,
      destination: destination.trim(),
      days: Math.round(Math.min(30, Math.max(1, days))),
      weather: weatherLabel,
      luggageSize,
      activities: activities.trim(),
      garmentIds: draftPlan.garmentIds,
      packedGarmentIds: [],
      dayPlans: draftPlan.dayPlans,
      missingItems: draftPlan.missingItems,
      packingTips: draftPlan.packingTips,
      summary: draftPlan.summary,
      createdAt: new Date().toISOString(),
    };

    await addSuitcase(newSuitcase);
    setIsSavingDraft(false);
    setSelectedSuitcaseId(newSuitcase.id);
    setDraftPlan(null);
    setTripName("");
    setTab("saved");
  };

  const handleSaveDayOutfit = async (
    suitcase: Suitcase,
    dayIndex: number,
    dayLabel: string,
    occasion: string,
    garmentIds: string[],
    note: string
  ) => {
    const key = `${suitcase.id}-${dayIndex}`;
    await addOutfit({
      id: crypto.randomUUID(),
      ownerId: suitcase.ownerId,
      createdByMemberId: suitcase.ownerId,
      name: `${suitcase.name} · ${dayLabel}`,
      occasion: occasion || "Viaje",
      garmentIds,
      aiReasoning: note || undefined,
      isAiGenerated: true,
      isFavorite: false,
      createdAt: new Date().toISOString(),
    });
    setSavedDayKeys((prev) => {
      const next = new Set(prev);
      next.add(key);
      return next;
    });
    notify(`Outfit "${dayLabel}" guardado en Outfits.`);
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[24px] leading-[1.2] font-semibold tracking-[-0.02em] text-[var(--text)]">
            Maleta IA
          </h1>
          <p className="mt-1 text-[14px] text-[var(--muted)]">
            Organiza un armario cápsula combinable para tus viajes y guarda el
            checklist en la nube.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setTab(tab === "create" ? "saved" : "create")}
          className="pressable hover-primary h-9 px-3.5 rounded-[6px] bg-[var(--primary)] text-[var(--primary-ink)] text-[13px] font-medium flex items-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-4 h-4" strokeWidth={1.75} />
          <span>{tab === "create" ? "Ver maletas" : "Nueva maleta IA"}</span>
        </button>
      </div>

      {/* Tabs & Owner filter */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)]">
        <div className="flex items-center gap-5">
          <button
            type="button"
            onClick={() => setTab("saved")}
            className={`pb-2.5 text-[14px] border-b-2 -mb-px cursor-pointer transition-colors num ${
              tab === "saved"
                ? "border-[var(--primary)] text-[var(--text)] font-medium"
                : "border-transparent text-[var(--muted)]"
            }`}
          >
            Mis maletas ({visibleSuitcases.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("create")}
            className={`pb-2.5 text-[14px] border-b-2 -mb-px cursor-pointer transition-colors ${
              tab === "create"
                ? "border-[var(--primary)] text-[var(--text)] font-medium"
                : "border-transparent text-[var(--muted)]"
            }`}
          >
            Crear maleta IA
          </button>
        </div>

        {tab === "saved" && (
          <div
            role="group"
            aria-label="Filtrar maletas por persona"
            className="flex items-center gap-1 pb-2"
          >
            <button
              type="button"
              onClick={() => {
                userTouchedFilterRef.current = true;
                setOwnerFilter("all");
              }}
              className={`pressable h-7 px-2.5 rounded-[5px] text-[12px] cursor-pointer border ${
                ownerFilter === "all"
                  ? "bg-[var(--primary)] text-[var(--primary-ink)] border-[var(--primary)] font-medium"
                  : "bg-[var(--surface)] text-[var(--muted)] border-[var(--border)] hover-surface"
              }`}
            >
              Todos
            </button>
            {members.map((member) => (
              <button
                key={member.id}
                type="button"
                onClick={() => {
                  userTouchedFilterRef.current = true;
                  setOwnerFilter(member.id);
                }}
                className={`pressable h-7 px-2.5 rounded-[5px] text-[12px] cursor-pointer border ${
                  ownerFilter === member.id
                    ? "bg-[var(--primary)] text-[var(--primary-ink)] border-[var(--primary)] font-medium"
                    : "bg-[var(--surface)] text-[var(--muted)] border-[var(--border)] hover-surface"
                }`}
              >
                {member.name}
              </button>
            ))}
          </div>
        )}
      </div>

      {tab === "create" ? (
        <div className="flex flex-col gap-6">
          {healthChecked && (!geminiConfigured || !authUser) && (
            <div className="rounded-[8px] border border-[#e5d9b8] bg-[#fffbeb] px-4 py-3 text-[13px] text-[#73510d] flex flex-wrap items-center justify-between gap-3">
              <p>
                {!geminiConfigured
                  ? "Falta desplegar la Edge Function clothes-ai con el secreto GEMINI_API_KEY en Supabase."
                  : "Inicia sesión en tu cuenta de Supabase para generar maletas con IA."}
              </p>
              <Link
                href="/settings"
                className="font-medium underline underline-offset-2 shrink-0"
              >
                Ir a Ajustes
              </Link>
            </div>
          )}

          <form
            onSubmit={handleGenerate}
            className="rounded-[8px] border border-[var(--border)] bg-[var(--surface)] p-5 flex flex-col gap-4"
          >
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <p className="text-[12px] font-medium text-[var(--muted)] mb-1.5">
                  ¿Para quién es la maleta?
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
                          userTouchedTargetRef.current = true;
                          setTargetMemberId(member.id);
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

              <div>
                <label
                  htmlFor="sc-name"
                  className="block text-[12px] font-medium text-[var(--muted)] mb-1.5"
                >
                  Nombre del viaje (opcional)
                </label>
                <input
                  id="sc-name"
                  type="text"
                  value={tripName}
                  onChange={(e) => setTripName(e.target.value)}
                  placeholder="Ej. Escapada a Lisboa"
                  className="w-full h-9 px-3 rounded-[6px] border border-[var(--control)] bg-[var(--surface)] text-[14px] text-[var(--text)] placeholder:text-[var(--faint)]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label
                  htmlFor="sc-destination"
                  className="block text-[12px] font-medium text-[var(--muted)] mb-1.5"
                >
                  Destino
                </label>
                <input
                  id="sc-destination"
                  type="text"
                  value={destination}
                  onChange={(e) => setDestination(e.target.value)}
                  placeholder="Ej. Lisboa, París..."
                  className="w-full h-9 px-3 rounded-[6px] border border-[var(--control)] bg-[var(--surface)] text-[14px] text-[var(--text)] placeholder:text-[var(--faint)]"
                />
              </div>

              <div>
                <label
                  htmlFor="sc-days"
                  className="block text-[12px] font-medium text-[var(--muted)] mb-1.5"
                >
                  Días
                </label>
                <input
                  id="sc-days"
                  type="number"
                  min={1}
                  max={21}
                  value={days}
                  onChange={(e) => setDays(Number(e.target.value) || 1)}
                  className="w-full h-9 px-3 rounded-[6px] border border-[var(--control)] bg-[var(--surface)] text-[14px] text-[var(--text)] num"
                />
              </div>

              <div>
                <label
                  htmlFor="sc-weather"
                  className="block text-[12px] font-medium text-[var(--muted)] mb-1.5"
                >
                  Clima
                </label>
                <select
                  id="sc-weather"
                  value={weatherId}
                  onChange={(e) => setWeatherId(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-[6px] border border-[var(--control)] bg-[var(--surface)] text-[14px] text-[var(--text)]"
                >
                  {WEATHER_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="sc-luggage"
                  className="block text-[12px] font-medium text-[var(--muted)] mb-1.5"
                >
                  Equipaje
                </label>
                <select
                  id="sc-luggage"
                  value={luggageSize}
                  onChange={(e) =>
                    setLuggageSize(e.target.value as LuggageSize)
                  }
                  className="w-full h-9 px-2.5 rounded-[6px] border border-[var(--control)] bg-[var(--surface)] text-[14px] text-[var(--text)]"
                >
                  {LUGGAGE_ORDER.map((size) => (
                    <option key={size} value={size}>
                      {LUGGAGE_SIZE_LABELS[size]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label
                htmlFor="sc-weather-note"
                className="block text-[12px] font-medium text-[var(--muted)] mb-1.5"
              >
                Detalle del clima (opcional)
              </label>
              <input
                id="sc-weather-note"
                type="text"
                value={weatherDetail}
                onChange={(e) => setWeatherDetail(e.target.value)}
                placeholder="Ej. Noches frescas, posible chubasco..."
                className="w-full h-9 px-3 rounded-[6px] border border-[var(--control)] bg-[var(--surface)] text-[14px] text-[var(--text)] placeholder:text-[var(--faint)]"
              />
            </div>

            <div>
              <label
                htmlFor="sc-activities"
                className="block text-[12px] font-medium text-[var(--muted)] mb-1.5"
              >
                Tipo de viaje y eventos (opcional)
              </label>
              <textarea
                id="sc-activities"
                rows={2}
                value={activities}
                onChange={(e) => setActivities(e.target.value)}
                placeholder="Ej. Escapada urbana cómoda, 1 cena arreglada, reunión de trabajo..."
                className="w-full px-3 py-2 rounded-[6px] border border-[var(--control)] bg-[var(--surface)] text-[14px] text-[var(--text)] resize-none placeholder:text-[var(--faint)]"
              />
            </div>

            <div className="pt-2 border-t border-[var(--rule)] flex items-center justify-end">
              <button
                type="submit"
                disabled={isGenerating || !geminiConfigured || !authUser}
                className="pressable hover-primary h-10 px-5 rounded-[6px] bg-[var(--primary)] text-[var(--primary-ink)] text-[13px] font-medium flex items-center gap-2 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
              >
                <Sparkles className="w-4 h-4" strokeWidth={1.7} />
                <span>
                  {isGenerating ? "Preparando maleta..." : "Generar maleta IA"}
                </span>
              </button>
            </div>
          </form>

          {genError && (
            <div className="rounded-[8px] border border-[#e7c5c2] bg-[var(--negative-soft)] px-4 py-3 text-[13px] text-[var(--negative)]">
              {genError}
            </div>
          )}

          {draftPlan && (
            <section className="rounded-[8px] border border-[var(--border)] bg-[var(--surface)] p-5 flex flex-col gap-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <h2 className="font-serif text-[26px] leading-[1.15] text-[var(--text)]">
                    {tripName.trim() || draftPlan.title}
                  </h2>
                  <p className="text-[13px] text-[var(--muted)] mt-1">
                    {draftPlan.garmentIds.length} prendas · {days}{" "}
                    {days === 1 ? "día" : "días"} ·{" "}
                    {LUGGAGE_SIZE_LABELS[luggageSize]}
                  </p>
                  {draftPlan.summary && (
                    <p className="text-[13px] leading-[1.5] text-[var(--text)] mt-2 max-w-[68ch]">
                      {draftPlan.summary}
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  disabled={isSavingDraft}
                  onClick={() => void handleSaveDraft()}
                  className="pressable hover-primary h-10 px-4 rounded-[6px] bg-[var(--primary)] text-[var(--primary-ink)] text-[13px] font-medium flex items-center gap-1.5 cursor-pointer shrink-0 disabled:opacity-50"
                >
                  <Check className="w-4 h-4" strokeWidth={1.8} />
                  <span>{isSavingDraft ? "Guardando..." : "Guardar maleta"}</span>
                </button>
              </div>

              {/* Capsule garments preview */}
              <div>
                <h3 className="text-[13px] font-semibold text-[var(--text)] mb-2.5">
                  Prendas seleccionadas ({draftPlan.garmentIds.length})
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
                  {draftPlan.garmentIds.map((id) => {
                    const g = garments.find((item) => item.id === id);
                    if (!g) return null;
                    return (
                      <div
                        key={id}
                        className="rounded-[6px] border border-[var(--border)] bg-[var(--ground)] p-2 flex items-center gap-2 min-w-0"
                      >
                        <div className="w-10 h-12 rounded-[4px] bg-[var(--surface)] overflow-hidden shrink-0 flex items-center justify-center">
                          <img
                            src={g.imageUrl}
                            alt={g.name}
                            className={
                              g.studioEnhanced
                                ? "w-full h-full object-cover"
                                : "w-full h-full object-contain p-0.5"
                            }
                          />
                        </div>
                        <div className="min-w-0">
                          <p className="text-[12px] font-medium text-[var(--text)] truncate">
                            {g.name}
                          </p>
                          <p className="text-[11px] text-[var(--muted)] truncate">
                            {g.primaryColor}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Versatile outfits & event suggestions */}
              {draftPlan.dayPlans.length > 0 && (
                <div>
                  <h3 className="text-[13px] font-semibold text-[var(--text)]">
                    Ideas de outfits y eventos
                  </h3>
                  <p className="text-[12px] text-[var(--muted)] mt-0.5 mb-2.5">
                    Combinaciones versátiles para varios días y looks sugeridos
                    para tus eventos.
                  </p>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {draftPlan.dayPlans.map((day, idx) => (
                      <div
                        key={`${day.dayLabel}-${idx}`}
                        className="rounded-[6px] border border-[var(--border)] bg-[var(--ground)] p-3.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-[13px] font-semibold text-[var(--text)]">
                            {day.dayLabel}
                          </p>
                          <span className="text-[11px] font-medium px-2 py-0.5 rounded-[4px] bg-[var(--surface)] border border-[var(--border)] text-[var(--muted)]">
                            {day.occasion}
                          </span>
                        </div>
                        <p className="text-[12px] text-[var(--text)] mt-2">
                          {day.garmentIds
                            .map(
                              (id) =>
                                garments.find((g) => g.id === id)?.name ?? ""
                            )
                            .filter(Boolean)
                            .join(" · ")}
                        </p>
                        {day.note && (
                          <p className="text-[12px] text-[var(--muted)] mt-1.5">
                            {day.note}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {(draftPlan.missingItems.length > 0 ||
                draftPlan.packingTips.length > 0) && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-[var(--rule)]">
                  {draftPlan.missingItems.length > 0 && (
                    <div>
                      <h3 className="text-[12px] font-semibold text-[var(--muted)] mb-1.5">
                        No olvides / básicos
                      </h3>
                      <ul className="list-disc pl-4 space-y-1 text-[13px] text-[var(--text)]">
                        {draftPlan.missingItems.map((item, idx) => (
                          <li key={idx}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {draftPlan.packingTips.length > 0 && (
                    <div>
                      <h3 className="text-[12px] font-semibold text-[var(--muted)] mb-1.5">
                        Consejos para hacer la maleta
                      </h3>
                      <ul className="list-disc pl-4 space-y-1 text-[13px] text-[var(--text)]">
                        {draftPlan.packingTips.map((tip, idx) => (
                          <li key={idx}>{tip}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </section>
          )}
        </div>
      ) : visibleSuitcases.length === 0 ? (
        <div className="rounded-[8px] border border-dashed border-[var(--control)] bg-[var(--surface)] px-6 py-12 text-center">
          <Briefcase
            className="w-6 h-6 text-[var(--muted)] mx-auto mb-2"
            strokeWidth={1.5}
          />
          <p className="text-[15px] font-medium text-[var(--text)]">
            Aún no tienes maletas guardadas
          </p>
          <p className="text-[13px] text-[var(--muted)] mt-1">
            Dile a la IA cuántos días viajas y qué planes tienes para crear un
            armario cápsula con tu ropa.
          </p>
          <button
            type="button"
            onClick={() => setTab("create")}
            className="pressable hover-primary mt-4 h-9 px-4 rounded-[6px] bg-[var(--primary)] text-[var(--primary-ink)] text-[13px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Sparkles className="w-4 h-4" strokeWidth={1.6} />
            <span>Crear primera maleta IA</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-[280px_1fr] gap-5 items-start">
          {/* Saved Suitcases List */}
          <div className="flex flex-col gap-2.5">
            {visibleSuitcases.map((s) => {
              const isSelected = selectedSuitcase?.id === s.id;
              const owner = members.find((m) => m.id === s.ownerId);
              const existingIds = s.garmentIds.filter((id) =>
                garmentIdSet.has(id)
              );
              const packedCount = existingIds.filter((id) =>
                s.packedGarmentIds.includes(id)
              ).length;
              const totalCount = existingIds.length;
              const pct =
                totalCount > 0
                  ? Math.round((packedCount / totalCount) * 100)
                  : 0;

              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    setSelectedSuitcaseId(s.id);
                    setConfirmDeleteId(null);
                  }}
                  className={`pressable text-left rounded-[8px] border p-3.5 flex flex-col gap-2 cursor-pointer ${
                    isSelected
                      ? "border-[var(--primary)] bg-[var(--surface)]"
                      : "border-[var(--border)] bg-[var(--surface)] hover-border"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[14px] font-semibold text-[var(--text)] truncate">
                        {s.name}
                      </p>
                      <p className="text-[12px] text-[var(--muted)] mt-0.5 truncate">
                        {s.destination ? `${s.destination} · ` : ""}
                        {s.days} {s.days === 1 ? "día" : "días"}
                      </p>
                    </div>
                    {owner && (
                      <span className="text-[11px] font-medium px-1.5 py-0.5 rounded-[4px] bg-[var(--raised)] text-[var(--muted)] shrink-0">
                        {owner.name}
                      </span>
                    )}
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px] text-[var(--muted)] num">
                      <span>
                        {packedCount}/{totalCount} preparadas
                      </span>
                      <span>{pct}%</span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-[var(--active)] overflow-hidden">
                      <div
                        className="h-full bg-[var(--accent)] transition-all duration-200"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Active Suitcase Detail */}
          {selectedSuitcase && (
            <section className="rounded-[8px] border border-[var(--border)] bg-[var(--surface)] p-5 flex flex-col gap-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="font-serif text-[28px] leading-[1.12] text-[var(--text)]">
                    {selectedSuitcase.name}
                  </h2>
                  <p className="text-[13px] text-[var(--muted)] mt-1">
                    {selectedSuitcase.destination
                      ? `${selectedSuitcase.destination} · `
                      : ""}
                    {selectedSuitcase.days}{" "}
                    {selectedSuitcase.days === 1 ? "día" : "días"} ·{" "}
                    {selectedSuitcase.weather} ·{" "}
                    {LUGGAGE_SIZE_LABELS[selectedSuitcase.luggageSize]}
                  </p>
                  {selectedSuitcase.activities && (
                    <p className="text-[12px] text-[var(--muted)] mt-1">
                      Eventos / contexto: {selectedSuitcase.activities}
                    </p>
                  )}
                  {selectedSuitcase.summary && (
                    <p className="text-[13px] leading-[1.5] text-[var(--text)] mt-2.5 max-w-[68ch]">
                      {selectedSuitcase.summary}
                    </p>
                  )}
                </div>

                {confirmDeleteId === selectedSuitcase.id ? (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={async () => {
                        await deleteSuitcase(selectedSuitcase.id);
                        setConfirmDeleteId(null);
                      }}
                      className="pressable h-8 px-3 rounded-[6px] bg-[var(--negative)] text-white text-[12px] font-medium cursor-pointer"
                    >
                      Borrar
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="pressable h-8 px-2.5 text-[12px] text-[var(--muted)] cursor-pointer"
                    >
                      No
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(selectedSuitcase.id)}
                    className="pressable hover-danger h-8 px-2.5 rounded-[6px] text-[var(--muted)] hover:text-[var(--negative)] inline-flex items-center gap-1 text-[12px] cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" strokeWidth={1.6} />
                    <span>Eliminar</span>
                  </button>
                )}
              </div>

              {/* Interactive Checklist */}
              <div>
                <h3 className="text-[13px] font-semibold text-[var(--text)] mb-2.5 num">
                  {(() => {
                    const existingIds = selectedSuitcase.garmentIds.filter(
                      (id) => garmentIdSet.has(id)
                    );
                    const packed = existingIds.filter((id) =>
                      selectedSuitcase.packedGarmentIds.includes(id)
                    ).length;
                    return `Checklist de prendas (${packed}/${existingIds.length})`;
                  })()}
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {selectedSuitcase.garmentIds.map((garmentId) => {
                    const g = garments.find((item) => item.id === garmentId);
                    if (!g) return null;
                    const packed =
                      selectedSuitcase.packedGarmentIds.includes(garmentId);
                    return (
                      <button
                        key={garmentId}
                        type="button"
                        onClick={() =>
                          void toggleSuitcasePackedItem(
                            selectedSuitcase.id,
                            garmentId
                          )
                        }
                        aria-pressed={packed}
                        className={`pressable rounded-[6px] border p-2 flex items-center gap-2.5 text-left cursor-pointer ${
                          packed
                            ? "border-[var(--accent)] bg-[var(--accent-soft)]"
                            : "border-[var(--border)] bg-[var(--ground)] hover-border"
                        }`}
                      >
                        <span
                          className={`w-5 h-5 rounded-[4px] border flex items-center justify-center shrink-0 ${
                            packed
                              ? "bg-[var(--accent)] border-[var(--accent)] text-white"
                              : "bg-[var(--surface)] border-[var(--control)]"
                          }`}
                        >
                          {packed && (
                            <Check className="w-3.5 h-3.5" strokeWidth={2.4} />
                          )}
                        </span>
                        <div className="w-9 h-11 rounded-[4px] bg-[var(--surface)] overflow-hidden shrink-0 flex items-center justify-center">
                          <img
                            src={g.imageUrl}
                            alt={g.name}
                            className={
                              g.studioEnhanced
                                ? "w-full h-full object-cover"
                                : "w-full h-full object-contain p-0.5"
                            }
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p
                            className={`text-[13px] font-medium truncate ${
                              packed
                                ? "text-[var(--muted)] line-through"
                                : "text-[var(--text)]"
                            }`}
                          >
                            {g.name}
                          </p>
                          <p className="text-[11px] text-[var(--muted)] truncate">
                            {CATEGORY_LABELS[g.category]} · {g.primaryColor}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Versatile outfits & event suggestions */}
              {selectedSuitcase.dayPlans.length > 0 && (
                <div>
                  <h3 className="text-[13px] font-semibold text-[var(--text)]">
                    Ideas de outfits y eventos
                  </h3>
                  <p className="text-[12px] text-[var(--muted)] mt-0.5 mb-2.5">
                    Combinaciones versátiles para varios días y looks sugeridos
                    para tus eventos.
                  </p>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {selectedSuitcase.dayPlans.map((day, idx) => {
                      const dayKey = `${selectedSuitcase.id}-${idx}`;
                      const isDaySaved = savedDayKeys.has(dayKey);
                      const dayGarments = day.garmentIds
                        .map((id) => garments.find((g) => g.id === id))
                        .filter((g): g is NonNullable<typeof g> => Boolean(g));
                      return (
                        <div
                          key={dayKey}
                          className="rounded-[6px] border border-[var(--border)] bg-[var(--ground)] p-3.5 flex flex-col gap-2.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-[13px] font-semibold text-[var(--text)]">
                              {day.dayLabel}
                            </p>
                            <span className="text-[11px] font-medium px-2 py-0.5 rounded-[4px] bg-[var(--surface)] border border-[var(--border)] text-[var(--muted)]">
                              {day.occasion}
                            </span>
                          </div>

                          <div className="flex flex-wrap gap-1.5">
                            {dayGarments.map((g) => (
                              <span
                                key={g.id}
                                className="inline-flex items-center gap-1.5 text-[11px] text-[var(--text)] bg-[var(--surface)] border border-[var(--border)] rounded-[4px] px-2 py-1"
                              >
                                <span
                                  className="w-2 h-2 rounded-full border border-[var(--control)] shrink-0"
                                  style={{ backgroundColor: g.primaryColorHex }}
                                />
                                <span>{g.name}</span>
                              </span>
                            ))}
                          </div>

                          {day.note && (
                            <p className="text-[12px] text-[var(--muted)]">
                              {day.note}
                            </p>
                          )}

                          <button
                            type="button"
                            disabled={isDaySaved || dayGarments.length === 0}
                            onClick={() =>
                              void handleSaveDayOutfit(
                                selectedSuitcase,
                                idx,
                                day.dayLabel,
                                day.occasion,
                                dayGarments.map((g) => g.id),
                                day.note
                              )
                            }
                            className={`pressable mt-auto h-8 px-3 rounded-[6px] text-[12px] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60 ${
                              isDaySaved
                                ? "bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent)]"
                                : "border border-[var(--control)] bg-[var(--surface)] text-[var(--text)] hover-surface"
                            }`}
                          >
                            <Check className="w-3.5 h-3.5" strokeWidth={1.8} />
                            <span>
                              {isDaySaved ? "Guardado en Outfits" : "Guardar outfit"}
                            </span>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {(selectedSuitcase.missingItems.length > 0 ||
                selectedSuitcase.packingTips.length > 0) && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 border-t border-[var(--rule)]">
                  {selectedSuitcase.missingItems.length > 0 && (
                    <div>
                      <h3 className="text-[12px] font-semibold text-[var(--muted)] mb-1.5">
                        No olvides / básicos
                      </h3>
                      <ul className="list-disc pl-4 space-y-1 text-[13px] text-[var(--text)]">
                        {selectedSuitcase.missingItems.map((item, idx) => (
                          <li key={idx}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {selectedSuitcase.packingTips.length > 0 && (
                    <div>
                      <h3 className="text-[12px] font-semibold text-[var(--muted)] mb-1.5">
                        Consejos
                      </h3>
                      <ul className="list-disc pl-4 space-y-1 text-[13px] text-[var(--text)]">
                        {selectedSuitcase.packingTips.map((tip, idx) => (
                          <li key={idx}>{tip}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </section>
          )}
        </div>
      )}
    </div>
  );
}

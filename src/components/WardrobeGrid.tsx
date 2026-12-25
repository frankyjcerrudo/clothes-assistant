"use client";

import React, { useMemo, useState } from "react";
import { ExternalLink, Heart, Plus, RotateCcw, Search } from "lucide-react";
import {
  CATEGORY_LABELS,
  CATEGORY_ORDER,
  MEMBER_TONE_STYLES,
  SEASON_LABELS,
  SEASON_ORDER,
  formatPriceEur,
  sanitizeHttpUrl,
  type GarmentCategory,
  type Season,
} from "@/types/wardrobe";
import { useWardrobe } from "./WardrobeProvider";
import { GarmentDetailDialog } from "./GarmentDetailDialog";

export function WardrobeGrid() {
  const {
    members,
    garments,
    activeScope,
    isLoading,
    toggleFavorite,
    updateGarment,
    deleteGarment,
    openAddModal,
  } = useWardrobe();

  const [view, setView] = useState<"wardrobe" | "wishlist">("wardrobe");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<"all" | GarmentCategory>("all");
  const [season, setSeason] = useState<"all" | Season>("all");
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const activeMember = useMemo(
    () =>
      activeScope === "all"
        ? null
        : members.find((m) => m.id === activeScope) ?? null,
    [activeScope, members]
  );

  const memberScopedAll = useMemo(
    () =>
      garments.filter(
        (g) =>
          g.status !== "archived" &&
          (activeScope === "all" || g.ownerId === activeScope)
      ),
    [garments, activeScope]
  );

  const wardrobeGarments = useMemo(
    () =>
      memberScopedAll.filter(
        (g) => g.status === "active" || g.status === "laundry"
      ),
    [memberScopedAll]
  );

  const wishlistGarments = useMemo(
    () => memberScopedAll.filter((g) => g.status === "wishlist"),
    [memberScopedAll]
  );

  const scopedGarments =
    view === "wishlist" ? wishlistGarments : wardrobeGarments;

  const laundryCount = useMemo(
    () => wardrobeGarments.filter((g) => g.status === "laundry").length,
    [wardrobeGarments]
  );

  const wishlistTotalPrice = useMemo(() => {
    let sum = 0;
    let hasPrice = false;
    for (const item of wishlistGarments) {
      if (typeof item.price === "number" && Number.isFinite(item.price)) {
        sum += item.price;
        hasPrice = true;
      }
    }
    return hasPrice ? formatPriceEur(sum) : null;
  }, [wishlistGarments]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return scopedGarments.filter((g) => {
      if (category !== "all" && g.category !== category) return false;
      if (season !== "all" && !g.seasons.includes(season)) return false;
      if (onlyFavorites && !g.isFavorite) return false;
      if (q) {
        const hay = [
          g.name,
          g.subcategory,
          g.primaryColor,
          g.material,
          g.brand ?? "",
          ...g.styles,
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [scopedGarments, category, season, onlyFavorites, query]);

  const hasFilters =
    query.trim() !== "" ||
    category !== "all" ||
    season !== "all" ||
    onlyFavorites;

  const clearFilters = () => {
    setQuery("");
    setCategory("all");
    setSeason("all");
    setOnlyFavorites(false);
  };

  const selectedGarment = useMemo(
    () => garments.find((g) => g.id === selectedId) ?? null,
    [garments, selectedId]
  );

  const heading =
    view === "wishlist"
      ? activeMember
        ? `Lista de deseos de ${activeMember.name}`
        : "Lista de deseos"
      : activeMember
        ? `Armario de ${activeMember.name}`
        : "Armario compartido";

  return (
    <div className="flex flex-col gap-6">
      {/* Title Row */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-[24px] leading-[1.2] font-semibold tracking-[-0.02em] text-[var(--text)]">
            {heading}
          </h1>
          <p className="mt-1 text-[14px] text-[var(--muted)] num">
            {scopedGarments.length}{" "}
            {scopedGarments.length === 1 ? "prenda" : "prendas"}
            {view === "wardrobe" && laundryCount > 0
              ? ` · ${laundryCount} en lavandería`
              : ""}
            {view === "wishlist" && wishlistTotalPrice
              ? ` · estimado ${wishlistTotalPrice}`
              : ""}
            {hasFilters ? ` · mostrando ${filtered.length}` : ""}
          </p>
        </div>

        <button
          type="button"
          onClick={() =>
            openAddModal(view === "wishlist" ? "wishlist" : "active")
          }
          className="lg:hidden pressable hover-primary h-9 px-3.5 rounded-[6px] bg-[var(--primary)] text-[var(--primary-ink)] text-[13px] font-medium flex items-center gap-1.5 cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4" strokeWidth={1.75} />
          <span>Añadir</span>
        </button>
      </div>

      {/* Armario / Lista de deseos Tabs */}
      <div className="flex items-center gap-5 border-b border-[var(--border)]">
        <button
          type="button"
          onClick={() => setView("wardrobe")}
          className={`pb-2.5 text-[14px] border-b-2 -mb-px cursor-pointer transition-colors num ${
            view === "wardrobe"
              ? "border-[var(--primary)] text-[var(--text)] font-medium"
              : "border-transparent text-[var(--muted)]"
          }`}
        >
          Armario ({wardrobeGarments.length})
        </button>
        <button
          type="button"
          onClick={() => setView("wishlist")}
          className={`pb-2.5 text-[14px] border-b-2 -mb-px cursor-pointer transition-colors num ${
            view === "wishlist"
              ? "border-[var(--primary)] text-[var(--text)] font-medium"
              : "border-transparent text-[var(--muted)]"
          }`}
        >
          Lista de deseos ({wishlistGarments.length})
        </button>
      </div>

      {/* Filters Toolbar */}
      <div className="flex flex-col gap-3">
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1 max-w-[440px]">
            <Search
              className="w-4 h-4 text-[var(--faint)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              strokeWidth={1.6}
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar prenda, color, tejido o estilo..."
              enterKeyHint="search"
              className="w-full h-9 pl-9 pr-3 rounded-[6px] border border-[var(--control)] bg-[var(--surface)] text-[14px] text-[var(--text)] placeholder:text-[var(--faint)]"
            />
          </div>

          <div className="flex items-center gap-2">
            <select
              aria-label="Filtrar por temporada"
              value={season}
              onChange={(e) => setSeason(e.target.value as "all" | Season)}
              className="h-9 px-2.5 rounded-[6px] border border-[var(--control)] bg-[var(--surface)] text-[13px] text-[var(--text)]"
            >
              <option value="all">Todas las temporadas</option>
              {SEASON_ORDER.map((s) => (
                <option key={s} value={s}>
                  {SEASON_LABELS[s]}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setOnlyFavorites((v) => !v)}
              aria-pressed={onlyFavorites}
              className={`pressable h-9 px-3 rounded-[6px] border text-[13px] font-medium flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                onlyFavorites
                  ? "bg-[var(--accent-soft)] text-[var(--accent)] border-[var(--accent)]"
                  : "bg-[var(--surface)] text-[var(--muted)] border-[var(--control)] hover-surface"
              }`}
            >
              <Heart
                className="w-3.5 h-3.5"
                strokeWidth={1.7}
                fill={onlyFavorites ? "currentColor" : "none"}
              />
              <span>Favoritas</span>
            </button>
          </div>
        </div>

        {/* Category Pills Row */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          <button
            type="button"
            onClick={() => setCategory("all")}
            className={`pressable h-8 px-3 rounded-[6px] text-[13px] whitespace-nowrap shrink-0 cursor-pointer border ${
              category === "all"
                ? "bg-[var(--primary)] text-[var(--primary-ink)] border-[var(--primary)] font-medium"
                : "bg-[var(--surface)] text-[var(--muted)] border-[var(--border)] hover-surface"
            }`}
          >
            Todas
          </button>
          {CATEGORY_ORDER.map((cat) => {
            const active = category === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`pressable h-8 px-3 rounded-[6px] text-[13px] whitespace-nowrap shrink-0 cursor-pointer border ${
                  active
                    ? "bg-[var(--primary)] text-[var(--primary-ink)] border-[var(--primary)] font-medium"
                    : "bg-[var(--surface)] text-[var(--muted)] border-[var(--border)] hover-surface"
                }`}
              >
                {CATEGORY_LABELS[cat]}
              </button>
            );
          })}

          {hasFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="pressable h-8 px-2.5 rounded-[6px] text-[12px] font-medium text-[var(--accent)] flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer ml-1"
            >
              <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.7} />
              <span>Limpiar</span>
            </button>
          )}
        </div>
      </div>

      {/* Garments Grid */}
      {isLoading ? (
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, idx) => (
            <div
              key={idx}
              className="rounded-[8px] border border-[var(--border)] bg-[var(--surface)] overflow-hidden"
            >
              <div className="aspect-[3/4] bg-[var(--raised)]" />
              <div className="p-3 space-y-2">
                <div className="h-4 w-3/4 bg-[var(--raised)] rounded-[4px]" />
                <div className="h-3 w-1/2 bg-[var(--raised)] rounded-[4px]" />
              </div>
            </div>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-[8px] border border-dashed border-[var(--control)] bg-[var(--surface)] px-6 py-12 text-center">
          <p className="text-[15px] font-medium text-[var(--text)]">
            {scopedGarments.length === 0
              ? view === "wishlist"
                ? "Tu lista de deseos está vacía"
                : "Todavía no hay prendas en este armario"
              : "No hay prendas que coincidan con este filtro"}
          </p>
          <p className="text-[13px] text-[var(--muted)] mt-1">
            {scopedGarments.length === 0
              ? view === "wishlist"
                ? "Guarda prendas que quieras comprar con precio y enlace para probar cómo combinan."
                : "Sube la primera foto para empezar a catalogar vuestra ropa."
              : "Prueba otra búsqueda o limpia los filtros activos."}
          </p>
          {scopedGarments.length === 0 ? (
            <button
              type="button"
              onClick={() =>
                openAddModal(view === "wishlist" ? "wishlist" : "active")
              }
              className="pressable hover-primary mt-4 h-9 px-4 rounded-[6px] bg-[var(--primary)] text-[var(--primary-ink)] text-[13px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" strokeWidth={1.75} />
              <span>
                {view === "wishlist"
                  ? "Añadir primer deseo"
                  : "Añadir primera prenda"}
              </span>
            </button>
          ) : hasFilters ? (
            <button
              type="button"
              onClick={clearFilters}
              className="pressable hover-surface mt-4 h-9 px-3.5 rounded-[6px] border border-[var(--control)] bg-[var(--surface)] text-[13px] font-medium text-[var(--text)] cursor-pointer"
            >
              Limpiar filtros
            </button>
          ) : null}
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4">
          {filtered.map((garment) => {
            const owner = members.find((m) => m.id === garment.ownerId);
            const ownerTone = owner ? MEMBER_TONE_STYLES[owner.tone] : null;
            return (
              <article
                key={garment.id}
                className="group rounded-[8px] border border-[var(--border)] bg-[var(--surface)] overflow-hidden flex flex-col hover-card transition-colors"
              >
                <div className="relative aspect-[3/4] bg-[var(--raised)]">
                  <button
                    type="button"
                    onClick={() => setSelectedId(garment.id)}
                    aria-label={`Ver ${garment.name}`}
                    className={`w-full h-full flex items-center justify-center cursor-pointer overflow-hidden ${
                      garment.studioEnhanced ? "p-0" : "p-5"
                    }`}
                  >
                    <img
                      src={garment.imageUrl}
                      alt={garment.name}
                      loading="lazy"
                      className={
                        garment.studioEnhanced
                          ? "w-full h-full object-cover"
                          : "w-full h-full object-contain"
                      }
                    />
                  </button>

                  {garment.status === "laundry" && (
                    <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-[4px] bg-[var(--surface)] border border-[var(--border)] text-[11px] font-medium text-[var(--muted)]">
                      Lavandería
                    </span>
                  )}

                  {garment.status === "wishlist" && (
                    <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-[4px] bg-[var(--surface)] border border-[var(--border)] text-[11px] font-medium text-[var(--accent)] num">
                      {formatPriceEur(garment.price) ?? "Deseo"}
                    </span>
                  )}

                  <button
                    type="button"
                    onClick={() => toggleFavorite(garment.id)}
                    aria-label={
                      garment.isFavorite
                        ? `Quitar ${garment.name} de favoritas`
                        : `Marcar ${garment.name} como favorita`
                    }
                    className="pressable absolute top-2 right-2 w-8 h-8 rounded-[6px] bg-[var(--surface)] border border-[var(--border)] flex items-center justify-center cursor-pointer"
                  >
                    <Heart
                      className="w-3.5 h-3.5"
                      strokeWidth={1.7}
                      fill={garment.isFavorite ? "var(--accent)" : "none"}
                      stroke={
                        garment.isFavorite ? "var(--accent)" : "var(--muted)"
                      }
                    />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedId(garment.id)}
                  className="p-3 text-left flex-1 flex flex-col gap-1.5 cursor-pointer"
                >
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="text-[14px] leading-[1.3] font-medium text-[var(--text)] line-clamp-1">
                      {garment.name}
                    </h2>
                    {activeScope === "all" && owner && ownerTone && (
                      <span
                        className="text-[11px] font-medium px-1.5 py-0.5 rounded-[4px] shrink-0 whitespace-nowrap"
                        style={{
                          backgroundColor: ownerTone.bg,
                          color: ownerTone.ink,
                        }}
                      >
                        {owner.name}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 text-[12px] text-[var(--muted)] min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-full border border-[var(--control)] shrink-0"
                      style={{ backgroundColor: garment.primaryColorHex }}
                      aria-hidden="true"
                    />
                    <span className="truncate">
                      {CATEGORY_LABELS[garment.category]} · {garment.material}
                    </span>
                  </div>
                </button>

                {garment.status === "wishlist" &&
                  sanitizeHttpUrl(garment.purchaseUrl) && (
                    <div className="px-3 pb-3 pt-0">
                      <a
                        href={sanitizeHttpUrl(garment.purchaseUrl)}
                        target="_blank"
                        rel="noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="pressable inline-flex items-center gap-1 text-[12px] font-medium text-[var(--accent)] underline underline-offset-2"
                      >
                        <span>Ver tienda</span>
                        <ExternalLink className="w-3 h-3" strokeWidth={1.7} />
                      </a>
                    </div>
                  )}
              </article>
            );
          })}
        </div>
      )}

      <GarmentDetailDialog
        garment={selectedGarment}
        members={members}
        onClose={() => setSelectedId(null)}
        onSave={updateGarment}
        onDelete={deleteGarment}
      />
    </div>
  );
}

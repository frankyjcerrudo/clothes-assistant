"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Heart,
  Image as ImageIcon,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
} from "lucide-react";
import {
  CATEGORY_LABELS,
  MEMBER_TONE_STYLES,
  type Outfit,
} from "@/types/wardrobe";
import { rasterizeToPngDataUrl } from "@/lib/image/process";
import { generateOutfitVisualWithAi } from "@/lib/ai/client";
import { useWardrobe } from "@/components/WardrobeProvider";
import { OutfitCollage } from "@/components/OutfitCollage";
import { OutfitBuilder } from "@/components/OutfitBuilder";

export default function OutfitsPage() {
  const {
    members,
    garments,
    outfits,
    activeScope,
    geminiConfigured,
    toggleOutfitFavorite,
    updateOutfit,
    deleteOutfit,
    notify,
  } = useWardrobe();

  const [tab, setTab] = useState<"saved" | "create">("saved");
  const [ownerFilter, setOwnerFilter] = useState<"all" | string>(activeScope);
  const userTouchedFilterRef = useRef(false);
  const [editingOutfitId, setEditingOutfitId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [generatingId, setGeneratingId] = useState<string | null>(null);

  useEffect(() => {
    if (!userTouchedFilterRef.current && activeScope !== "all") {
      setOwnerFilter(activeScope);
    }
  }, [activeScope]);

  const editingOutfit = useMemo(
    () =>
      editingOutfitId
        ? outfits.find((o) => o.id === editingOutfitId) ?? null
        : null,
    [editingOutfitId, outfits]
  );

  const isEditorOpen = tab === "create" || Boolean(editingOutfit);

  const visibleOutfits = useMemo(
    () =>
      outfits.filter(
        (o) => ownerFilter === "all" || o.ownerId === ownerFilter
      ),
    [outfits, ownerFilter]
  );

  const activeMember = useMemo(
    () =>
      ownerFilter === "all"
        ? null
        : members.find((m) => m.id === ownerFilter) ?? null,
    [members, ownerFilter]
  );

  const handleGenerateLookbook = async (outfit: Outfit) => {
    const outfitGarments = outfit.garmentIds
      .map((id) => garments.find((g) => g.id === id))
      .filter((g): g is NonNullable<typeof g> => Boolean(g));

    if (outfitGarments.length === 0) return;

    const owner = members.find((m) => m.id === outfit.ownerId);
    setGeneratingId(outfit.id);
    try {
      const prepared = await Promise.all(
        outfitGarments.slice(0, 6).map(async (g) => ({
          name: g.name,
          category: CATEGORY_LABELS[g.category],
          imageDataUrl: await rasterizeToPngDataUrl(g.imageUrl, 1024),
        }))
      );

      const res = await generateOutfitVisualWithAi({
        mode: "flatlay",
        memberName: owner?.name ?? "Usuario",
        occasion: outfit.occasion,
        garments: prepared,
      });

      if (!res.data?.imageDataUrl) {
        notify(res.error || "No se pudo generar la imagen del outfit.");
        return;
      }

      await updateOutfit({
        ...outfit,
        previewImageUrl: res.data.imageDataUrl,
        isAiGenerated: true,
      });
      notify("Lookbook IA añadido al outfit.");
    } catch {
      notify("Error al conectar con Gemini.");
    } finally {
      setGeneratingId(null);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[24px] leading-[1.2] font-semibold tracking-[-0.02em] text-[var(--text)]">
            {activeMember ? `Outfits de ${activeMember.name}` : "Outfits"}
          </h1>
          <p className="mt-1 text-[14px] text-[var(--muted)] num">
            {visibleOutfits.length}{" "}
            {visibleOutfits.length === 1
              ? "conjunto guardado"
              : "conjuntos guardados"}
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            if (isEditorOpen) {
              setEditingOutfitId(null);
              setTab("saved");
            } else {
              setEditingOutfitId(null);
              setTab("create");
            }
          }}
          className="pressable hover-primary h-9 px-3.5 rounded-[6px] bg-[var(--primary)] text-[var(--primary-ink)] text-[13px] font-medium flex items-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-4 h-4" strokeWidth={1.75} />
          <span>{isEditorOpen ? "Ver guardados" : "Crear outfit"}</span>
        </button>
      </div>

      {/* Tabs & Inline Owner Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)]">
        <div className="flex items-center gap-5">
          <button
            type="button"
            onClick={() => {
              setEditingOutfitId(null);
              setTab("saved");
            }}
            className={`pb-2.5 text-[14px] border-b-2 -mb-px cursor-pointer transition-colors num ${
              !isEditorOpen
                ? "border-[var(--primary)] text-[var(--text)] font-medium"
                : "border-transparent text-[var(--muted)]"
            }`}
          >
            Guardados ({visibleOutfits.length})
          </button>
          <button
            type="button"
            onClick={() => {
              setEditingOutfitId(null);
              setTab("create");
            }}
            className={`pb-2.5 text-[14px] border-b-2 -mb-px cursor-pointer transition-colors ${
              tab === "create" && !editingOutfit
                ? "border-[var(--primary)] text-[var(--text)] font-medium"
                : "border-transparent text-[var(--muted)]"
            }`}
          >
            Crear outfit
          </button>
          {editingOutfit && (
            <span className="pb-2.5 text-[14px] border-b-2 -mb-px border-[var(--primary)] text-[var(--text)] font-medium">
              Editar outfit
            </span>
          )}
        </div>

        {!isEditorOpen && (
          <div
            role="group"
            aria-label="Filtrar outfits por persona"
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

      {editingOutfit ? (
        <OutfitBuilder
          key={editingOutfit.id}
          initialOutfit={editingOutfit}
          onSaved={() => {
            setEditingOutfitId(null);
            setTab("saved");
          }}
          onCancel={() => {
            setEditingOutfitId(null);
            setTab("saved");
          }}
        />
      ) : tab === "create" ? (
        <OutfitBuilder key="new" onSaved={() => setTab("saved")} />
      ) : visibleOutfits.length === 0 ? (
        <div className="rounded-[8px] border border-dashed border-[var(--control)] bg-[var(--surface)] px-6 py-12 text-center">
          <p className="text-[15px] font-medium text-[var(--text)]">
            Aún no hay outfits guardados
          </p>
          <p className="text-[13px] text-[var(--muted)] mt-1">
            Crea un conjunto manualmente o pide tres propuestas al Estilista IA.
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            <Link
              href="/stylist"
              className="pressable hover-primary h-9 px-4 rounded-[6px] bg-[var(--primary)] text-[var(--primary-ink)] text-[13px] font-medium inline-flex items-center gap-1.5"
            >
              <Sparkles className="w-4 h-4" strokeWidth={1.6} />
              <span>Abrir Estilista IA</span>
            </Link>
            <button
              type="button"
              onClick={() => setTab("create")}
              className="pressable hover-surface h-9 px-4 rounded-[6px] border border-[var(--control)] bg-[var(--surface)] text-[13px] font-medium text-[var(--text)] cursor-pointer"
            >
              Crear manualmente
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {visibleOutfits.map((outfit) => {
            const owner = members.find((m) => m.id === outfit.ownerId);
            const author = members.find(
              (m) => m.id === outfit.createdByMemberId
            );
            const ownerTone = owner ? MEMBER_TONE_STYLES[owner.tone] : null;
            const outfitGarments = outfit.garmentIds
              .map((id) => garments.find((g) => g.id === id))
              .filter((g): g is NonNullable<typeof g> => Boolean(g));
            const suggestedByPartner =
              author && owner && author.id !== owner.id;

            return (
              <article
                key={outfit.id}
                className="rounded-[8px] border border-[var(--border)] bg-[var(--surface)] overflow-hidden flex flex-col"
              >
                <OutfitCollage
                  garments={outfitGarments}
                  previewImageUrl={outfit.previewImageUrl}
                  altTitle={outfit.name}
                />

                <div className="p-4 flex-1 flex flex-col gap-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h2 className="font-serif text-[22px] leading-[1.15] text-[var(--text)]">
                        {outfit.name}
                      </h2>
                      <p className="text-[12px] text-[var(--muted)] mt-1">
                        {outfit.occasion} · {outfitGarments.length} prendas
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => toggleOutfitFavorite(outfit.id)}
                      aria-label={
                        outfit.isFavorite
                          ? "Quitar de favoritos"
                          : "Marcar como favorito"
                      }
                      className="pressable hover-surface w-8 h-8 rounded-[6px] border border-[var(--border)] flex items-center justify-center shrink-0 cursor-pointer"
                    >
                      <Heart
                        className="w-3.5 h-3.5"
                        strokeWidth={1.7}
                        fill={outfit.isFavorite ? "var(--accent)" : "none"}
                        stroke={
                          outfit.isFavorite ? "var(--accent)" : "var(--muted)"
                        }
                      />
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {owner && ownerTone && ownerFilter === "all" && (
                      <span
                        className="text-[11px] font-medium px-2 py-0.5 rounded-[4px]"
                        style={{
                          backgroundColor: ownerTone.bg,
                          color: ownerTone.ink,
                        }}
                      >
                        {owner.name}
                      </span>
                    )}
                    {outfit.isAiGenerated && (
                      <span className="text-[11px] font-medium px-2 py-0.5 rounded-[4px] bg-[var(--accent-soft)] text-[var(--accent)]">
                        Estilista IA
                      </span>
                    )}
                    {suggestedByPartner && (
                      <span className="text-[11px] font-medium px-2 py-0.5 rounded-[4px] bg-[var(--raised)] text-[var(--muted)] border border-[var(--border)]">
                        Sugerido por {author.name}
                      </span>
                    )}
                  </div>

                  {outfit.aiReasoning && (
                    <p className="text-[13px] leading-[1.45] text-[var(--muted)] line-clamp-3">
                      {outfit.aiReasoning}
                    </p>
                  )}

                  {outfit.trendNote && (
                    <p className="text-[12px] leading-[1.4] text-[var(--accent)] bg-[var(--accent-soft)] rounded-[6px] px-2.5 py-1.5">
                      {outfit.trendNote}
                    </p>
                  )}

                  <div className="mt-auto pt-3 border-t border-[var(--rule)] flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmDeleteId(null);
                          setEditingOutfitId(outfit.id);
                          window.scrollTo({ top: 0, behavior: "smooth" });
                        }}
                        className="pressable hover-surface h-8 px-2.5 rounded-[6px] border border-[var(--control)] bg-[var(--surface)] text-[12px] font-medium text-[var(--text)] inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" strokeWidth={1.6} />
                        <span>Editar</span>
                      </button>

                      {!outfit.previewImageUrl && geminiConfigured && (
                        <button
                          type="button"
                          disabled={generatingId === outfit.id}
                          onClick={() => void handleGenerateLookbook(outfit)}
                          className="pressable hover-surface h-8 px-2.5 rounded-[6px] border border-[var(--control)] bg-[var(--surface)] text-[12px] font-medium text-[var(--text)] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <ImageIcon className="w-3.5 h-3.5" strokeWidth={1.6} />
                          <span>
                            {generatingId === outfit.id
                              ? "Generando..."
                              : "Lookbook IA"}
                          </span>
                        </button>
                      )}
                    </div>

                    {confirmDeleteId === outfit.id ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteOutfit(outfit.id);
                            setConfirmDeleteId(null);
                          }}
                          className="pressable h-7 px-2.5 rounded-[5px] bg-[var(--negative)] text-white text-[12px] font-medium cursor-pointer"
                        >
                          Borrar
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="pressable h-7 px-2 text-[12px] text-[var(--muted)] cursor-pointer"
                        >
                          No
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(outfit.id)}
                        aria-label={`Eliminar ${outfit.name}`}
                        className="pressable hover-danger h-8 px-2 rounded-[6px] text-[var(--muted)] hover:text-[var(--negative)] inline-flex items-center gap-1 text-[12px] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" strokeWidth={1.6} />
                        <span>Eliminar</span>
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

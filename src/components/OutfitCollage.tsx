"use client";

import React, { useState } from "react";
import type { Garment } from "@/types/wardrobe";

interface OutfitCollageProps {
  garments: Garment[];
  previewImageUrl?: string;
  altTitle?: string;
}

const SLOT_ORDER: Record<Garment["category"], number> = {
  outerwear: 0,
  tops: 1,
  full_body: 2,
  bottoms: 3,
  shoes: 4,
  accessories: 5,
};

export function OutfitCollage({
  garments,
  previewImageUrl,
  altTitle = "Vista del outfit",
}: OutfitCollageProps) {
  const [showAiView, setShowAiView] = useState(Boolean(previewImageUrl));

  // Keep synced when a new AI preview is generated
  React.useEffect(() => {
    if (previewImageUrl) setShowAiView(true);
  }, [previewImageUrl]);

  const sorted = [...garments].sort(
    (a, b) => SLOT_ORDER[a.category] - SLOT_ORDER[b.category]
  );

  const count = sorted.length;
  const gridCols =
    count <= 1
      ? "grid-cols-1"
      : count === 2
        ? "grid-cols-2"
        : count === 3
          ? "grid-cols-2"
          : "grid-cols-2";

  return (
    <div className="relative aspect-[3/4] w-full bg-[var(--raised)] overflow-hidden border-b border-[var(--border)]">
      {previewImageUrl && showAiView ? (
        <img
          src={previewImageUrl}
          alt={altTitle}
          className="w-full h-full object-cover"
        />
      ) : count === 0 ? (
        <div className="w-full h-full flex items-center justify-center p-6 text-center">
          <p className="text-[13px] text-[var(--faint)]">
            Selecciona prendas para ver la composición
          </p>
        </div>
      ) : (
        <div
          className={`w-full h-full p-3 grid ${gridCols} gap-2 auto-rows-fr items-center justify-items-center`}
        >
          {sorted.slice(0, 6).map((item, idx) => {
            const spanFull = count === 3 && idx === 0;
            return (
              <div
                key={item.id}
                className={`w-full h-full rounded-[6px] bg-[var(--surface)] border border-[var(--border)] flex items-center justify-center overflow-hidden ${
                  item.studioEnhanced ? "p-0" : "p-2"
                } ${spanFull ? "col-span-2" : ""}`}
              >
                <img
                  src={item.imageUrl}
                  alt={item.name}
                  loading="lazy"
                  className={
                    item.studioEnhanced
                      ? "w-full h-full object-cover"
                      : "w-full h-full object-contain"
                  }
                />
              </div>
            );
          })}
        </div>
      )}

      {previewImageUrl && (
        <div className="absolute top-2.5 right-2.5 flex items-center p-0.5 rounded-[6px] border border-[var(--border)] bg-[var(--surface)]">
          <button
            type="button"
            onClick={() => setShowAiView(true)}
            className={`pressable h-6 px-2 rounded-[4px] text-[11px] font-medium cursor-pointer ${
              showAiView
                ? "bg-[var(--primary)] text-[var(--primary-ink)]"
                : "text-[var(--muted)]"
            }`}
          >
            Vista IA
          </button>
          <button
            type="button"
            onClick={() => setShowAiView(false)}
            className={`pressable h-6 px-2 rounded-[4px] text-[11px] font-medium cursor-pointer ${
              !showAiView
                ? "bg-[var(--primary)] text-[var(--primary-ink)]"
                : "text-[var(--muted)]"
            }`}
          >
            Collage
          </button>
        </div>
      )}
    </div>
  );
}

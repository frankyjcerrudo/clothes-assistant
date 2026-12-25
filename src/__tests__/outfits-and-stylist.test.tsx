import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Garment, Outfit, WardrobeMember } from "@/types/wardrobe";

const addOutfitSpy = vi.fn();
const updateOutfitSpy = vi.fn();
const deleteOutfitSpy = vi.fn();
const toggleOutfitFavSpy = vi.fn();
const notifySpy = vi.fn();
const recommendSpy = vi.fn();

const MEMBERS: WardrobeMember[] = [
  { id: "m1", name: "Franky", tone: "sage", styleNotes: "", createdAt: "2026-01-01T00:00:00Z" },
  { id: "m2", name: "Aroa", tone: "clay", styleNotes: "", createdAt: "2026-01-02T00:00:00Z" },
];

const GARMENTS: Garment[] = [
  {
    id: "g1",
    ownerId: "m1",
    name: "Blazer gris",
    category: "outerwear",
    subcategory: "Blazer",
    primaryColor: "Gris",
    primaryColorHex: "#7A7A7A",
    seasons: ["autumn", "winter"],
    styles: ["smart"],
    formality: 4,
    material: "Lana",
    imageUrl: "data:image/png;base64,AAA",
    bgRemoved: true,
    isFavorite: false,
    status: "active",
    createdAt: "2026-01-01T00:00:00Z",
  },
  {
    id: "g2",
    ownerId: "m1",
    name: "Pantalón chino",
    category: "bottoms",
    subcategory: "Chino",
    primaryColor: "Beige",
    primaryColorHex: "#C7B69B",
    seasons: ["spring", "autumn"],
    styles: ["casual"],
    formality: 3,
    material: "Algodón",
    imageUrl: "data:image/png;base64,BBB",
    bgRemoved: true,
    isFavorite: false,
    status: "active",
    createdAt: "2026-01-02T00:00:00Z",
  },
  {
    id: "w1",
    ownerId: "m1",
    name: "Zapatos mocasín",
    category: "shoes",
    subcategory: "Mocasín",
    primaryColor: "Marrón",
    primaryColorHex: "#6B4F3A",
    seasons: ["spring", "autumn"],
    styles: ["clásico"],
    formality: 4,
    material: "Piel",
    imageUrl: "data:image/png;base64,CCC",
    bgRemoved: true,
    isFavorite: false,
    status: "wishlist",
    createdAt: "2026-01-03T00:00:00Z",
  },
  {
    id: "g-aroa",
    ownerId: "m2",
    name: "Vestido lino oliva",
    category: "full_body",
    subcategory: "Vestido",
    primaryColor: "Verde oliva",
    primaryColorHex: "#687054",
    seasons: ["summer"],
    styles: ["editorial"],
    formality: 3,
    material: "Lino",
    imageUrl: "data:image/png;base64,DDD",
    bgRemoved: true,
    isFavorite: false,
    status: "active",
    createdAt: "2026-01-04T00:00:00Z",
  },
];

const OUTFITS: Outfit[] = [
  {
    id: "o1",
    ownerId: "m1",
    createdByMemberId: "m1",
    name: "Oficina clásico",
    occasion: "Brunch especial",
    garmentIds: ["g1", "g2"],
    previewImageUrl: "https://signed.local/o1.png",
    previewStoragePath: "hh1/outfits/o1.png",
    isAiGenerated: true,
    isFavorite: false,
    createdAt: "2026-01-04T00:00:00Z",
  },
  {
    id: "o2",
    ownerId: "m2",
    createdByMemberId: "m2",
    name: "Verano Aroa",
    occasion: "Fin de semana",
    garmentIds: ["g-aroa"],
    isAiGenerated: false,
    isFavorite: false,
    createdAt: "2026-01-05T00:00:00Z",
  },
];

let activeScopeValue: "all" | string = "m1";

vi.mock("@/components/WardrobeProvider", () => ({
  useWardrobe: () => ({
    members: MEMBERS,
    garments: GARMENTS,
    outfits: OUTFITS,
    activeScope: activeScopeValue,
    currentMemberId: "m1",
    geminiConfigured: true,
    authUser: { id: "u1", email: "franky@test.com" },
    healthChecked: true,
    addOutfit: addOutfitSpy,
    updateOutfit: updateOutfitSpy,
    deleteOutfit: deleteOutfitSpy,
    toggleOutfitFavorite: toggleOutfitFavSpy,
    notify: notifySpy,
  }),
}));

vi.mock("@/lib/ai/client", () => ({
  recommendOutfitsWithAi: (...args: unknown[]) => recommendSpy(...args),
  generateOutfitVisualWithAi: vi.fn(),
}));

import OutfitsPage from "@/app/outfits/page";
import StylistPage from "@/app/stylist/page";

describe("Outfits editing & Stylist anchor garment", () => {
  beforeEach(() => {
    addOutfitSpy.mockReset().mockResolvedValue(undefined);
    updateOutfitSpy.mockReset().mockResolvedValue(undefined);
    deleteOutfitSpy.mockReset().mockResolvedValue(undefined);
    toggleOutfitFavSpy.mockReset().mockResolvedValue(undefined);
    notifySpy.mockReset();
    recommendSpy.mockReset();
    activeScopeValue = "m1";
    window.history.replaceState({}, "", "/");
  });

  it("edits a saved outfit, preserves custom occasion, excludes wishlist from picker, and reverts AI preview to collage", async () => {
    const user = userEvent.setup();
    render(<OutfitsPage />);

    expect(screen.getByText("Oficina clásico")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Editar" }));

    expect(screen.getByText("Editar outfit")).toBeInTheDocument();
    expect(screen.getByLabelText("Ocasión")).toHaveValue("Brunch especial");
    // Wishlist garment must NOT appear in manual OutfitBuilder picker
    expect(screen.queryByText("Zapatos mocasín")).not.toBeInTheDocument();

    const nameInput = screen.getByLabelText("Nombre del look");
    await user.clear(nameInput);
    await user.type(nameInput, "Oficina renovado");

    await user.click(screen.getByRole("button", { name: /Usar collage de prendas/i }));
    await user.click(screen.getByRole("button", { name: /Guardar cambios/i }));

    await waitFor(() => {
      expect(updateOutfitSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          id: "o1",
          name: "Oficina renovado",
          occasion: "Brunch especial",
          previewImageUrl: undefined,
          previewStoragePath: "hh1/outfits/o1.png",
        })
      );
    });
  });

  it("pre-selects wishlist anchor garment from ?anchor= URL, passes anchorGarmentId to AI, and saves recommended outfit", async () => {
    const user = userEvent.setup();
    window.history.replaceState({}, "", "/stylist?anchor=w1");

    recommendSpy.mockResolvedValueOnce({
      data: {
        recommendations: [
          {
            title: "Look smart con mocasín",
            vibe: "Editorial",
            garmentIds: ["w1", "g1", "g2"],
            whyItWorks: "Equilibra tonos cálidos y neutros.",
            trendConnection: "Mocasines clásicos con pantalón relajado.",
            stylingTips: ["Dobla ligeramente el bajo."],
          },
        ],
        trendSources: [],
        groundedWithSearch: true,
      },
    });

    render(<StylistPage />);

    // Anchor garment from wishlist should be selected automatically
    expect(screen.getByLabelText(/Prenda protagonista/i)).toHaveValue("w1");
    expect(screen.getByText(/Lista de deseos/)).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: /Proponer 3 looks con esta prenda/i })
    );

    await waitFor(() => {
      expect(recommendSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          anchorGarmentId: "w1",
          garments: expect.arrayContaining([
            expect.objectContaining({ id: "w1" }),
            expect.objectContaining({ id: "g1" }),
            expect.objectContaining({ id: "g2" }),
          ]),
        })
      );
    });

    expect(screen.getByText("Look smart con mocasín")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Guardar outfit" }));

    expect(addOutfitSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "Look smart con mocasín",
        garmentIds: ["w1", "g1", "g2"],
        isAiGenerated: true,
      })
    );
  });

  it("keeps partner member selected on Stylist after clicking Quitar on their anchor garment", async () => {
    const user = userEvent.setup();
    activeScopeValue = "m1";
    window.history.replaceState({}, "", "/stylist?anchor=g-aroa");

    render(<StylistPage />);

    // Partner B (Aroa) anchor should be pre-selected
    expect(screen.getByLabelText(/Prenda protagonista/i)).toHaveValue("g-aroa");

    // Removing the anchor must NOT snap back to Franky (m1)
    await user.click(screen.getByRole("button", { name: "Quitar" }));
    expect(screen.getByLabelText(/Prenda protagonista/i)).toHaveValue("");
    expect(
      screen.getByRole("option", { name: /Vestido lino oliva/i })
    ).toBeInTheDocument();
  });

  it("syncs Outfits ownerFilter when activeScope resolves from all to user wardrobe", () => {
    activeScopeValue = "all";
    const { rerender } = render(<OutfitsPage />);

    expect(screen.getByText("Oficina clásico")).toBeInTheDocument();
    expect(screen.getByText("Verano Aroa")).toBeInTheDocument();

    activeScopeValue = "m1";
    rerender(<OutfitsPage />);

    expect(screen.getByText("Oficina clásico")).toBeInTheDocument();
    expect(screen.queryByText("Verano Aroa")).not.toBeInTheDocument();
  });
});

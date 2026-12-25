import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Garment, Suitcase, WardrobeMember } from "@/types/wardrobe";

const addSuitcaseSpy = vi.fn();
const deleteSuitcaseSpy = vi.fn();
const togglePackedSpy = vi.fn();
const addOutfitSpy = vi.fn();
const notifySpy = vi.fn();
const packSuitcaseSpy = vi.fn();

const MEMBERS: WardrobeMember[] = [
  { id: "m1", name: "Franky", tone: "sage", styleNotes: "", createdAt: "2026-01-01T00:00:00Z" },
  { id: "m2", name: "Aroa", tone: "clay", styleNotes: "", createdAt: "2026-01-02T00:00:00Z" },
];

const GARMENTS: Garment[] = [
  {
    id: "g1",
    ownerId: "m1",
    name: "Abrigo gris",
    category: "outerwear",
    subcategory: "Abrigo",
    primaryColor: "Gris",
    primaryColorHex: "#7A7A7A",
    seasons: ["winter"],
    styles: ["minimal"],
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
    name: "Jersey negro",
    category: "tops",
    subcategory: "Jersey",
    primaryColor: "Negro",
    primaryColorHex: "#1F1F1F",
    seasons: ["winter"],
    styles: ["casual"],
    formality: 3,
    material: "Lana",
    imageUrl: "data:image/png;base64,BBB",
    bgRemoved: true,
    isFavorite: false,
    status: "active",
    createdAt: "2026-01-02T00:00:00Z",
  },
  {
    id: "w1",
    ownerId: "m1",
    name: "Bufanda deseada",
    category: "accessories",
    subcategory: "Bufanda",
    primaryColor: "Burdeos",
    primaryColorHex: "#6D2E46",
    seasons: ["winter"],
    styles: [],
    formality: 2,
    material: "Cachemir",
    imageUrl: "data:image/png;base64,CCC",
    bgRemoved: true,
    isFavorite: false,
    status: "wishlist",
    createdAt: "2026-01-03T00:00:00Z",
  },
];

const SAVED_SUITCASE: Suitcase = {
  id: "sc-1",
  ownerId: "m1",
  name: "Fin de semana en Madrid",
  destination: "Madrid",
  days: 3,
  weather: "Frío (< 12 °C)",
  luggageSize: "cabin",
  activities: "Museos y cena",
  garmentIds: ["g1", "g2"],
  packedGarmentIds: ["g1"],
  dayPlans: [
    {
      dayLabel: "Look urbano versátil",
      occasion: "Varios días",
      garmentIds: ["g1", "g2"],
      note: "Cálido y fácil de combinar",
    },
    {
      dayLabel: "Cena arreglada",
      occasion: "Evento",
      garmentIds: ["g1", "g2"],
      note: "Capas limpias para la noche",
    },
  ],
  missingItems: ["Paraguas"],
  packingTips: ["Enrolla el jersey"],
  summary: "Cápsula compacta",
  createdAt: "2026-12-25T10:00:00Z",
};

let contextState: Record<string, unknown>;

vi.mock("next/navigation", () => ({
  usePathname: () => "/suitcase",
  useRouter: () => ({ push: vi.fn() }),
}));

vi.mock("@/components/WardrobeProvider", () => ({
  useWardrobe: () => contextState,
}));

vi.mock("@/lib/ai/client", () => ({
  packSuitcaseWithAi: (...args: unknown[]) => packSuitcaseSpy(...args),
}));

import SuitcasePage from "@/app/suitcase/page";
import { AppShell } from "@/components/AppShell";
import { AuthGate } from "@/components/AuthGate";

describe("SuitcasePage, AppShell counts & AuthGate", () => {
  beforeEach(() => {
    addSuitcaseSpy.mockReset().mockResolvedValue(undefined);
    deleteSuitcaseSpy.mockReset().mockResolvedValue(undefined);
    togglePackedSpy.mockReset().mockResolvedValue(undefined);
    addOutfitSpy.mockReset().mockResolvedValue(undefined);
    notifySpy.mockReset();
    packSuitcaseSpy.mockReset();

    contextState = {
      members: MEMBERS,
      garments: GARMENTS,
      outfits: [],
      suitcases: [SAVED_SUITCASE],
      activeScope: "m1",
      currentMemberId: "m1",
      isLoading: false,
      isAddModalOpen: false,
      addModalInitialStatus: "active",
      geminiConfigured: true,
      supabaseConfigured: true,
      healthChecked: true,
      storageMode: "cloud",
      authLoading: false,
      authUser: { id: "u1", email: "franky@test.com" },
      household: { id: "hh1", name: "Nuestro Armario", inviteCode: "ABCD" },
      setActiveScope: vi.fn(),
      openAddModal: vi.fn(),
      closeAddModal: vi.fn(),
      addGarment: vi.fn(),
      addSuitcase: addSuitcaseSpy,
      deleteSuitcase: deleteSuitcaseSpy,
      toggleSuitcasePackedItem: togglePackedSpy,
      addOutfit: addOutfitSpy,
      notify: notifySpy,
      signInWithGoogle: vi.fn(),
      signInWithPassword: vi.fn(),
      signUpWithPassword: vi.fn(),
      signOut: vi.fn(),
      createHousehold: vi.fn(),
      joinHousehold: vi.fn(),
    };
  });

  it("displays saved suitcase checklist, toggles packed item, saves day outfit, and deletes suitcase", async () => {
    const user = userEvent.setup();
    render(<SuitcasePage />);

    expect(screen.getByRole("heading", { name: "Fin de semana en Madrid" })).toBeInTheDocument();
    expect(screen.getByText(/Checklist de prendas \(1\/2\)/)).toBeInTheDocument();
    expect(screen.getByText("Ideas de outfits y eventos")).toBeInTheDocument();
    expect(screen.getByText("Look urbano versátil")).toBeInTheDocument();
    expect(screen.getByText("Cena arreglada")).toBeInTheDocument();

    // Toggle unpacked item
    const jerseyBtn = screen.getByRole("button", { name: /Jersey negro/i });
    await user.click(jerseyBtn);
    expect(togglePackedSpy).toHaveBeenCalledWith("sc-1", "g2");

    // Save first suggested outfit
    await user.click(screen.getAllByRole("button", { name: "Guardar outfit" })[0]);
    expect(addOutfitSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        ownerId: "m1",
        garmentIds: ["g1", "g2"],
        isAiGenerated: true,
      })
    );

    // Delete suitcase with confirmation
    await user.click(screen.getByRole("button", { name: "Eliminar" }));
    await user.click(screen.getByRole("button", { name: "Borrar" }));
    expect(deleteSuitcaseSpy).toHaveBeenCalledWith("sc-1");
  });

  it("generates a suitcase with AI excluding wishlist items and saves it", async () => {
    const user = userEvent.setup();
    packSuitcaseSpy.mockResolvedValueOnce({
      data: {
        plan: {
          title: "Maleta Lisboa 4 días",
          summary: "Armario cápsula versátil",
          garmentIds: ["g1", "g2"],
          dayPlans: [
            {
              dayLabel: "Look base",
              occasion: "Varios días",
              garmentIds: ["g1", "g2"],
              note: "Fácil de combinar",
            },
          ],
          missingItems: ["Chubasquero"],
          packingTips: ["Lleva el abrigo puesto en el vuelo"],
        },
      },
    });

    render(<SuitcasePage />);
    await user.click(screen.getByRole("button", { name: "Crear maleta IA" }));
    await user.type(screen.getByLabelText("Destino"), "Lisboa");
    await user.click(screen.getByRole("button", { name: "Generar maleta IA" }));

    await waitFor(() => {
      expect(packSuitcaseSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          destination: "Lisboa",
          days: 4,
          luggageSize: "cabin",
          garments: [
            expect.objectContaining({ id: "g1" }),
            expect.objectContaining({ id: "g2" }),
          ],
        })
      );
    });

    expect(screen.getByText("Maleta Lisboa 4 días")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Guardar maleta" }));

    expect(addSuitcaseSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "Maleta Lisboa 4 días",
        destination: "Lisboa",
        garmentIds: ["g1", "g2"],
      })
    );
  });

  it("renders 5 nav links including Maleta and excludes wishlist from sidebar counts", () => {
    render(
      <AppShell>
        <div>Contenido</div>
      </AppShell>
    );

    expect(screen.getAllByRole("link", { name: "Maleta" }).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByRole("link", { name: "Armario" }).length).toBeGreaterThanOrEqual(1);
    // Sidebar count for "Ambos" should be 2 (g1 + g2), NOT 3 (wishlist excluded)
    const ambosBtn = screen.getAllByRole("button", { name: /Ambos/i })[0];
    expect(ambosBtn).toHaveTextContent("2");
  });

  it("blocks access in AuthGate when Supabase is configured and user is signed out", () => {
    contextState = {
      ...contextState,
      authUser: null,
      authLoading: false,
      supabaseConfigured: true,
    };

    render(
      <AuthGate>
        <div>Contenido privado</div>
      </AuthGate>
    );

    expect(screen.queryByText("Contenido privado")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Continuar con Google/i })).toBeInTheDocument();
  });

  it("excludes deleted garments from suitcase progress and checklist counts", () => {
    contextState = {
      ...contextState,
      suitcases: [
        {
          ...SAVED_SUITCASE,
          garmentIds: ["g1", "deleted-id-999"],
          packedGarmentIds: ["g1", "deleted-id-999"],
        },
      ],
    };

    render(<SuitcasePage />);

    expect(screen.getByText("1/1 preparadas")).toBeInTheDocument();
    expect(screen.getByText("100%")).toBeInTheDocument();
    expect(screen.getByText("Checklist de prendas (1/1)")).toBeInTheDocument();
  });

  it("syncs Suitcase ownerFilter when activeScope resolves from all to user wardrobe", () => {
    const aroaSuitcase: Suitcase = {
      ...SAVED_SUITCASE,
      id: "sc-aroa",
      ownerId: "m2",
      name: "Viaje de Aroa",
      destination: "Oporto",
    };
    contextState = {
      ...contextState,
      activeScope: "all",
      suitcases: [SAVED_SUITCASE, aroaSuitcase],
    };

    const { rerender } = render(<SuitcasePage />);
    expect(screen.getByRole("button", { name: /Viaje de Aroa/i })).toBeInTheDocument();

    contextState = {
      ...contextState,
      activeScope: "m1",
    };
    rerender(<SuitcasePage />);
    expect(screen.queryByRole("button", { name: /Viaje de Aroa/i })).not.toBeInTheDocument();
  });
});

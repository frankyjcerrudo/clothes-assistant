import React from "react";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, within, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Garment, WardrobeMember } from "@/types/wardrobe";

const pushSpy = vi.fn();
const addGarmentSpy = vi.fn();
const updateGarmentSpy = vi.fn();
const deleteGarmentSpy = vi.fn();
const openAddModalSpy = vi.fn();
const closeAddModalSpy = vi.fn();
const toggleFavoriteSpy = vi.fn();
const analyzeGarmentSpy = vi.fn();
const generateStudioSpy = vi.fn();

const MEMBERS: WardrobeMember[] = [
  { id: "m1", name: "Franky", tone: "sage", styleNotes: "", createdAt: "2026-01-01T00:00:00Z" },
  { id: "m2", name: "Aroa", tone: "clay", styleNotes: "", createdAt: "2026-01-02T00:00:00Z" },
];

const GARMENTS: Garment[] = [
  {
    id: "g1",
    ownerId: "m1",
    name: "Camisa Oxford azul",
    category: "tops",
    subcategory: "Camisa",
    primaryColor: "Azul",
    primaryColorHex: "#4F7CAC",
    seasons: ["spring", "autumn"],
    styles: ["casual"],
    formality: 3,
    material: "Algodón",
    imageUrl: "data:image/png;base64,AAA",
    bgRemoved: true,
    studioEnhanced: true,
    isFavorite: false,
    status: "active",
    createdAt: "2026-01-01T00:00:00Z",
  },
  {
    id: "g2",
    ownerId: "m1",
    name: "Vaquero recto",
    category: "bottoms",
    subcategory: "Vaquero",
    primaryColor: "Azul marino",
    primaryColorHex: "#24344D",
    seasons: ["autumn", "winter"],
    styles: ["casual"],
    formality: 2,
    material: "Denim",
    imageUrl: "data:image/png;base64,BBB",
    bgRemoved: false,
    isFavorite: true,
    status: "laundry",
    createdAt: "2026-01-02T00:00:00Z",
  },
  {
    id: "w1",
    ownerId: "m1",
    name: "Abrigo lana camel",
    category: "outerwear",
    subcategory: "Abrigo",
    primaryColor: "Camel",
    primaryColorHex: "#A88255",
    seasons: ["winter"],
    styles: ["clásico"],
    formality: 4,
    material: "Lana",
    imageUrl: "data:image/png;base64,CCC",
    bgRemoved: true,
    studioEnhanced: true,
    isFavorite: false,
    status: "wishlist",
    price: 149.95,
    purchaseUrl: "https://shop.example.com/abrigo",
    createdAt: "2026-01-03T00:00:00Z",
  },
];

let contextValue: Record<string, unknown>;

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushSpy }),
}));

vi.mock("@/components/WardrobeProvider", () => ({
  useWardrobe: () => contextValue,
}));

vi.mock("@/lib/image/process", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/image/process")>();
  return {
    ...actual,
    normalizeAndCompressImage: vi.fn().mockResolvedValue({
      dataUrl: "data:image/png;base64,COMPRESSED",
      blob: new Blob(["x"], { type: "image/png" }),
      width: 600,
      height: 800,
    }),
    extractDominantColor: vi.fn().mockResolvedValue({
      name: "Beige",
      hex: "#C7B69B",
    }),
    rasterizeToPngDataUrl: vi.fn().mockResolvedValue("data:image/png;base64,PNG"),
  };
});

vi.mock("@/lib/ai/client", () => ({
  analyzeGarmentWithAi: (...args: unknown[]) => analyzeGarmentSpy(...args),
  generateStudioGarmentPhoto: (...args: unknown[]) => generateStudioSpy(...args),
}));

import {
  extractDominantColor,
  normalizeAndCompressImage,
  rasterizeToPngDataUrl,
} from "@/lib/image/process";
import { WardrobeGrid } from "@/components/WardrobeGrid";
import { AddGarmentModal } from "@/components/AddGarmentModal";
import { GarmentDetailDialog } from "@/components/GarmentDetailDialog";

describe("WardrobeGrid, Wishlist, AddGarmentModal & GarmentDetailDialog", () => {
  beforeEach(() => {
    pushSpy.mockReset();
    addGarmentSpy.mockReset().mockResolvedValue(undefined);
    updateGarmentSpy.mockReset().mockImplementation(async (g: Garment) => g);
    deleteGarmentSpy.mockReset().mockResolvedValue(undefined);
    openAddModalSpy.mockReset();
    closeAddModalSpy.mockReset();
    toggleFavoriteSpy.mockReset();
    analyzeGarmentSpy.mockReset();
    generateStudioSpy.mockReset().mockResolvedValue({
      error: "skip studio in test",
    });
    vi.mocked(normalizeAndCompressImage).mockResolvedValue({
      dataUrl: "data:image/png;base64,COMPRESSED",
      blob: new Blob(["x"], { type: "image/png" }),
      width: 600,
      height: 800,
    });
    vi.mocked(extractDominantColor).mockResolvedValue({
      name: "Beige",
      hex: "#C7B69B",
    });
    vi.mocked(rasterizeToPngDataUrl).mockResolvedValue(
      "data:image/png;base64,PNG"
    );

    contextValue = {
      members: MEMBERS,
      garments: GARMENTS,
      activeScope: "m1",
      currentMemberId: "m1",
      isLoading: false,
      isAddModalOpen: false,
      addModalInitialStatus: "active",
      geminiConfigured: false,
      authUser: null,
      openAddModal: openAddModalSpy,
      closeAddModal: closeAddModalSpy,
      addGarment: addGarmentSpy,
      toggleFavorite: toggleFavoriteSpy,
      updateGarment: updateGarmentSpy,
      deleteGarment: deleteGarmentSpy,
    };
  });

  it("separates Armario and Lista de deseos tabs with accurate counts and total estimate", async () => {
    const user = userEvent.setup();
    render(<WardrobeGrid />);

    expect(screen.getByRole("button", { name: "Armario (2)" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Lista de deseos (1)" })).toBeInTheDocument();
    expect(screen.getByText("Camisa Oxford azul")).toBeInTheDocument();
    expect(screen.getByText("Vaquero recto")).toBeInTheDocument();
    expect(screen.queryByText("Abrigo lana camel")).not.toBeInTheDocument();

    // Filter favorites inside Armario
    await user.click(screen.getByRole("button", { name: "Favoritas" }));
    expect(screen.getByText("Vaquero recto")).toBeInTheDocument();
    expect(screen.queryByText("Camisa Oxford azul")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Limpiar" }));

    // Switch to Wishlist tab
    await user.click(screen.getByRole("button", { name: "Lista de deseos (1)" }));
    expect(screen.getByText("Abrigo lana camel")).toBeInTheDocument();
    expect(screen.getByText(/estimado/i)).toHaveTextContent("149,95");
    expect(screen.getByRole("link", { name: /Ver tienda/i })).toHaveAttribute(
      "href",
      "https://shop.example.com/abrigo"
    );
    expect(screen.queryByText("Camisa Oxford azul")).not.toBeInTheDocument();
  });

  it("opens GarmentDetailDialog for wishlist item, moves it to wardrobe, and navigates to stylist anchor", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();

    render(
      <GarmentDetailDialog
        garment={GARMENTS[2]}
        members={MEMBERS}
        onClose={onClose}
        onSave={updateGarmentSpy}
        onDelete={deleteGarmentSpy}
      />
    );

    expect(screen.getByDisplayValue("Abrigo lana camel")).toBeInTheDocument();
    expect(screen.getByLabelText(/Precio/i)).toHaveValue("149.95");
    expect(screen.getByRole("link", { name: /Abrir enlace/i })).toHaveAttribute(
      "href",
      "https://shop.example.com/abrigo"
    );

    // Spanish decimal comma in GarmentDetailDialog
    const priceInput = screen.getByLabelText(/Precio/i);
    await user.clear(priceInput);
    await user.type(priceInput, "159,90");

    // Move to wardrobe
    await user.click(screen.getByRole("button", { name: /Ya la tengo/i }));
    expect(updateGarmentSpy).toHaveBeenCalledWith(
      expect.objectContaining({ id: "w1", status: "active", price: 159.9 })
    );

    // Trigger "Crear look con esta prenda"
    await user.click(screen.getByRole("button", { name: /Crear look con esta prenda/i }));
    expect(onClose).toHaveBeenCalled();
    expect(pushSpy).toHaveBeenCalledWith("/stylist?anchor=w1");
  });

  it("preserves GarmentDetailDialog draft when parent passes refreshed copy of same garment", async () => {
    const user = userEvent.setup();
    const { rerender } = render(
      <GarmentDetailDialog
        garment={GARMENTS[0]}
        members={MEMBERS}
        onClose={vi.fn()}
        onSave={updateGarmentSpy}
        onDelete={deleteGarmentSpy}
      />
    );

    const nameInput = screen.getByLabelText("Nombre");
    await user.clear(nameInput);
    await user.type(nameInput, "Camisa editada");

    // Simulate background Realtime refresh of the same garment
    rerender(
      <GarmentDetailDialog
        garment={{ ...GARMENTS[0], notes: "refreshed" }}
        members={MEMBERS}
        onClose={vi.fn()}
        onSave={updateGarmentSpy}
        onDelete={deleteGarmentSpy}
      />
    );

    expect(screen.getByLabelText("Nombre")).toHaveValue("Camisa editada");
  });

  it("adds a wishlist garment with price and purchaseUrl in AddGarmentModal", async () => {
    const user = userEvent.setup();
    contextValue = {
      ...contextValue,
      isAddModalOpen: true,
      addModalInitialStatus: "wishlist",
    };

    render(<AddGarmentModal />);

    const dialog = screen.getByRole("dialog");
    const fileInput = dialog.querySelectorAll('input[type="file"]')[1] as HTMLInputElement;
    const file = new File(["img"], "botas.png", { type: "image/png" });
    await user.upload(fileInput, file);

    await waitFor(() => {
      expect(within(dialog).getByRole("img")).toBeInTheDocument();
    });

    const nameInput = within(dialog).getByLabelText(/Nombre de la prenda/i);
    await user.clear(nameInput);
    await user.type(nameInput, "Botas chelsea");
    await user.type(within(dialog).getByLabelText(/Precio aprox/i), "89,50");
    await user.type(within(dialog).getByLabelText(/Enlace de compra/i), "https://shop.test/botas");

    await user.click(within(dialog).getByRole("button", { name: "Guardar en deseos" }));

    await waitFor(() => {
      expect(addGarmentSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          name: "Botas chelsea",
          status: "wishlist",
          price: 89.5,
          purchaseUrl: "https://shop.test/botas",
        })
      );
    });
    expect(closeAddModalSpy).toHaveBeenCalled();
  });

  it("auto-fills visible brand returned by Gemini AI analysis in AddGarmentModal", async () => {
    const user = userEvent.setup();
    contextValue = {
      ...contextValue,
      isAddModalOpen: true,
      geminiConfigured: true,
      authUser: { id: "u1", email: "franky@test.com" },
    };

    analyzeGarmentSpy.mockResolvedValueOnce({
      data: {
        analysis: {
          name: "Gorra deportiva negra",
          category: "accessories",
          subcategory: "Gorra",
          primaryColor: "Negro",
          primaryColorHex: "#1F1F1F",
          seasons: ["spring", "summer"],
          styles: ["sport"],
          formality: 1,
          material: "Algodón",
          brand: "Nike",
          notes: "Logotipo bordado frontal.",
        },
      },
    });

    render(<AddGarmentModal />);

    const dialog = screen.getByRole("dialog");
    const fileInput = dialog.querySelectorAll('input[type="file"]')[1] as HTMLInputElement;
    const file = new File(["img"], "gorra.png", { type: "image/png" });
    await user.upload(fileInput, file);

    await waitFor(() => {
      expect(within(dialog).getByLabelText(/Marca \(opcional\)/i)).toHaveValue("Nike");
    });

    await user.click(within(dialog).getByRole("button", { name: "Guardar prenda" }));

    await waitFor(() => {
      expect(addGarmentSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          name: "Gorra deportiva negra",
          category: "accessories",
          brand: "Nike",
        })
      );
    });
  });
});

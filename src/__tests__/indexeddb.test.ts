import { beforeEach, describe, expect, it } from "vitest";
import {
  clearDemoGarments,
  deleteGarmentById,
  deleteOutfitById,
  deleteSuitcaseById,
  loadWardrobeState,
  resetToDemoData,
  saveGarment,
  saveOutfit,
  saveSuitcase,
} from "@/lib/storage/indexeddb";
import type { Garment, Outfit, Suitcase } from "@/types/wardrobe";

function deleteDb(): Promise<void> {
  return new Promise((resolve) => {
    const req = indexedDB.deleteDatabase("clothes-assistant-db");
    req.onsuccess = () => resolve();
    req.onerror = () => resolve();
    req.onblocked = () => resolve();
  });
}

describe("IndexedDB local persistence", () => {
  beforeEach(async () => {
    await deleteDb();
  });

  it("seeds demo members and garments on first load", async () => {
    const state = await loadWardrobeState();
    expect(state.members.length).toBe(2);
    expect(state.garments.length).toBe(10);
    expect(state.outfits).toEqual([]);
    expect(state.suitcases).toEqual([]);
  });

  it("persists wishlist garment with price and purchaseUrl, outfits, and suitcases", async () => {
    await loadWardrobeState();

    const wishGarment: Garment = {
      id: "wish-1",
      ownerId: "member-1",
      name: "Gabardina arena",
      category: "outerwear",
      subcategory: "Gabardina",
      primaryColor: "Beige",
      primaryColorHex: "#C7B69B",
      seasons: ["spring", "autumn"],
      styles: ["clásico"],
      formality: 4,
      material: "Algodón",
      imageUrl: "data:image/png;base64,iVBORw0KGgo=",
      bgRemoved: true,
      isFavorite: true,
      status: "wishlist",
      price: 129.9,
      purchaseUrl: "https://shop.example.com/gabardina",
      createdAt: "2026-12-25T10:00:00.000Z",
    };

    const outfit: Outfit = {
      id: "outfit-1",
      ownerId: "member-1",
      createdByMemberId: "member-1",
      name: "Look oficina",
      occasion: "Oficina / Trabajo",
      garmentIds: ["wish-1"],
      isAiGenerated: false,
      isFavorite: false,
      createdAt: "2026-12-25T11:00:00.000Z",
    };

    const suitcase: Suitcase = {
      id: "sc-1",
      ownerId: "member-1",
      name: "Escapada a Lisboa",
      destination: "Lisboa",
      days: 4,
      weather: "Templado (12–22 °C)",
      luggageSize: "cabin",
      activities: "Pasear y una cena",
      garmentIds: ["wish-1"],
      packedGarmentIds: ["wish-1"],
      dayPlans: [
        {
          dayLabel: "Día 1",
          occasion: "Viaje",
          garmentIds: ["wish-1"],
          note: "Capas ligeras",
        },
      ],
      missingItems: ["Paraguas pequeño"],
      packingTips: ["Enrolla camisetas"],
      summary: "Cápsula ligera",
      createdAt: "2026-12-25T12:00:00.000Z",
    };

    await saveGarment(wishGarment);
    await saveOutfit(outfit);
    await saveSuitcase(suitcase);

    const loaded = await loadWardrobeState();
    const loadedWish = loaded.garments.find((g) => g.id === "wish-1");
    expect(loadedWish).toBeDefined();
    expect(loadedWish?.status).toBe("wishlist");
    expect(loadedWish?.price).toBe(129.9);
    expect(loadedWish?.purchaseUrl).toBe("https://shop.example.com/gabardina");

    expect(loaded.outfits.map((o) => o.id)).toEqual(["outfit-1"]);
    expect(loaded.suitcases[0]).toMatchObject({
      id: "sc-1",
      packedGarmentIds: ["wish-1"],
      destination: "Lisboa",
    });

    await deleteGarmentById("wish-1");
    await deleteOutfitById("outfit-1");
    await deleteSuitcaseById("sc-1");

    const afterDelete = await loadWardrobeState();
    expect(afterDelete.garments.find((g) => g.id === "wish-1")).toBeUndefined();
    expect(afterDelete.outfits).toEqual([]);
    expect(afterDelete.suitcases).toEqual([]);
  });

  it("clears demo garments while keeping real garments and resets cleanly", async () => {
    await loadWardrobeState();
    await saveGarment({
      id: "real-1",
      ownerId: "member-1",
      name: "Jersey real",
      category: "tops",
      subcategory: "Jersey",
      primaryColor: "Azul",
      primaryColorHex: "#304868",
      seasons: ["winter"],
      styles: [],
      formality: 3,
      material: "Lana",
      imageUrl: "data:image/png;base64,iVBORw0KGgo=",
      bgRemoved: false,
      isFavorite: false,
      status: "active",
      isDemo: false,
      createdAt: "2026-12-25T10:00:00.000Z",
    });

    const remaining = await clearDemoGarments();
    expect(remaining.map((g) => g.id)).toEqual(["real-1"]);

    const reset = await resetToDemoData();
    expect(reset.garments.length).toBe(10);
  });
});

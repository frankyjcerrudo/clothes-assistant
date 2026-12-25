import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Garment, Outfit, Suitcase } from "@/types/wardrobe";

const mocks = vi.hoisted(() => {
  return {
    tableData: {} as Record<string, unknown[]>,
    upsertSpy: vi.fn(),
    deleteEqSpy: vi.fn(),
    uploadSpy: vi.fn(),
    removeSpy: vi.fn(),
    createSignedUrlsSpy: vi.fn(),
  };
});

vi.mock("@/lib/supabase/client", () => {
  return {
    getSupabaseBrowserClient: () => ({
      from: (table: string) => ({
        select: () => ({
          eq: () => ({
            order: () =>
              Promise.resolve({
                data: mocks.tableData[table] ?? [],
                error: null,
              }),
          }),
        }),
        upsert: (payload: unknown) => {
          mocks.upsertSpy(table, payload);
          return Promise.resolve({ error: null });
        },
        delete: () => ({
          eq: (col: string, val: string) => {
            mocks.deleteEqSpy(table, col, val);
            return Promise.resolve({ error: null });
          },
        }),
      }),
      storage: {
        from: () => ({
          upload: (path: string, blob: Blob, opts: unknown) => {
            mocks.uploadSpy(path, blob, opts);
            return Promise.resolve({ error: null });
          },
          createSignedUrls: (paths: string[]) => {
            mocks.createSignedUrlsSpy(paths);
            return Promise.resolve({
              data: paths.map((p) => ({
                path: p,
                signedUrl: `https://signed.local/${p}`,
              })),
              error: null,
            });
          },
          remove: (paths: string[]) => {
            mocks.removeSpy(paths);
            return Promise.resolve({ error: null });
          },
        }),
      },
    }),
  };
});

import {
  deleteCloudSuitcase,
  loadCloudWardrobe,
  saveCloudGarment,
  saveCloudOutfit,
  saveCloudSuitcase,
} from "@/lib/storage/supabase-repo";

describe("supabase-repo persistence", () => {
  beforeEach(() => {
    mocks.tableData = {};
    mocks.upsertSpy.mockReset();
    mocks.deleteEqSpy.mockReset();
    mocks.uploadSpy.mockReset();
    mocks.removeSpy.mockReset();
    mocks.createSignedUrlsSpy.mockReset();
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        blob: () => Promise.resolve(new Blob(["img"], { type: "image/png" })),
      })
    );
  });

  it("maps wishlist garments (is_wishlist, price, purchase_url) and suitcases in loadCloudWardrobe", async () => {
    mocks.tableData = {
      wardrobe_members: [
        {
          id: "m1",
          household_id: "hh1",
          user_id: "u1",
          name: "Franky",
          tone: "sage",
          style_notes: "",
          try_on_photo_path: null,
          created_at: "2026-01-01T00:00:00Z",
        },
      ],
      garments: [
        {
          id: "g1",
          household_id: "hh1",
          owner_id: "m1",
          name: "Abrigo deseado",
          category: "outerwear",
          subcategory: "Abrigo",
          primary_color: "Camel",
          primary_color_hex: "#A88255",
          seasons: ["winter"],
          styles: ["minimal"],
          formality: 4,
          material: "Lana",
          brand: "COS",
          notes: null,
          image_path: "hh1/garments/g1.png",
          original_image_path: "hh1/garments/g1-orig.png",
          bg_removed: true,
          studio_enhanced: true,
          is_wishlist: true,
          purchase_url: "https://cos.com/coat",
          price: "199.50",
          is_favorite: false,
          status: "active",
          created_at: "2026-01-01T00:00:00Z",
        },
      ],
      outfits: [],
      suitcases: [
        {
          id: "sc1",
          household_id: "hh1",
          owner_id: "m1",
          name: "Roma",
          destination: "Roma",
          days: 5,
          weather: "Templado",
          luggage_size: "cabin",
          activities: "Turismo",
          garment_ids: ["g1"],
          packed_garment_ids: ["g1"],
          day_plans: [
            {
              dayLabel: "Día 1",
              occasion: "Turismo",
              garmentIds: ["g1"],
              note: "Cómodo",
            },
          ],
          missing_items: ["Cargador"],
          packing_tips: ["Llevar capas"],
          summary: "Maleta equilibrada",
          created_at: "2026-01-02T00:00:00Z",
        },
      ],
    };

    const result = await loadCloudWardrobe("hh1");
    expect(result.garments[0].status).toBe("wishlist");
    expect(result.garments[0].price).toBe(199.5);
    expect(result.garments[0].purchaseUrl).toBe("https://cos.com/coat");
    expect(result.suitcases).toHaveLength(1);
    expect(result.suitcases[0].packedGarmentIds).toEqual(["g1"]);
  });

  it("saves wishlist garment with timestamped upload, cleans up stale path, and preserves original", async () => {
    const garment: Garment = {
      id: "g1",
      ownerId: "m1",
      name: "Camisa lino",
      category: "tops",
      subcategory: "Camisa",
      primaryColor: "Blanco",
      primaryColorHex: "#FFFFFF",
      seasons: ["summer"],
      styles: [],
      formality: 3,
      material: "Lino",
      imageUrl: "data:image/png;base64,AAAA",
      imageStoragePath: "hh1/garments/g1-old.png",
      originalImageUrl: "https://signed.local/hh1/garments/g1-orig.png",
      originalStoragePath: "hh1/garments/g1-orig.png",
      bgRemoved: true,
      studioEnhanced: true,
      isFavorite: false,
      status: "wishlist",
      price: 59.95,
      purchaseUrl: "javascript:alert(1)",
      createdAt: "2026-01-01T00:00:00Z",
    };

    const saved = await saveCloudGarment("hh1", garment);
    expect(saved.imageStoragePath).toMatch(/^hh1\/garments\/g1-\d+\.png$/);
    expect(saved.originalStoragePath).toBe("hh1/garments/g1-orig.png");
    expect(mocks.removeSpy).toHaveBeenCalledWith(["hh1/garments/g1-old.png"]);

    const [, payload] = mocks.upsertSpy.mock.calls[0] as [
      string,
      Record<string, unknown>,
    ];
    expect(payload.status).toBe("active");
    expect(payload.is_wishlist).toBe(true);
    expect(payload.price).toBe(59.95);
    expect(payload.purchase_url).toBeNull();
  });

  it("clears old outfit preview from storage when reverting to collage", async () => {
    const outfit: Outfit = {
      id: "o1",
      ownerId: "m1",
      createdByMemberId: "m1",
      name: "Cena",
      occasion: "Cena / Cita",
      garmentIds: ["g1"],
      previewImageUrl: undefined,
      previewStoragePath: "hh1/outfits/o1-old.png",
      isAiGenerated: true,
      isFavorite: false,
      createdAt: "2026-01-01T00:00:00Z",
    };

    const saved = await saveCloudOutfit("hh1", outfit);
    expect(saved.previewStoragePath).toBeUndefined();
    expect(mocks.removeSpy).toHaveBeenCalledWith(["hh1/outfits/o1-old.png"]);
  });

  it("saves and deletes suitcases in Supabase", async () => {
    const suitcase: Suitcase = {
      id: "sc1",
      ownerId: "m1",
      name: "París",
      destination: "París",
      days: 3,
      weather: "Frío",
      luggageSize: "backpack",
      activities: "Museos",
      garmentIds: ["g1"],
      packedGarmentIds: [],
      dayPlans: [],
      missingItems: [],
      packingTips: [],
      summary: "Compacta",
      createdAt: "2026-01-01T00:00:00Z",
    };

    await saveCloudSuitcase("hh1", suitcase);
    expect(mocks.upsertSpy).toHaveBeenCalledWith(
      "suitcases",
      expect.objectContaining({ id: "sc1", household_id: "hh1", days: 3 })
    );

    await deleteCloudSuitcase("sc1");
    expect(mocks.deleteEqSpy).toHaveBeenCalledWith("suitcases", "id", "sc1");
  });
});

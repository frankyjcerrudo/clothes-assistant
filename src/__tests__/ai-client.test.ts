import { beforeEach, describe, expect, it, vi } from "vitest";

const invokeSpy = vi.fn();

vi.mock("@/lib/supabase/client", () => ({
  isSupabaseConfigured: () => true,
  getSupabaseBrowserClient: () => ({
    functions: {
      invoke: invokeSpy,
    },
  }),
}));

import {
  analyzeGarmentWithAi,
  checkAiHealth,
  generateOutfitVisualWithAi,
  generateStudioGarmentPhoto,
  packSuitcaseWithAi,
  recommendOutfitsWithAi,
} from "@/lib/ai/client";

describe("AI client wrappers", () => {
  beforeEach(() => {
    invokeSpy.mockReset();
  });

  it("passes anchorGarmentId to recommend-outfits", async () => {
    invokeSpy.mockResolvedValueOnce({
      data: { recommendations: [], trendSources: [], groundedWithSearch: true },
      error: null,
    });

    await recommendOutfitsWithAi({
      memberName: "Franky",
      occasion: "Cena / Cita",
      weather: "Templado",
      includeTrends: true,
      anchorGarmentId: "g-anchor",
      garments: [
        { id: "g-anchor", name: "Blazer", category: "Abrigos" },
        { id: "g-2", name: "Vaquero", category: "Parte de abajo" },
      ],
    });

    expect(invokeSpy).toHaveBeenCalledWith("clothes-ai", {
      body: expect.objectContaining({
        action: "recommend-outfits",
        anchorGarmentId: "g-anchor",
      }),
    });
  });

  it("invokes pack-suitcase with trip constraints", async () => {
    invokeSpy.mockResolvedValueOnce({
      data: {
        plan: {
          title: "Maleta Lisboa",
          summary: "Ligera",
          garmentIds: ["g1", "g2"],
          dayPlans: [],
          missingItems: [],
          packingTips: [],
        },
      },
      error: null,
    });

    const res = await packSuitcaseWithAi({
      memberName: "Aroa",
      destination: "Lisboa",
      days: 4,
      weather: "Templado",
      luggageSize: "cabin",
      activities: "Caminar y cena",
      garments: [
        { id: "g1", name: "Gabardina", category: "Abrigos" },
        { id: "g2", name: "Pantalón", category: "Parte de abajo" },
      ],
    });

    expect(res.data?.plan.title).toBe("Maleta Lisboa");
    expect(invokeSpy).toHaveBeenCalledWith("clothes-ai", {
      body: expect.objectContaining({
        action: "pack-suitcase",
        destination: "Lisboa",
        days: 4,
        luggageSize: "cabin",
      }),
    });
  });

  it("extracts missingApiKey and requiresAuth from Edge Function error context", async () => {
    invokeSpy.mockResolvedValueOnce({
      data: null,
      error: {
        message: "Edge Function error",
        context: {
          json: async () => ({
            error: "Falta GEMINI_API_KEY",
            missingApiKey: true,
            requiresAuth: false,
          }),
        },
      },
    });

    const res = await analyzeGarmentWithAi("data:image/png;base64,AAA");
    expect(res.error).toBe("Falta GEMINI_API_KEY");
    expect(res.missingApiKey).toBe(true);
    expect(res.requiresAuth).toBe(false);
  });

  it("checks health, studio photo, and visual try-on actions", async () => {
    invokeSpy
      .mockResolvedValueOnce({
        data: { ok: true, geminiConfigured: true, authenticated: true },
        error: null,
      })
      .mockResolvedValueOnce({
        data: { imageDataUrl: "data:image/png;base64,STUDIO" },
        error: null,
      })
      .mockResolvedValueOnce({
        data: { imageDataUrl: "data:image/png;base64,FLATLAY" },
        error: null,
      });

    const health = await checkAiHealth();
    expect(health).toEqual({ geminiConfigured: true, authenticated: true });

    const studio = await generateStudioGarmentPhoto(
      "data:image/png;base64,RAW",
      "Camisa"
    );
    expect(studio.data?.imageDataUrl).toBe("data:image/png;base64,STUDIO");

    const visual = await generateOutfitVisualWithAi({
      mode: "flatlay",
      memberName: "Franky",
      garments: [
        { name: "Camisa", category: "Parte de arriba", imageDataUrl: "data:image/png;base64,A" },
      ],
    });
    expect(visual.data?.imageDataUrl).toBe("data:image/png;base64,FLATLAY");
  });
});

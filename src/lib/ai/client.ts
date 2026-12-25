"use client";

import type {
  GarmentAnalysis,
  LuggageSize,
  OutfitRecommendation,
  SuitcasePlanResult,
  TrendSource,
} from "@/types/wardrobe";
import {
  getSupabaseBrowserClient,
  isSupabaseConfigured,
} from "@/lib/supabase/client";

export interface AiCallResult<T> {
  data?: T;
  error?: string;
  missingApiKey?: boolean;
  requiresAuth?: boolean;
}

async function invokeClothesAi<T>(
  body: Record<string, unknown>
): Promise<AiCallResult<T>> {
  if (!isSupabaseConfigured()) {
    return {
      error: "Supabase no está configurado en esta instalación.",
    };
  }

  try {
    const supabase = getSupabaseBrowserClient();
    const { data, error } = await supabase.functions.invoke<T>("clothes-ai", {
      body,
    });

    if (error) {
      let message = error.message || "Error llamando al servicio de IA.";
      let missingApiKey = false;
      let requiresAuth = false;

      const maybeCtx = (error as { context?: Response }).context;
      if (maybeCtx && typeof maybeCtx.json === "function") {
        try {
          const payload = (await maybeCtx.json()) as {
            error?: string;
            missingApiKey?: boolean;
            requiresAuth?: boolean;
          };
          if (payload.error) message = payload.error;
          missingApiKey = Boolean(payload.missingApiKey);
          requiresAuth = Boolean(payload.requiresAuth);
        } catch {
          // Keep default error message
        }
      }

      return { error: message, missingApiKey, requiresAuth };
    }

    return { data: data ?? undefined };
  } catch (err) {
    return {
      error:
        err instanceof Error
          ? err.message
          : "No se pudo conectar con Supabase Edge Functions.",
    };
  }
}

export async function checkAiHealth(): Promise<{
  geminiConfigured: boolean;
  authenticated: boolean;
}> {
  const res = await invokeClothesAi<{
    ok: boolean;
    geminiConfigured: boolean;
    authenticated: boolean;
  }>({ action: "health" });

  if (!res.data) {
    return { geminiConfigured: false, authenticated: false };
  }

  return {
    geminiConfigured: Boolean(res.data.geminiConfigured),
    authenticated: Boolean(res.data.authenticated),
  };
}

export async function analyzeGarmentWithAi(
  imageDataUrl: string
): Promise<AiCallResult<{ analysis: GarmentAnalysis }>> {
  return invokeClothesAi<{ analysis: GarmentAnalysis }>({
    action: "analyze-garment",
    imageDataUrl,
  });
}

export interface RecommendOutfitsPayload {
  memberName: string;
  memberStyleNotes?: string;
  occasion: string;
  weather: string;
  temperatureC?: number;
  customPrompt?: string;
  includeTrends: boolean;
  anchorGarmentId?: string;
  garments: Array<{
    id: string;
    name: string;
    category: string;
    subcategory?: string;
    primaryColor?: string;
    seasons?: string[];
    material?: string;
    styles?: string[];
    notes?: string;
  }>;
}

export interface PackSuitcasePayload {
  memberName: string;
  memberStyleNotes?: string;
  destination: string;
  days: number;
  weather: string;
  luggageSize: LuggageSize;
  activities?: string;
  garments: Array<{
    id: string;
    name: string;
    category: string;
    subcategory?: string;
    primaryColor?: string;
    seasons?: string[];
    material?: string;
    styles?: string[];
    notes?: string;
  }>;
}

export async function packSuitcaseWithAi(
  payload: PackSuitcasePayload
): Promise<AiCallResult<{ plan: SuitcasePlanResult }>> {
  return invokeClothesAi<{ plan: SuitcasePlanResult }>({
    action: "pack-suitcase",
    ...payload,
  });
}

export async function recommendOutfitsWithAi(
  payload: RecommendOutfitsPayload
): Promise<
  AiCallResult<{
    recommendations: OutfitRecommendation[];
    trendSources: TrendSource[];
    groundedWithSearch: boolean;
  }>
> {
  return invokeClothesAi({
    action: "recommend-outfits",
    ...payload,
  });
}

export interface GenerateVisualPayload {
  mode: "flatlay" | "tryon";
  memberName: string;
  occasion?: string;
  garments: Array<{
    name: string;
    category: string;
    imageDataUrl: string;
  }>;
  personPhotoDataUrl?: string;
}

export async function generateOutfitVisualWithAi(
  payload: GenerateVisualPayload
): Promise<AiCallResult<{ imageDataUrl: string }>> {
  return invokeClothesAi<{ imageDataUrl: string }>({
    action: "try-on",
    ...payload,
  });
}

export async function generateStudioGarmentPhoto(
  imageDataUrl: string,
  garmentHint?: string
): Promise<AiCallResult<{ imageDataUrl: string }>> {
  return invokeClothesAi<{ imageDataUrl: string }>({
    action: "studio-photo",
    imageDataUrl,
    garmentHint,
  });
}

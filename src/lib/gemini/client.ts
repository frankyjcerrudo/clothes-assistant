import { GoogleGenAI } from "@google/genai";
import type { TrendSource } from "@/types/wardrobe";

export const GEMINI_TEXT_VISION_MODEL = "gemini-helium";
export const GEMINI_IMAGE_MODEL = "gemini-nano-banana-2.1";

export function isGeminiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY?.trim());
}

export function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY no está configurada en el servidor.");
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      timeout: 120_000,
    },
  });
}

export function parseDataUrl(dataUrl: string): {
  mimeType: "image/png" | "image/jpeg" | "image/webp";
  data: string;
} {
  const match = /^data:(image\/(?:png|jpeg|jpg|webp));base64,(.+)$/i.exec(
    dataUrl.trim()
  );
  if (!match) {
    throw new Error("Formato de imagen inválido. Usa PNG, JPEG o WebP.");
  }
  const rawMime = match[1].toLowerCase();
  const mimeType =
    rawMime === "image/jpg" || rawMime === "image/jpeg"
      ? "image/jpeg"
      : rawMime === "image/webp"
        ? "image/webp"
        : "image/png";

  return {
    mimeType,
    data: match[2],
  };
}

export function extractJsonFromText<T>(rawText: string): T {
  const trimmed = rawText.trim();
  if (!trimmed) {
    throw new Error("Gemini devolvió una respuesta vacía.");
  }

  // Direct JSON
  try {
    return JSON.parse(trimmed) as T;
  } catch {
    // Continue to fenced / embedded extraction
  }

  const fenceMatch = /```(?:json)?\s*([\s\S]*?)```/i.exec(trimmed);
  if (fenceMatch?.[1]) {
    try {
      return JSON.parse(fenceMatch[1].trim()) as T;
    } catch {
      // Continue
    }
  }

  const firstBrace = trimmed.indexOf("{");
  const lastBrace = trimmed.lastIndexOf("}");
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return JSON.parse(trimmed.slice(firstBrace, lastBrace + 1)) as T;
  }

  throw new Error("No se pudo interpretar el JSON devuelto por Gemini.");
}

export function extractOutputImage(interaction: {
  output_image?: { data?: string; mime_type?: string } | null;
  steps?: Array<{
    type?: string;
    content?: Array<{ type?: string; data?: string; mime_type?: string }>;
  }>;
}): { data: string; mimeType: string } | null {
  if (interaction.output_image?.data) {
    return {
      data: interaction.output_image.data,
      mimeType: interaction.output_image.mime_type || "image/png",
    };
  }

  const steps = interaction.steps ?? [];
  for (let i = steps.length - 1; i >= 0; i--) {
    const step = steps[i];
    if (step?.type !== "model_output") continue;
    const content = step.content ?? [];
    for (let j = content.length - 1; j >= 0; j--) {
      const item = content[j];
      if (item?.type === "image" && item.data) {
        return {
          data: item.data,
          mimeType: item.mime_type || "image/png",
        };
      }
    }
  }

  return null;
}

export function extractTrendSources(interaction: unknown): TrendSource[] {
  const seen = new Set<string>();
  const sources: TrendSource[] = [];

  const pushSource = (url: unknown, title: unknown) => {
    if (typeof url !== "string" || !url.startsWith("http")) return;
    if (seen.has(url)) return;
    seen.add(url);
    let label = typeof title === "string" && title.trim() ? title.trim() : "";
    if (!label) {
      try {
        label = new URL(url).hostname.replace(/^www\./, "");
      } catch {
        label = "Fuente web";
      }
    }
    sources.push({ title: label, url });
  };

  const steps =
    interaction &&
    typeof interaction === "object" &&
    "steps" in interaction &&
    Array.isArray((interaction as { steps?: unknown }).steps)
      ? ((interaction as { steps: unknown[] }).steps ?? [])
      : [];

  for (const step of steps) {
    if (!step || typeof step !== "object") continue;
    const record = step as Record<string, unknown>;

    if (record.type === "model_output" && Array.isArray(record.content)) {
      for (const item of record.content) {
        if (!item || typeof item !== "object") continue;
        const annotations = (item as Record<string, unknown>).annotations;
        if (!Array.isArray(annotations)) continue;
        for (const ann of annotations) {
          if (!ann || typeof ann !== "object") continue;
          const a = ann as Record<string, unknown>;
          if (a.type === "url_citation" || a.url || a.source) {
            pushSource(a.url ?? a.source, a.title);
          }
        }
      }
    }

    if (record.type === "google_search_result" && Array.isArray(record.result)) {
      for (const entry of record.result) {
        if (!entry || typeof entry !== "object") continue;
        const e = entry as Record<string, unknown>;
        pushSource(e.url ?? e.link, e.title);
      }
    }
  }

  return sources.slice(0, 6);
}

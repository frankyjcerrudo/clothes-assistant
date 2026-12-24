import { NextResponse } from "next/server";
import { z } from "zod";
import {
  GEMINI_TEXT_VISION_MODEL,
  extractJsonFromText,
  extractTrendSources,
  getGeminiClient,
  isGeminiConfigured,
} from "@/lib/gemini/client";
import type { OutfitRecommendation } from "@/types/wardrobe";

const GarmentInputSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  category: z.string().min(1),
  subcategory: z.string().optional(),
  primaryColor: z.string().optional(),
  seasons: z.array(z.string()).optional(),
  material: z.string().optional(),
  styles: z.array(z.string()).optional(),
  notes: z.string().optional(),
});

const RequestSchema = z.object({
  memberName: z.string().min(1),
  memberStyleNotes: z.string().optional(),
  occasion: z.string().min(1),
  weather: z.string().min(1),
  temperatureC: z.number().optional(),
  customPrompt: z.string().optional(),
  includeTrends: z.boolean().default(true),
  garments: z.array(GarmentInputSchema).min(2),
});

const RecommendationSchema = z.object({
  title: z.string().min(1),
  vibe: z.string().catch("Editorial"),
  garmentIds: z.array(z.string()).min(1),
  whyItWorks: z.string().min(1),
  trendConnection: z.string().catch(""),
  stylingTips: z.array(z.string()).catch([]),
});

const ResponseSchema = z.object({
  outfits: z.array(RecommendationSchema).min(1).max(4),
});

const OUTFITS_JSON_SCHEMA = {
  type: "object",
  properties: {
    outfits: {
      type: "array",
      minItems: 3,
      maxItems: 3,
      items: {
        type: "object",
        properties: {
          title: {
            type: "string",
            description: "Título corto y evocador en español para el look.",
          },
          vibe: {
            type: "string",
            description: "Estilo corto (ej. 'Minimalista urbano', 'Sastrería relajada').",
          },
          garmentIds: {
            type: "array",
            items: { type: "string" },
            description: "Lista de IDs EXACTOS de las prendas del catálogo proporcionado.",
          },
          whyItWorks: {
            type: "string",
            description: "Explicación clara de por qué funcionan juntos los colores, tejidos y siluetas.",
          },
          trendConnection: {
            type: "string",
            description: "Cómo conecta este conjunto con las tendencias actuales de moda.",
          },
          stylingTips: {
            type: "array",
            items: { type: "string" },
            description: "2 o 3 consejos concretos de estilismo (ej. remangar camisa, meter por dentro, etc.).",
          },
        },
        required: [
          "title",
          "vibe",
          "garmentIds",
          "whyItWorks",
          "trendConnection",
          "stylingTips",
        ],
      },
    },
  },
  required: ["outfits"],
};

export async function POST(req: Request) {
  if (!isGeminiConfigured()) {
    return NextResponse.json(
      {
        error:
          "Falta configurar GEMINI_API_KEY en c:/Repos/clothes-assistant/.env.local para usar el estilista IA.",
        missingApiKey: true,
      },
      { status: 503 }
    );
  }

  try {
    const body = RequestSchema.parse(await req.json());
    const validIds = new Set(body.garments.map((g) => g.id));
    const ai = getGeminiClient();

    const today = new Date().toLocaleDateString("es-ES", {
      month: "long",
      year: "numeric",
    });

    const catalogText = body.garments
      .map((g) =>
        [
          `- id: "${g.id}"`,
          `nombre: "${g.name}"`,
          `categoría: ${g.category}${g.subcategory ? ` (${g.subcategory})` : ""}`,
          g.primaryColor ? `color: ${g.primaryColor}` : null,
          g.material ? `material: ${g.material}` : null,
          g.seasons?.length ? `temporadas: ${g.seasons.join(", ")}` : null,
          g.styles?.length ? `estilos: ${g.styles.join(", ")}` : null,
          g.notes ? `notas: "${g.notes}"` : null,
        ]
          .filter(Boolean)
          .join(" | ")
      )
      .join("\n");

    const promptLines = [
      `Eres un estilista personal editorial. Estamos en ${today}.`,
      `Crea exactamente 3 propuestas distintas de outfit en español para ${body.memberName}.`,
      body.memberStyleNotes
        ? `Preferencias de estilo de ${body.memberName}: ${body.memberStyleNotes}`
        : null,
      `Ocasión: ${body.occasion}.`,
      `Clima: ${body.weather}${typeof body.temperatureC === "number" ? ` (${Math.round(body.temperatureC)} °C)` : ""}.`,
      body.customPrompt?.trim()
        ? `Petición adicional del usuario: ${body.customPrompt.trim()}.`
        : null,
      body.includeTrends
        ? "Busca tendencias actuales de moda de esta temporada para justificar las combinaciones (colores, capas, proporciones)."
        : "Básate en reglas clásicas y contemporáneas de combinación de color y textura.",
      "REGLA CRÍTICA: en 'garmentIds' SOLO puedes usar IDs exactos de la lista siguiente. No inventes prendas.",
      "Catálogo disponible:",
      catalogText,
    ].filter(Boolean);

    const prompt = promptLines.join("\n");

    let interaction;
    let groundedWithSearch = false;

    try {
      interaction = await ai.interactions.create({
        model: GEMINI_TEXT_VISION_MODEL,
        input: prompt,
        ...(body.includeTrends ? { tools: [{ type: "google_search" as const }] } : {}),
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: OUTFITS_JSON_SCHEMA,
        },
      });
      groundedWithSearch = body.includeTrends;
    } catch {
      // Fallback: if tools + structured output combination is rejected, retry with google_search + JSON in text
      interaction = await ai.interactions.create({
        model: GEMINI_TEXT_VISION_MODEL,
        input: `${prompt}\n\nResponde ÚNICAMENTE con un objeto JSON válido que tenga la clave "outfits" (array de 3 objetos con: title, vibe, garmentIds, whyItWorks, trendConnection, stylingTips).`,
        ...(body.includeTrends ? { tools: [{ type: "google_search" as const }] } : {}),
      });
      groundedWithSearch = body.includeTrends;
    }

    const rawText = interaction.output_text ?? "";
    const parsed = ResponseSchema.parse(extractJsonFromText(rawText));

    const sanitized: OutfitRecommendation[] = parsed.outfits
      .map((outfit) => ({
        ...outfit,
        garmentIds: Array.from(
          new Set(outfit.garmentIds.filter((id) => validIds.has(id)))
        ),
      }))
      .filter((outfit) => outfit.garmentIds.length > 0);

    if (sanitized.length === 0) {
      return NextResponse.json(
        {
          error:
            "Gemini no pudo seleccionar prendas válidas del armario. Añade más prendas e inténtalo de nuevo.",
        },
        { status: 422 }
      );
    }

    const trendSources = extractTrendSources(interaction);

    return NextResponse.json({
      recommendations: sanitized,
      trendSources,
      groundedWithSearch,
    });
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : "Error inesperado al generar recomendaciones.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

import { NextResponse } from "next/server";
import { z } from "zod";
import {
  GEMINI_TEXT_VISION_MODEL,
  extractJsonFromText,
  getGeminiClient,
  isGeminiConfigured,
  parseDataUrl,
} from "@/lib/gemini/client";

const RequestSchema = z.object({
  imageDataUrl: z.string().min(32),
});

const AnalysisSchema = z.object({
  name: z.string().min(1),
  category: z.enum([
    "tops",
    "bottoms",
    "full_body",
    "outerwear",
    "shoes",
    "accessories",
  ]),
  subcategory: z.string().min(1),
  primaryColor: z.string().min(1),
  primaryColorHex: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .catch("#8A857C"),
  seasons: z
    .array(z.enum(["spring", "summer", "autumn", "winter"]))
    .min(1)
    .catch(["spring", "autumn"]),
  styles: z.array(z.string()).catch([]),
  formality: z.number().min(1).max(5).catch(3),
  material: z.string().catch("Sin especificar"),
  notes: z.string().catch(""),
});

const ANALYSIS_JSON_SCHEMA = {
  type: "object",
  properties: {
    name: {
      type: "string",
      description:
        "Nombre breve y natural en español de la prenda, ej. 'Camisa Oxford azul celeste'.",
    },
    category: {
      type: "string",
      enum: ["tops", "bottoms", "full_body", "outerwear", "shoes", "accessories"],
    },
    subcategory: {
      type: "string",
      description: "Subcategoría en español: Camisa, Jersey, Vaquero, Vestido midi, Zapatillas, Bolso, etc.",
    },
    primaryColor: {
      type: "string",
      description: "Color principal en español, ej. 'Azul marino', 'Beige piedra'.",
    },
    primaryColorHex: {
      type: "string",
      description: "Código HEX exacto de 7 caracteres del color principal, ej. '#233042'.",
    },
    seasons: {
      type: "array",
      items: {
        type: "string",
        enum: ["spring", "summer", "autumn", "winter"],
      },
      description: "Estaciones adecuadas para esta prenda.",
    },
    styles: {
      type: "array",
      items: { type: "string" },
      description: "Entre 2 y 4 etiquetas de estilo en español (Casual, Minimalista, Oficina, Elegante, Urbano, etc.).",
    },
    formality: {
      type: "number",
      description: "Nivel de formalidad del 1 (muy informal) al 5 (etiqueta).",
    },
    material: {
      type: "string",
      description: "Tejido o material aparente en español, ej. 'Algodón', 'Lana merino', 'Denim', 'Piel'.",
    },
    notes: {
      type: "string",
      description: "Nota corta en español con el corte y una sugerencia práctica de cómo combinarla.",
    },
  },
  required: [
    "name",
    "category",
    "subcategory",
    "primaryColor",
    "primaryColorHex",
    "seasons",
    "styles",
    "formality",
    "material",
    "notes",
  ],
};

export async function POST(req: Request) {
  if (!isGeminiConfigured()) {
    return NextResponse.json(
      {
        error:
          "Falta configurar GEMINI_API_KEY en c:/Repos/clothes-assistant/.env.local para analizar prendas con IA.",
        missingApiKey: true,
      },
      { status: 503 }
    );
  }

  try {
    const body = RequestSchema.parse(await req.json());
    const { mimeType, data } = parseDataUrl(body.imageDataUrl);
    const ai = getGeminiClient();

    const prompt = [
      "Analiza la prenda de ropa principal de esta imagen y cataloga sus atributos en español natural.",
      "Elige exactamente una categoría de: tops (parte de arriba), bottoms (parte de abajo), full_body (vestido/mono), outerwear (abrigos/chaquetas/blazers), shoes (calzado) o accessories (bolsos, cinturones, bufandas, gafas, etc.).",
      "Sé preciso con el color dominante (nombre en español y HEX) y con el tejido aparente.",
    ].join(" ");

    const interaction = await ai.interactions.create({
      model: GEMINI_TEXT_VISION_MODEL,
      input: [
        { type: "text", text: prompt },
        { type: "image", data, mime_type: mimeType },
      ],
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: ANALYSIS_JSON_SCHEMA,
      },
    });

    const rawText = interaction.output_text ?? "";
    const parsed = AnalysisSchema.parse(extractJsonFromText(rawText));

    return NextResponse.json({ analysis: parsed });
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : "Error inesperado al analizar la prenda.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

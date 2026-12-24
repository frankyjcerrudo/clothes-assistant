import { NextResponse } from "next/server";
import { z } from "zod";
import {
  GEMINI_IMAGE_MODEL,
  extractOutputImage,
  getGeminiClient,
  isGeminiConfigured,
  parseDataUrl,
} from "@/lib/gemini/client";

const GarmentRefSchema = z.object({
  name: z.string().min(1),
  category: z.string().min(1),
  imageDataUrl: z.string().min(32),
});

const RequestSchema = z.object({
  mode: z.enum(["flatlay", "tryon"]),
  memberName: z.string().min(1),
  occasion: z.string().optional(),
  garments: z.array(GarmentRefSchema).min(1).max(8),
  personPhotoDataUrl: z.string().optional(),
});

export async function POST(req: Request) {
  if (!isGeminiConfigured()) {
    return NextResponse.json(
      {
        error:
          "Falta configurar GEMINI_API_KEY en c:/Repos/clothes-assistant/.env.local para generar vistas con IA.",
        missingApiKey: true,
      },
      { status: 503 }
    );
  }

  try {
    const body = RequestSchema.parse(await req.json());
    if (body.mode === "tryon" && !body.personPhotoDataUrl) {
      return NextResponse.json(
        {
          error:
            "Sube primero una foto de cuerpo entero en Ajustes para usar el probador virtual.",
        },
        { status: 400 }
      );
    }

    const ai = getGeminiClient();

    const inputParts: Array<
      | { type: "text"; text: string }
      | { type: "image"; data: string; mime_type: "image/png" | "image/jpeg" | "image/webp" }
    > = [];

    for (const garment of body.garments) {
      const parsed = parseDataUrl(garment.imageDataUrl);
      inputParts.push({
        type: "image",
        data: parsed.data,
        mime_type: parsed.mimeType,
      });
    }

    const garmentListText = body.garments
      .map((g, idx) => `${idx + 1}. ${g.name} (${g.category})`)
      .join(", ");

    if (body.mode === "tryon" && body.personPhotoDataUrl) {
      const person = parseDataUrl(body.personPhotoDataUrl);
      inputParts.push({
        type: "image",
        data: person.data,
        mime_type: person.mimeType,
      });

      const prompt = [
        `Genera una fotografía editorial de moda realista, de cuerpo entero, en formato vertical 3:4.`,
        `La persona de la ÚLTIMA imagen de referencia (${body.memberName}) debe llevar puestas exactamente las prendas de las primeras ${body.garments.length} imágenes: ${garmentListText}.`,
        "Mantén fielmente el rostro, el peinado, las proporciones corporales, los colores, tejidos y cortes exactos de cada prenda.",
        body.occasion ? `Contexto sutil acorde a la ocasión: ${body.occasion}.` : null,
        "Fondo neutro arquitectónico cálido, luz natural suave, sin texto ni marcas de agua.",
      ]
        .filter(Boolean)
        .join(" ");

      inputParts.push({ type: "text", text: prompt });
    } else {
      const prompt = [
        "Crea una fotografía editorial de tipo flat-lay (lookbook cenital minimalista) en formato vertical 3:4.",
        `Organiza de forma equilibrada y estilosa exactamente estas ${body.garments.length} prendas de las imágenes de referencia: ${garmentListText}.`,
        "Superficie lisa en tono alabastro cálido (#F1EFEA), sombras naturales muy suaves, iluminación de estudio limpia.",
        "Respeta fielmente los colores, texturas, estampados y proporciones de cada prenda. No añadas prendas inventadas, personas, texto ni marcas de agua.",
      ].join(" ");

      inputParts.push({ type: "text", text: prompt });
    }

    const interaction = await ai.interactions.create({
      model: GEMINI_IMAGE_MODEL,
      input: inputParts,
      response_modalities: ["image"],
      response_format: {
        type: "image",
        aspect_ratio: "3:4",
        image_size: "1K",
      },
    });

    const image = extractOutputImage(interaction);
    if (!image) {
      return NextResponse.json(
        {
          error:
            "El modelo no devolvió una imagen. Inténtalo de nuevo en unos segundos.",
        },
        { status: 502 }
      );
    }

    return NextResponse.json({
      imageDataUrl: `data:${image.mimeType};base64,${image.data}`,
    });
  } catch (err) {
    const rawMessage =
      err instanceof Error
        ? err.message
        : "Error inesperado al generar la imagen con IA.";
    const isBillingOrQuota = /billing|quota|paid|403|429/i.test(rawMessage);
    return NextResponse.json(
      {
        error: isBillingOrQuota
          ? `Error de facturación o cuota en Google AI Studio para generación de imagen: ${rawMessage}`
          : rawMessage,
      },
      { status: isBillingOrQuota ? 402 : 500 }
    );
  }
}

import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const GEMINI_TEXT_VISION_MODEL = "gemini-helium";
const GEMINI_IMAGE_MODEL = "gemini-nano-banana-2.1";
const GEMINI_INTERACTIONS_URL =
  "https://generativelanguage.googleapis.com/v1beta/interactions";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...CORS_HEADERS,
      "Content-Type": "application/json",
    },
  });
}

async function verifyAuthenticatedUser(req: Request): Promise<string | null> {
  const authHeader = req.headers.get("Authorization");
  if (!authHeader?.toLowerCase().startsWith("bearer ")) {
    return null;
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL")?.trim();
  const supabaseAnonKey =
    Deno.env.get("SUPABASE_ANON_KEY")?.trim() ||
    req.headers.get("apikey")?.trim();

  if (!supabaseUrl || !supabaseAnonKey) {
    return null;
  }

  try {
    const res = await fetch(`${supabaseUrl}/auth/v1/user`, {
      method: "GET",
      headers: {
        Authorization: authHeader,
        apikey: supabaseAnonKey,
      },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { id?: string };
    return typeof data.id === "string" ? data.id : null;
  } catch {
    return null;
  }
}

function parseDataUrl(dataUrl: string): {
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

  return { mimeType, data: match[2] };
}

function extractTextFromInteraction(interaction: Record<string, unknown>): string {
  if (
    typeof interaction.output_text === "string" &&
    interaction.output_text.trim()
  ) {
    return interaction.output_text;
  }

  const steps = Array.isArray(interaction.steps) ? interaction.steps : [];
  const trailingText: string[] = [];

  for (let i = steps.length - 1; i >= 0; i--) {
    const step = steps[i] as Record<string, unknown> | undefined;
    if (step?.type !== "model_output") {
      if (trailingText.length > 0) break;
      continue;
    }
    const content = Array.isArray(step.content) ? step.content : [];
    const parts: string[] = [];
    for (const item of content) {
      const c = item as Record<string, unknown> | undefined;
      if (c?.type === "text" && typeof c.text === "string") {
        parts.push(c.text);
      }
    }
    if (parts.length > 0) {
      trailingText.unshift(parts.join(""));
    }
  }

  return trailingText.join("").trim();
}

function extractJsonFromText<T>(rawText: string): T {
  const trimmed = rawText.trim();
  if (!trimmed) {
    throw new Error("Gemini devolvió una respuesta vacía.");
  }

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

function extractOutputImage(
  interaction: Record<string, unknown>
): { data: string; mimeType: string } | null {
  const outImg = interaction.output_image as
    | { data?: string; mime_type?: string }
    | undefined;
  if (outImg?.data) {
    return {
      data: outImg.data,
      mimeType: outImg.mime_type || "image/png",
    };
  }

  const steps = Array.isArray(interaction.steps) ? interaction.steps : [];
  for (let i = steps.length - 1; i >= 0; i--) {
    const step = steps[i] as Record<string, unknown> | undefined;
    if (step?.type !== "model_output") continue;
    const content = Array.isArray(step.content) ? step.content : [];
    for (let j = content.length - 1; j >= 0; j--) {
      const item = content[j] as Record<string, unknown> | undefined;
      if (item?.type === "image" && typeof item.data === "string") {
        return {
          data: item.data,
          mimeType:
            typeof item.mime_type === "string" ? item.mime_type : "image/png",
        };
      }
    }
  }

  return null;
}

function extractTrendSources(
  interaction: Record<string, unknown>
): Array<{ title: string; url: string }> {
  const seen = new Set<string>();
  const sources: Array<{ title: string; url: string }> = [];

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

  const steps = Array.isArray(interaction.steps) ? interaction.steps : [];
  for (const rawStep of steps) {
    const step = rawStep as Record<string, unknown> | undefined;
    if (!step) continue;

    if (step.type === "model_output" && Array.isArray(step.content)) {
      for (const rawItem of step.content) {
        const item = rawItem as Record<string, unknown> | undefined;
        const annotations = Array.isArray(item?.annotations)
          ? item.annotations
          : [];
        for (const rawAnn of annotations) {
          const ann = rawAnn as Record<string, unknown> | undefined;
          if (ann && (ann.type === "url_citation" || ann.url || ann.source)) {
            pushSource(ann.url ?? ann.source, ann.title);
          }
        }
      }
    }

    if (step.type === "google_search_result" && Array.isArray(step.result)) {
      for (const rawEntry of step.result) {
        const entry = rawEntry as Record<string, unknown> | undefined;
        if (entry) {
          pushSource(entry.url ?? entry.link, entry.title);
        }
      }
    }
  }

  return sources.slice(0, 6);
}

async function callGeminiInteractions(
  apiKey: string,
  payload: Record<string, unknown>
): Promise<Record<string, unknown>> {
  const res = await fetch(GEMINI_INTERACTIONS_URL, {
    method: "POST",
    headers: {
      "x-goog-api-key": apiKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    const text = await res.text();
    let msg = `Error de Gemini (${res.status})`;
    try {
      const parsed = JSON.parse(text) as { error?: { message?: string } };
      if (parsed.error?.message) msg = parsed.error.message;
    } catch {
      if (text) msg = text.slice(0, 300);
    }
    throw new Error(msg);
  }

  return (await res.json()) as Record<string, unknown>;
}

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
    subcategory: { type: "string" },
    primaryColor: { type: "string" },
    primaryColorHex: { type: "string" },
    seasons: {
      type: "array",
      items: {
        type: "string",
        enum: ["spring", "summer", "autumn", "winter"],
      },
    },
    styles: { type: "array", items: { type: "string" } },
    formality: { type: "number" },
    material: { type: "string" },
    brand: {
      type: "string",
      description:
        "Marca visible en logotipo, etiqueta o detalle inequívoco de la prenda/accesorio; cadena vacía '' si no es evidente.",
    },
    notes: { type: "string" },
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
    "brand",
    "notes",
  ],
};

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
          title: { type: "string" },
          vibe: { type: "string" },
          garmentIds: { type: "array", items: { type: "string" } },
          whyItWorks: { type: "string" },
          trendConnection: { type: "string" },
          stylingTips: { type: "array", items: { type: "string" } },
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

const SUITCASE_JSON_SCHEMA = {
  type: "object",
  properties: {
    title: { type: "string" },
    summary: { type: "string" },
    garmentIds: { type: "array", items: { type: "string" } },
    dayPlans: {
      type: "array",
      items: {
        type: "object",
        properties: {
          dayLabel: { type: "string" },
          occasion: { type: "string" },
          garmentIds: { type: "array", items: { type: "string" } },
          note: { type: "string" },
        },
        required: ["dayLabel", "occasion", "garmentIds", "note"],
      },
    },
    missingItems: { type: "array", items: { type: "string" } },
    packingTips: { type: "array", items: { type: "string" } },
  },
  required: [
    "title",
    "summary",
    "garmentIds",
    "dayPlans",
    "missingItems",
    "packingTips",
  ],
};

const VALID_CATEGORIES = new Set([
  "tops",
  "bottoms",
  "full_body",
  "outerwear",
  "shoes",
  "accessories",
]);

const VALID_SEASONS = new Set(["spring", "summer", "autumn", "winter"]);

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  if (req.method !== "POST") {
    return jsonResponse({ error: "Método no permitido." }, 405);
  }

  const geminiApiKey = Deno.env.get("GEMINI_API_KEY")?.trim() || "";
  const userId = await verifyAuthenticatedUser(req);

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return jsonResponse({ error: "Cuerpo JSON inválido." }, 400);
  }

  const action = typeof body.action === "string" ? body.action : "";

  if (action === "health") {
    return jsonResponse({
      ok: true,
      geminiConfigured: Boolean(geminiApiKey),
      authenticated: Boolean(userId),
    });
  }

  if (!userId) {
    return jsonResponse(
      {
        error: "Inicia sesión en Ajustes para usar la IA.",
        requiresAuth: true,
      },
      401
    );
  }

  if (!geminiApiKey) {
    return jsonResponse(
      {
        error:
          "Falta configurar el secreto GEMINI_API_KEY en Supabase Edge Functions.",
        missingApiKey: true,
      },
      503
    );
  }

  try {
    if (action === "analyze-garment") {
      const imageDataUrl =
        typeof body.imageDataUrl === "string" ? body.imageDataUrl : "";
      if (!imageDataUrl) {
        return jsonResponse({ error: "Falta la imagen de la prenda." }, 400);
      }

      const { mimeType, data } = parseDataUrl(imageDataUrl);
      const prompt = [
        "Analiza la prenda de ropa o accesorio principal de esta imagen y cataloga sus atributos en español natural.",
        "Elige exactamente una categoría de: tops (parte de arriba), bottoms (parte de abajo), full_body (vestido/mono), outerwear (abrigos/chaquetas/blazers), shoes (calzado) o accessories (bolsos, cinturones, bufandas, gafas, etc.).",
        "Sé preciso con el color dominante (nombre en español y HEX de 7 caracteres) y con el tejido aparente.",
        "Si la marca es claramente visible en un logotipo, etiqueta o detalle inequívoco de la foto, indícala en 'brand' con su nombre oficial; si no se distingue con seguridad, devuelve 'brand' como cadena vacía '' sin inventarla.",
      ].join(" ");

      const interaction = await callGeminiInteractions(geminiApiKey, {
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

      const raw = extractJsonFromText<Record<string, unknown>>(
        extractTextFromInteraction(interaction)
      );

      const category =
        typeof raw.category === "string" && VALID_CATEGORIES.has(raw.category)
          ? raw.category
          : "tops";
      const seasons = Array.isArray(raw.seasons)
        ? raw.seasons.filter(
            (s): s is string => typeof s === "string" && VALID_SEASONS.has(s)
          )
        : [];
      const hex =
        typeof raw.primaryColorHex === "string" &&
        /^#[0-9a-fA-F]{6}$/.test(raw.primaryColorHex)
          ? raw.primaryColorHex
          : "#8A857C";

      return jsonResponse({
        analysis: {
          name:
            typeof raw.name === "string" && raw.name.trim()
              ? raw.name.trim()
              : "Prenda",
          category,
          subcategory:
            typeof raw.subcategory === "string" && raw.subcategory.trim()
              ? raw.subcategory.trim()
              : category,
          primaryColor:
            typeof raw.primaryColor === "string" && raw.primaryColor.trim()
              ? raw.primaryColor.trim()
              : "Neutro",
          primaryColorHex: hex,
          seasons: seasons.length > 0 ? seasons : ["spring", "autumn"],
          styles: Array.isArray(raw.styles)
            ? raw.styles.filter((s): s is string => typeof s === "string")
            : [],
          formality:
            typeof raw.formality === "number"
              ? Math.round(Math.min(5, Math.max(1, raw.formality)))
              : 3,
          material:
            typeof raw.material === "string" && raw.material.trim()
              ? raw.material.trim()
              : "Sin especificar",
          brand: (() => {
            if (typeof raw.brand !== "string") return "";
            const trimmed = raw.brand.trim();
            if (
              !trimmed ||
              /^(ninguna|desconocida|sin marca|no visible|n\/a|none|unknown)$/i.test(
                trimmed
              )
            ) {
              return "";
            }
            return trimmed;
          })(),
          notes: typeof raw.notes === "string" ? raw.notes.trim() : "",
        },
      });
    }

    if (action === "recommend-outfits") {
      const garments = Array.isArray(body.garments)
        ? (body.garments as Array<Record<string, unknown>>)
        : [];
      if (garments.length < 2) {
        return jsonResponse(
          {
            error:
              "Necesitas al menos 2 prendas disponibles para crear combinaciones.",
          },
          400
        );
      }

      const memberName =
        typeof body.memberName === "string" ? body.memberName : "Usuario";
      const memberStyleNotes =
        typeof body.memberStyleNotes === "string" ? body.memberStyleNotes : "";
      const occasion =
        typeof body.occasion === "string" ? body.occasion : "Día a día";
      const weather =
        typeof body.weather === "string" ? body.weather : "Templado";
      const temperatureC =
        typeof body.temperatureC === "number" ? body.temperatureC : undefined;
      const customPrompt =
        typeof body.customPrompt === "string" ? body.customPrompt : "";
      const includeTrends = body.includeTrends !== false;

      const validIds = new Set(
        garments
          .map((g) => (typeof g.id === "string" ? g.id : ""))
          .filter(Boolean)
      );

      const anchorGarmentId =
        typeof body.anchorGarmentId === "string" &&
        validIds.has(body.anchorGarmentId)
          ? body.anchorGarmentId
          : undefined;
      const anchorGarment = anchorGarmentId
        ? garments.find((g) => g.id === anchorGarmentId)
        : undefined;

      const today = new Date().toLocaleDateString("es-ES", {
        month: "long",
        year: "numeric",
      });

      const catalogText = garments
        .map((g) =>
          [
            `- id: "${String(g.id ?? "")}"`,
            `nombre: "${String(g.name ?? "")}"`,
            `categoría: ${String(g.category ?? "")}${g.subcategory ? ` (${String(g.subcategory)})` : ""}`,
            g.primaryColor ? `color: ${String(g.primaryColor)}` : null,
            g.material ? `material: ${String(g.material)}` : null,
            Array.isArray(g.seasons) && g.seasons.length
              ? `temporadas: ${g.seasons.join(", ")}`
              : null,
            Array.isArray(g.styles) && g.styles.length
              ? `estilos: ${g.styles.join(", ")}`
              : null,
            g.notes ? `notas: "${String(g.notes)}"` : null,
          ]
            .filter(Boolean)
            .join(" | ")
        )
        .join("\n");

      const prompt = [
        `Eres un estilista personal editorial. Estamos en ${today}.`,
        `Crea exactamente 3 propuestas distintas de outfit en español para ${memberName}.`,
        memberStyleNotes
          ? `Preferencias de estilo de ${memberName}: ${memberStyleNotes}`
          : null,
        `Ocasión: ${occasion}.`,
        `Clima: ${weather}${typeof temperatureC === "number" ? ` (${Math.round(temperatureC)} °C)` : ""}.`,
        anchorGarment
          ? `PRENDA PROTAGONISTA OBLIGATORIA: las 3 propuestas DEBEN incluir exactamente la prenda "${String(anchorGarment.name ?? "")}" (id: "${anchorGarmentId}") como pieza central y construir cada look alrededor de ella con distintas intenciones.`
          : null,
        customPrompt.trim()
          ? `Petición adicional del usuario: ${customPrompt.trim()}.`
          : null,
        includeTrends
          ? "Busca tendencias actuales de moda de esta temporada para justificar las combinaciones (colores, capas, proporciones)."
          : "Básate en reglas clásicas y contemporáneas de combinación de color y textura.",
        "REGLA CRÍTICA: en 'garmentIds' SOLO puedes usar IDs exactos de la lista siguiente. No inventes prendas.",
        "Catálogo disponible:",
        catalogText,
      ]
        .filter(Boolean)
        .join("\n");

      let interaction: Record<string, unknown>;
      try {
        interaction = await callGeminiInteractions(geminiApiKey, {
          model: GEMINI_TEXT_VISION_MODEL,
          input: prompt,
          ...(includeTrends ? { tools: [{ type: "google_search" }] } : {}),
          response_format: {
            type: "text",
            mime_type: "application/json",
            schema: OUTFITS_JSON_SCHEMA,
          },
        });
      } catch {
        interaction = await callGeminiInteractions(geminiApiKey, {
          model: GEMINI_TEXT_VISION_MODEL,
          input: `${prompt}\n\nResponde ÚNICAMENTE con un objeto JSON válido que tenga la clave "outfits" (array de 3 objetos con: title, vibe, garmentIds, whyItWorks, trendConnection, stylingTips).`,
          ...(includeTrends ? { tools: [{ type: "google_search" }] } : {}),
        });
      }

      const parsed = extractJsonFromText<{
        outfits?: Array<Record<string, unknown>>;
      }>(extractTextFromInteraction(interaction));

      const rawOutfits = Array.isArray(parsed.outfits) ? parsed.outfits : [];
      const sanitized = rawOutfits
        .map((o) => {
          const baseIds = Array.isArray(o.garmentIds)
            ? o.garmentIds.filter(
                (id): id is string =>
                  typeof id === "string" && validIds.has(id)
              )
            : [];
          const ids = Array.from(
            new Set(
              anchorGarmentId ? [anchorGarmentId, ...baseIds] : baseIds
            )
          );
          return {
            title:
              typeof o.title === "string" && o.title.trim()
                ? o.title.trim()
                : "Propuesta de look",
            vibe:
              typeof o.vibe === "string" && o.vibe.trim()
                ? o.vibe.trim()
                : "Editorial",
            garmentIds: ids,
            whyItWorks:
              typeof o.whyItWorks === "string" ? o.whyItWorks.trim() : "",
            trendConnection:
              typeof o.trendConnection === "string"
                ? o.trendConnection.trim()
                : "",
            stylingTips: Array.isArray(o.stylingTips)
              ? o.stylingTips.filter((t): t is string => typeof t === "string")
              : [],
          };
        })
        .filter((o) => o.garmentIds.length > 0);

      if (sanitized.length === 0) {
        return jsonResponse(
          {
            error:
              "Gemini no pudo seleccionar prendas válidas del armario. Añade más prendas e inténtalo de nuevo.",
          },
          422
        );
      }

      return jsonResponse({
        recommendations: sanitized,
        trendSources: extractTrendSources(interaction),
        groundedWithSearch: includeTrends,
      });
    }

    if (action === "pack-suitcase") {
      const garments = Array.isArray(body.garments)
        ? (body.garments as Array<Record<string, unknown>>)
        : [];
      if (garments.length < 2) {
        return jsonResponse(
          {
            error:
              "Necesitas al menos 2 prendas disponibles en el armario para preparar una maleta.",
          },
          400
        );
      }

      const memberName =
        typeof body.memberName === "string" ? body.memberName : "Usuario";
      const memberStyleNotes =
        typeof body.memberStyleNotes === "string" ? body.memberStyleNotes : "";
      const destination =
        typeof body.destination === "string" ? body.destination.trim() : "";
      const rawDays = typeof body.days === "number" ? body.days : 3;
      const days = Math.round(Math.min(30, Math.max(1, rawDays)));
      const weather =
        typeof body.weather === "string" ? body.weather : "Templado";
      const luggageSize =
        body.luggageSize === "backpack" || body.luggageSize === "checked"
          ? body.luggageSize
          : "cabin";
      const luggageLabel =
        luggageSize === "backpack"
          ? "Mochila / Fin de semana (muy compacta, máximo 4-6 prendas + calzado puesto)"
          : luggageSize === "checked"
            ? "Maleta facturada (amplia, permite más opciones y capas)"
            : "Maleta de cabina (armario cápsula inteligente, optimizando peso y volumen)";
      const activities =
        typeof body.activities === "string" ? body.activities.trim() : "";

      const validIds = new Set(
        garments
          .map((g) => (typeof g.id === "string" ? g.id : ""))
          .filter(Boolean)
      );

      const catalogText = garments
        .map((g) =>
          [
            `- id: "${String(g.id ?? "")}"`,
            `nombre: "${String(g.name ?? "")}"`,
            `categoría: ${String(g.category ?? "")}${g.subcategory ? ` (${String(g.subcategory)})` : ""}`,
            g.primaryColor ? `color: ${String(g.primaryColor)}` : null,
            g.material ? `material: ${String(g.material)}` : null,
            Array.isArray(g.seasons) && g.seasons.length
              ? `temporadas: ${g.seasons.join(", ")}`
              : null,
            Array.isArray(g.styles) && g.styles.length
              ? `estilos: ${g.styles.join(", ")}`
              : null,
            g.notes ? `notas: "${String(g.notes)}"` : null,
          ]
            .filter(Boolean)
            .join(" | ")
        )
        .join("\n");

      const prompt = [
        "Eres un estilista experto en equipaje y armarios cápsula.",
        `Prepara una maleta versátil y optimizada en español para ${memberName}.`,
        memberStyleNotes
          ? `Preferencias de estilo de ${memberName}: ${memberStyleNotes}`
          : null,
        destination ? `Destino: ${destination}.` : null,
        `Duración aproximada: ${days} ${days === 1 ? "día" : "días"}.`,
        `Clima esperado: ${weather}.`,
        `Tipo de equipaje: ${luggageLabel}.`,
        activities ? `Tipo de viaje y eventos: ${activities}.` : null,
        "IMPORTANTE: NO generes un itinerario ni un plan de viaje turístico (no inventes excursiones, visitas ni agenda día por día). Céntrate exclusivamente en la ropa.",
        "Objetivo: selecciona en 'garmentIds' un conjunto coherente y muy combinable reutilizando pantalones, abrigos y calzado para cubrir varios días con el mínimo volumen.",
        "En 'dayPlans', propón entre 2 y 4 combinaciones de outfits versátiles que sirvan para varios días reutilizando las prendas de la maleta. Si el usuario menciona algún evento concreto (ej. cena arreglada, boda, reunión), incluye una sugerencia de outfit dedicada a ese evento. Usa en 'dayLabel' un nombre breve de la combinación o evento (ej. 'Look base urbano', 'Opción cómoda para varios días', 'Outfit para la cena'), NO 'Día 1 / Día 2'.",
        "En 'missingItems', lista básicos que no estén en el catálogo o accesorios prácticos para el viaje (ej. ropa interior, pijama, paraguas, cargador, calzado cómodo si falta).",
        "En 'packingTips', da 3-5 consejos cortos para combinar las prendas entre varios días, jugar con capas y optimizar espacio en la maleta.",
        "REGLA CRÍTICA: en 'garmentIds' (tanto global como en cada combinación) SOLO puedes usar IDs exactos de la lista siguiente. No inventes prendas.",
        "Catálogo disponible:",
        catalogText,
      ]
        .filter(Boolean)
        .join("\n");

      let interaction: Record<string, unknown>;
      try {
        interaction = await callGeminiInteractions(geminiApiKey, {
          model: GEMINI_TEXT_VISION_MODEL,
          input: prompt,
          response_format: {
            type: "text",
            mime_type: "application/json",
            schema: SUITCASE_JSON_SCHEMA,
          },
        });
      } catch {
        interaction = await callGeminiInteractions(geminiApiKey, {
          model: GEMINI_TEXT_VISION_MODEL,
          input: `${prompt}\n\nResponde ÚNICAMENTE con un objeto JSON válido con las claves: title, summary, garmentIds, dayPlans (array de { dayLabel, occasion, garmentIds, note }), missingItems, packingTips.`,
        });
      }

      const parsed = extractJsonFromText<Record<string, unknown>>(
        extractTextFromInteraction(interaction)
      );

      const topIds = Array.isArray(parsed.garmentIds)
        ? parsed.garmentIds.filter(
            (id): id is string => typeof id === "string" && validIds.has(id)
          )
        : [];

      const rawDayPlans = Array.isArray(parsed.dayPlans) ? parsed.dayPlans : [];
      const dayPlans = rawDayPlans
        .map((dp, idx) => {
          const entry = dp as Record<string, unknown> | undefined;
          const ids = Array.isArray(entry?.garmentIds)
            ? Array.from(
                new Set(
                  entry.garmentIds.filter(
                    (id): id is string =>
                      typeof id === "string" && validIds.has(id)
                  )
                )
              )
            : [];
          return {
            dayLabel:
              typeof entry?.dayLabel === "string" && entry.dayLabel.trim()
                ? entry.dayLabel.trim()
                : `Combinación ${idx + 1}`,
            occasion:
              typeof entry?.occasion === "string" && entry.occasion.trim()
                ? entry.occasion.trim()
                : "Versátil",
            garmentIds: ids,
            note: typeof entry?.note === "string" ? entry.note.trim() : "",
          };
        })
        .filter((dp) => dp.garmentIds.length > 0);

      const masterGarmentIds = Array.from(
        new Set([
          ...topIds,
          ...dayPlans.flatMap((dp) => dp.garmentIds),
        ])
      );

      if (masterGarmentIds.length === 0) {
        return jsonResponse(
          {
            error:
              "Gemini no pudo seleccionar prendas válidas de tu armario para la maleta. Añade más prendas e inténtalo de nuevo.",
          },
          422
        );
      }

      return jsonResponse({
        plan: {
          title:
            typeof parsed.title === "string" && parsed.title.trim()
              ? parsed.title.trim()
              : destination
                ? `Maleta para ${destination}`
                : `Maleta de ${days} días`,
          summary:
            typeof parsed.summary === "string" ? parsed.summary.trim() : "",
          garmentIds: masterGarmentIds,
          dayPlans,
          missingItems: Array.isArray(parsed.missingItems)
            ? parsed.missingItems.filter(
                (i): i is string => typeof i === "string" && Boolean(i.trim())
              )
            : [],
          packingTips: Array.isArray(parsed.packingTips)
            ? parsed.packingTips.filter(
                (i): i is string => typeof i === "string" && Boolean(i.trim())
              )
            : [],
        },
      });
    }

    if (action === "studio-photo") {
      const imageDataUrl =
        typeof body.imageDataUrl === "string" ? body.imageDataUrl : "";
      if (!imageDataUrl) {
        return jsonResponse({ error: "Falta la imagen de la prenda." }, 400);
      }
      const garmentHint =
        typeof body.garmentHint === "string" && body.garmentHint.trim()
          ? body.garmentHint.trim()
          : "";

      const { mimeType, data } = parseDataUrl(imageDataUrl);
      const studioPrompt = [
        "Transforma únicamente la prenda de ropa principal de esta fotografía en una fotografía profesional de catálogo de moda e-commerce (estilo editorial minimalista COS / Massimo Dutti / Zara) en formato vertical 3:4.",
        garmentHint ? `La prenda es: ${garmentHint}.` : null,
        "Composición: plano frontal limpio y perfectamente centrado (efecto ghost mannequin invisible o flat-lay simétrico de estudio), ocupando alrededor del 75-82% del encuadre con margen equilibrado alrededor.",
        "Limpieza y planchado profesional: elimina por completo el fondo original, perchas, manos, personas, suelos, camas, muebles, sombras duras y cualquier otro objeto ajeno. Plancha visualmente la prenda quitando arrugas accidentales, pliegues feos, pelusas, manchas de luz o etiquetas colgantes.",
        "Iluminación: luz de estudio difusa, suave y uniforme que realce la textura real del tejido.",
        "Fidelidad absoluta: conserva exactamente el color real, estampado, botones, cremalleras, bolsillos, escote, costuras, proporciones y corte de la prenda original. No inventes ni cambies detalles del diseño.",
        "Fondo: superficie completamente lisa y uniforme en tono alabastro cálido muy claro (#F1EFEA), sin texto, sin logotipos añadidos y sin marcas de agua.",
      ]
        .filter(Boolean)
        .join(" ");

      const interaction = await callGeminiInteractions(geminiApiKey, {
        model: GEMINI_IMAGE_MODEL,
        input: [
          { type: "image", data, mime_type: mimeType },
          { type: "text", text: studioPrompt },
        ],
        response_modalities: ["image"],
        response_format: {
          type: "image",
          aspect_ratio: "3:4",
          image_size: "1K",
        },
      });

      const image = extractOutputImage(interaction);
      if (!image) {
        return jsonResponse(
          {
            error:
              "El modelo no devolvió una imagen de catálogo. Inténtalo de nuevo.",
          },
          502
        );
      }

      return jsonResponse({
        imageDataUrl: `data:${image.mimeType};base64,${image.data}`,
      });
    }

    if (action === "try-on") {
      const mode = body.mode === "tryon" ? "tryon" : "flatlay";
      const memberName =
        typeof body.memberName === "string" ? body.memberName : "Usuario";
      const occasion =
        typeof body.occasion === "string" ? body.occasion : undefined;
      const garments = Array.isArray(body.garments)
        ? (body.garments as Array<Record<string, unknown>>).slice(0, 8)
        : [];
      const personPhotoDataUrl =
        typeof body.personPhotoDataUrl === "string"
          ? body.personPhotoDataUrl
          : undefined;

      if (garments.length === 0) {
        return jsonResponse(
          { error: "Selecciona al menos una prenda para generar la vista." },
          400
        );
      }

      if (mode === "tryon" && !personPhotoDataUrl) {
        return jsonResponse(
          {
            error:
              "Sube primero una foto de cuerpo entero en Ajustes para usar el probador virtual.",
          },
          400
        );
      }

      const inputParts: Array<Record<string, unknown>> = [];
      for (const g of garments) {
        if (typeof g.imageDataUrl !== "string") continue;
        const parsed = parseDataUrl(g.imageDataUrl);
        inputParts.push({
          type: "image",
          data: parsed.data,
          mime_type: parsed.mimeType,
        });
      }

      const garmentListText = garments
        .map(
          (g, idx) =>
            `${idx + 1}. ${String(g.name ?? "Prenda")} (${String(g.category ?? "")})`
        )
        .join(", ");

      if (mode === "tryon" && personPhotoDataUrl) {
        const person = parseDataUrl(personPhotoDataUrl);
        inputParts.push({
          type: "image",
          data: person.data,
          mime_type: person.mimeType,
        });

        inputParts.push({
          type: "text",
          text: [
            "Genera una fotografía editorial de moda realista, de cuerpo entero, en formato vertical 3:4.",
            `La persona de la ÚLTIMA imagen de referencia (${memberName}) debe llevar puestas exactamente las prendas de las primeras ${garments.length} imágenes: ${garmentListText}.`,
            "Mantén fielmente el rostro, el peinado, las proporciones corporales, los colores, tejidos y cortes exactos de cada prenda.",
            occasion ? `Contexto sutil acorde a la ocasión: ${occasion}.` : null,
            "Fondo neutro arquitectónico cálido, luz natural suave, sin texto ni marcas de agua.",
          ]
            .filter(Boolean)
            .join(" "),
        });
      } else {
        inputParts.push({
          type: "text",
          text: [
            "Crea una fotografía editorial de tipo flat-lay (lookbook cenital minimalista) en formato vertical 3:4.",
            `Organiza de forma equilibrada y estilosa exactamente estas ${garments.length} prendas de las imágenes de referencia: ${garmentListText}.`,
            "Superficie lisa en tono alabastro cálido (#F1EFEA), sombras naturales muy suaves, iluminación de estudio limpia.",
            "Respeta fielmente los colores, texturas, estampados y proporciones de cada prenda. No añadas prendas inventadas, personas, texto ni marcas de agua.",
          ].join(" "),
        });
      }

      const interaction = await callGeminiInteractions(geminiApiKey, {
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
        return jsonResponse(
          {
            error:
              "El modelo no devolvió una imagen. Inténtalo de nuevo en unos segundos.",
          },
          502
        );
      }

      return jsonResponse({
        imageDataUrl: `data:${image.mimeType};base64,${image.data}`,
      });
    }

    return jsonResponse({ error: `Acción no reconocida: ${action}` }, 400);
  } catch (err) {
    const rawMessage =
      err instanceof Error ? err.message : "Error inesperado en clothes-ai.";
    const isBillingOrQuota = /billing|quota|paid|403|429/i.test(rawMessage);
    return jsonResponse(
      {
        error: isBillingOrQuota
          ? `Error de facturación o cuota en Google AI Studio: ${rawMessage}`
          : rawMessage,
      },
      isBillingOrQuota ? 402 : 500
    );
  }
});

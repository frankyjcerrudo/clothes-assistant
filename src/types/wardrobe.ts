export type GarmentCategory =
  | "tops"
  | "bottoms"
  | "full_body"
  | "outerwear"
  | "shoes"
  | "accessories";

export type Season = "spring" | "summer" | "autumn" | "winter";

export type GarmentStatus = "active" | "laundry" | "wishlist" | "archived";

export type LuggageSize = "backpack" | "cabin" | "checked";

export type MemberTone = "sage" | "clay";

export interface WardrobeMember {
  id: string;
  userId?: string;
  name: string;
  tone: MemberTone;
  styleNotes: string;
  tryOnPhotoUrl?: string;
  tryOnStoragePath?: string;
  createdAt: string;
}

export interface TrendSource {
  title: string;
  url: string;
}

export interface GarmentAnalysis {
  name: string;
  category: GarmentCategory;
  subcategory: string;
  primaryColor: string;
  primaryColorHex: string;
  seasons: Season[];
  styles: string[];
  formality: number;
  material: string;
  brand?: string;
  notes: string;
}

export interface Outfit {
  id: string;
  ownerId: string;
  createdByMemberId: string;
  name: string;
  occasion: string;
  season?: Season;
  garmentIds: string[];
  aiReasoning?: string;
  trendNote?: string;
  trendSources?: TrendSource[];
  previewImageUrl?: string;
  previewStoragePath?: string;
  isAiGenerated: boolean;
  isFavorite: boolean;
  createdAt: string;
}

export interface OutfitRecommendation {
  title: string;
  vibe: string;
  garmentIds: string[];
  whyItWorks: string;
  trendConnection: string;
  stylingTips: string[];
}

export interface Garment {
  id: string;
  ownerId: string;
  name: string;
  category: GarmentCategory;
  subcategory: string;
  primaryColor: string;
  primaryColorHex: string;
  seasons: Season[];
  styles: string[];
  formality: number;
  material: string;
  brand?: string;
  notes?: string;
  imageUrl: string;
  imageStoragePath?: string;
  originalImageUrl?: string;
  originalStoragePath?: string;
  bgRemoved: boolean;
  studioEnhanced?: boolean;
  isDemo?: boolean;
  isFavorite: boolean;
  status: GarmentStatus;
  purchaseUrl?: string;
  price?: number;
  createdAt: string;
}

export interface SuitcaseDayPlan {
  dayLabel: string;
  occasion: string;
  garmentIds: string[];
  note: string;
}

export interface Suitcase {
  id: string;
  ownerId: string;
  name: string;
  destination: string;
  days: number;
  weather: string;
  luggageSize: LuggageSize;
  activities: string;
  garmentIds: string[];
  packedGarmentIds: string[];
  dayPlans: SuitcaseDayPlan[];
  missingItems: string[];
  packingTips: string[];
  summary: string;
  createdAt: string;
}

export interface SuitcasePlanResult {
  title: string;
  summary: string;
  garmentIds: string[];
  dayPlans: SuitcaseDayPlan[];
  missingItems: string[];
  packingTips: string[];
}

export const CATEGORY_LABELS: Record<GarmentCategory, string> = {
  tops: "Parte de arriba",
  bottoms: "Parte de abajo",
  full_body: "Cuerpo entero",
  outerwear: "Abrigos",
  shoes: "Calzado",
  accessories: "Accesorios",
};

export const CATEGORY_ORDER: GarmentCategory[] = [
  "tops",
  "bottoms",
  "full_body",
  "outerwear",
  "shoes",
  "accessories",
];

export const SEASON_LABELS: Record<Season, string> = {
  spring: "Primavera",
  summer: "Verano",
  autumn: "Otoño",
  winter: "Invierno",
};

export const SEASON_ORDER: Season[] = ["spring", "summer", "autumn", "winter"];

export const STATUS_LABELS: Record<GarmentStatus, string> = {
  active: "Disponible",
  laundry: "En lavandería",
  wishlist: "Lista de deseos",
  archived: "Archivada",
};

export const LUGGAGE_SIZE_LABELS: Record<LuggageSize, string> = {
  backpack: "Mochila / Fin de semana",
  cabin: "Maleta de cabina",
  checked: "Maleta facturada",
};

export function formatPriceEur(price?: number): string | null {
  if (typeof price !== "number" || !Number.isFinite(price) || price < 0) {
    return null;
  }
  return new Intl.NumberFormat("es-ES", {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: Number.isInteger(price) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(price);
}

export function sanitizeHttpUrl(raw?: string): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.toString();
    }
    return undefined;
  } catch {
    return undefined;
  }
}

export const MEMBER_TONE_STYLES: Record<
  MemberTone,
  { bg: string; ink: string }
> = {
  sage: { bg: "var(--member-1-bg)", ink: "var(--member-1-ink)" },
  clay: { bg: "var(--member-2-bg)", ink: "var(--member-2-ink)" },
};

export const OCCASION_OPTIONS = [
  "Día a día",
  "Oficina / Trabajo",
  "Cena / Cita",
  "Fin de semana",
  "Evento / Boda",
  "Viaje",
  "Deporte",
] as const;

export const WEATHER_OPTIONS = [
  { id: "cold", label: "Frío (< 12 °C)" },
  { id: "mild", label: "Templado (12–22 °C)" },
  { id: "warm", label: "Calor (> 22 °C)" },
  { id: "rain", label: "Lluvia" },
] as const;

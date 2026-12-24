export type GarmentCategory =
  | "tops"
  | "bottoms"
  | "full_body"
  | "outerwear"
  | "shoes"
  | "accessories";

export type Season = "spring" | "summer" | "autumn" | "winter";

export type GarmentStatus = "active" | "laundry" | "archived";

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
  createdAt: string;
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
  archived: "Archivada",
};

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

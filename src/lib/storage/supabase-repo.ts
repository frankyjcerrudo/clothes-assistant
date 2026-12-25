"use client";

import {
  sanitizeHttpUrl,
  type Garment,
  type GarmentCategory,
  type GarmentStatus,
  type LuggageSize,
  type MemberTone,
  type Outfit,
  type Season,
  type Suitcase,
  type SuitcaseDayPlan,
  type TrendSource,
  type WardrobeMember,
} from "@/types/wardrobe";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

const STORAGE_BUCKET = "wardrobe-images";
const SIGNED_URL_TTL_SECONDS = 60 * 60 * 24; // 24h

export interface CloudHousehold {
  id: string;
  name: string;
  inviteCode: string;
}

interface HouseholdRow {
  id: string;
  name: string;
  invite_code: string;
}

interface MemberRow {
  id: string;
  household_id: string;
  user_id: string | null;
  name: string;
  tone: MemberTone;
  style_notes: string;
  try_on_photo_path: string | null;
  created_at: string;
}

interface GarmentRow {
  id: string;
  household_id: string;
  owner_id: string;
  name: string;
  category: GarmentCategory;
  subcategory: string;
  primary_color: string;
  primary_color_hex: string;
  seasons: Season[];
  styles: string[];
  formality: number;
  material: string;
  brand: string | null;
  notes: string | null;
  image_path: string;
  original_image_path: string | null;
  bg_removed: boolean;
  studio_enhanced?: boolean;
  is_wishlist?: boolean;
  purchase_url?: string | null;
  price?: number | string | null;
  is_favorite: boolean;
  status: GarmentStatus;
  created_at: string;
}

interface SuitcaseRow {
  id: string;
  household_id: string;
  owner_id: string;
  name: string;
  destination: string;
  days: number;
  weather: string;
  luggage_size: LuggageSize;
  activities: string;
  garment_ids: string[] | null;
  packed_garment_ids: string[] | null;
  day_plans: SuitcaseDayPlan[] | null;
  missing_items: string[] | null;
  packing_tips: string[] | null;
  summary: string;
  created_at: string;
}

interface OutfitRow {
  id: string;
  household_id: string;
  owner_id: string;
  created_by_member_id: string;
  name: string;
  occasion: string;
  season: Season | null;
  garment_ids: string[];
  ai_reasoning: string | null;
  trend_note: string | null;
  trend_sources: TrendSource[] | null;
  preview_image_path: string | null;
  is_ai_generated: boolean;
  is_favorite: boolean;
  created_at: string;
}

function mapHousehold(row: HouseholdRow): CloudHousehold {
  return {
    id: row.id,
    name: row.name,
    inviteCode: row.invite_code,
  };
}

function extFromMime(mime: string): { ext: string; contentType: string } {
  const lower = mime.toLowerCase();
  if (lower.includes("webp")) return { ext: "webp", contentType: "image/webp" };
  if (lower.includes("jpeg") || lower.includes("jpg")) {
    return { ext: "jpg", contentType: "image/jpeg" };
  }
  if (lower.includes("svg")) return { ext: "svg", contentType: "image/svg+xml" };
  return { ext: "png", contentType: "image/png" };
}

export async function uploadDataUrlToStorage(
  householdId: string,
  folder: "garments" | "outfits" | "members",
  fileId: string,
  dataUrl: string
): Promise<string> {
  const supabase = getSupabaseBrowserClient();
  const response = await fetch(dataUrl);
  const blob = await response.blob();
  const { ext, contentType } = extFromMime(blob.type || "image/png");
  const path = `${householdId}/${folder}/${fileId}.${ext}`;

  const { error } = await supabase.storage
    .from(STORAGE_BUCKET)
    .upload(path, blob, {
      upsert: true,
      contentType,
      cacheControl: "3600",
    });

  if (error) {
    throw new Error(`Error subiendo imagen: ${error.message}`);
  }

  return path;
}

async function createSignedUrlMap(
  paths: Array<string | null | undefined>
): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  const uniquePaths = Array.from(
    new Set(paths.filter((p): p is string => Boolean(p && p.trim())))
  );

  if (uniquePaths.length === 0) return map;

  const supabase = getSupabaseBrowserClient();
  const { data, error } = await supabase.storage
    .from(STORAGE_BUCKET)
    .createSignedUrls(uniquePaths, SIGNED_URL_TTL_SECONDS);

  if (error || !data) {
    return map;
  }

  for (const item of data) {
    if (item.path && item.signedUrl) {
      map.set(item.path, item.signedUrl);
    }
  }

  return map;
}

export async function fetchCurrentHousehold(): Promise<CloudHousehold | null> {
  const supabase = getSupabaseBrowserClient();
  const { data, error } = await supabase
    .from("households")
    .select("id, name, invite_code")
    .order("created_at", { ascending: true })
    .limit(1);

  if (error) {
    throw new Error(error.message);
  }

  const row = (data as HouseholdRow[] | null)?.[0];
  return row ? mapHousehold(row) : null;
}

export async function createCloudHousehold(
  name: string,
  member1Name: string,
  member2Name: string
): Promise<CloudHousehold> {
  const supabase = getSupabaseBrowserClient();
  const { data, error } = await supabase.rpc("create_household_with_defaults", {
    p_name: name.trim() || "Nuestro Vestidor",
    p_member1_name: member1Name.trim() || "Él",
    p_member2_name: member2Name.trim() || "Ella",
  });

  if (error || !data) {
    throw new Error(error?.message || "No se pudo crear el hogar.");
  }

  return mapHousehold(data as HouseholdRow);
}

export async function joinCloudHousehold(code: string): Promise<CloudHousehold> {
  const supabase = getSupabaseBrowserClient();
  const { data, error } = await supabase.rpc("join_household_by_code", {
    p_code: code.trim(),
  });

  if (error || !data) {
    throw new Error(error?.message || "Código de invitación no válido.");
  }

  return mapHousehold(data as HouseholdRow);
}

export async function loadCloudWardrobe(householdId: string): Promise<{
  members: WardrobeMember[];
  garments: Garment[];
  outfits: Outfit[];
  suitcases: Suitcase[];
}> {
  const supabase = getSupabaseBrowserClient();

  const [membersRes, garmentsRes, outfitsRes, suitcasesRes] = await Promise.all([
    supabase
      .from("wardrobe_members")
      .select("*")
      .eq("household_id", householdId)
      .order("created_at", { ascending: true }),
    supabase
      .from("garments")
      .select("*")
      .eq("household_id", householdId)
      .order("created_at", { ascending: false }),
    supabase
      .from("outfits")
      .select("*")
      .eq("household_id", householdId)
      .order("created_at", { ascending: false }),
    supabase
      .from("suitcases")
      .select("*")
      .eq("household_id", householdId)
      .order("created_at", { ascending: false }),
  ]);

  if (membersRes.error) throw new Error(membersRes.error.message);
  if (garmentsRes.error) throw new Error(garmentsRes.error.message);
  if (outfitsRes.error) throw new Error(outfitsRes.error.message);
  if (suitcasesRes.error) throw new Error(suitcasesRes.error.message);

  const memberRows = (membersRes.data ?? []) as MemberRow[];
  const garmentRows = (garmentsRes.data ?? []) as GarmentRow[];
  const outfitRows = (outfitsRes.data ?? []) as OutfitRow[];
  const suitcaseRows = (suitcasesRes.data ?? []) as SuitcaseRow[];

  const pathsToSign: Array<string | null> = [];
  for (const m of memberRows) pathsToSign.push(m.try_on_photo_path);
  for (const g of garmentRows) {
    pathsToSign.push(g.image_path, g.original_image_path);
  }
  for (const o of outfitRows) pathsToSign.push(o.preview_image_path);

  const signedMap = await createSignedUrlMap(pathsToSign);

  const members: WardrobeMember[] = memberRows.map((m) => ({
    id: m.id,
    userId: m.user_id ?? undefined,
    name: m.name,
    tone: m.tone,
    styleNotes: m.style_notes,
    tryOnStoragePath: m.try_on_photo_path ?? undefined,
    tryOnPhotoUrl: m.try_on_photo_path
      ? signedMap.get(m.try_on_photo_path)
      : undefined,
    createdAt: m.created_at,
  }));

  const garments: Garment[] = garmentRows.map((g) => ({
    id: g.id,
    ownerId: g.owner_id,
    name: g.name,
    category: g.category,
    subcategory: g.subcategory,
    primaryColor: g.primary_color,
    primaryColorHex: g.primary_color_hex,
    seasons: g.seasons ?? [],
    styles: g.styles ?? [],
    formality: g.formality,
    material: g.material,
    brand: g.brand ?? undefined,
    notes: g.notes ?? undefined,
    imageStoragePath: g.image_path,
    imageUrl: signedMap.get(g.image_path) ?? "",
    originalStoragePath: g.original_image_path ?? undefined,
    originalImageUrl: g.original_image_path
      ? signedMap.get(g.original_image_path)
      : undefined,
    bgRemoved: g.bg_removed,
    studioEnhanced: Boolean(g.studio_enhanced),
    isDemo: false,
    isFavorite: g.is_favorite,
    status: g.is_wishlist ? "wishlist" : g.status,
    purchaseUrl: g.purchase_url ?? undefined,
    price:
      g.price !== null && g.price !== undefined && g.price !== ""
        ? Number(g.price)
        : undefined,
    createdAt: g.created_at,
  }));

  const outfits: Outfit[] = outfitRows.map((o) => ({
    id: o.id,
    ownerId: o.owner_id,
    createdByMemberId: o.created_by_member_id,
    name: o.name,
    occasion: o.occasion,
    season: o.season ?? undefined,
    garmentIds: o.garment_ids ?? [],
    aiReasoning: o.ai_reasoning ?? undefined,
    trendNote: o.trend_note ?? undefined,
    trendSources: o.trend_sources ?? undefined,
    previewStoragePath: o.preview_image_path ?? undefined,
    previewImageUrl: o.preview_image_path
      ? signedMap.get(o.preview_image_path)
      : undefined,
    isAiGenerated: o.is_ai_generated,
    isFavorite: o.is_favorite,
    createdAt: o.created_at,
  }));

  const suitcases: Suitcase[] = suitcaseRows.map((s) => ({
    id: s.id,
    ownerId: s.owner_id,
    name: s.name,
    destination: s.destination,
    days: s.days,
    weather: s.weather,
    luggageSize: s.luggage_size,
    activities: s.activities,
    garmentIds: s.garment_ids ?? [],
    packedGarmentIds: s.packed_garment_ids ?? [],
    dayPlans: Array.isArray(s.day_plans) ? s.day_plans : [],
    missingItems: s.missing_items ?? [],
    packingTips: s.packing_tips ?? [],
    summary: s.summary,
    createdAt: s.created_at,
  }));

  return { members, garments, outfits, suitcases };
}

export async function claimCloudMember(memberId: string): Promise<void> {
  const supabase = getSupabaseBrowserClient();
  const { error } = await supabase.rpc("claim_wardrobe_member", {
    p_member_id: memberId,
  });
  if (error) {
    throw new Error(error.message);
  }
}

export async function saveCloudMember(
  householdId: string,
  member: WardrobeMember
): Promise<WardrobeMember> {
  const supabase = getSupabaseBrowserClient();
  let tryOnPath = member.tryOnStoragePath ?? null;
  let tryOnUrl = member.tryOnPhotoUrl;

  if (!member.tryOnPhotoUrl) {
    if (member.tryOnStoragePath) {
      await supabase.storage
        .from(STORAGE_BUCKET)
        .remove([member.tryOnStoragePath]);
    }
    tryOnPath = null;
  } else if (member.tryOnPhotoUrl.startsWith("data:")) {
    tryOnPath = await uploadDataUrlToStorage(
      householdId,
      "members",
      `${member.id}-tryon`,
      member.tryOnPhotoUrl
    );
    const signedMap = await createSignedUrlMap([tryOnPath]);
    tryOnUrl = signedMap.get(tryOnPath) ?? member.tryOnPhotoUrl;
  }

  const { error } = await supabase
    .from("wardrobe_members")
    .update({
      name: member.name,
      style_notes: member.styleNotes,
      try_on_photo_path: tryOnPath,
    })
    .eq("id", member.id)
    .eq("household_id", householdId);

  if (error) {
    throw new Error(error.message);
  }

  return {
    ...member,
    tryOnPhotoUrl: tryOnUrl,
    tryOnStoragePath: tryOnPath ?? undefined,
  };
}

export async function saveCloudGarment(
  householdId: string,
  garment: Garment
): Promise<Garment> {
  const supabase = getSupabaseBrowserClient();
  const oldImagePath = garment.imageStoragePath ?? null;
  const oldOriginalPath = garment.originalStoragePath ?? null;
  let imagePath = oldImagePath ?? "";
  let imageUrl = garment.imageUrl;

  if (garment.imageUrl.startsWith("data:")) {
    imagePath = await uploadDataUrlToStorage(
      householdId,
      "garments",
      `${garment.id}-${Date.now()}`,
      garment.imageUrl
    );
    const signedMap = await createSignedUrlMap([imagePath]);
    imageUrl = signedMap.get(imagePath) ?? garment.imageUrl;
  }

  let originalPath = oldOriginalPath;
  let originalUrl = garment.originalImageUrl;

  if (garment.originalImageUrl?.startsWith("data:")) {
    originalPath = await uploadDataUrlToStorage(
      householdId,
      "garments",
      `${garment.id}-orig-${Date.now()}`,
      garment.originalImageUrl
    );
    const signedMap = await createSignedUrlMap([originalPath]);
    originalUrl = signedMap.get(originalPath) ?? garment.originalImageUrl;
  }

  const { error } = await supabase.from("garments").upsert({
    id: garment.id,
    household_id: householdId,
    owner_id: garment.ownerId,
    name: garment.name,
    category: garment.category,
    subcategory: garment.subcategory,
    primary_color: garment.primaryColor,
    primary_color_hex: garment.primaryColorHex,
    seasons: garment.seasons,
    styles: garment.styles,
    formality: Math.round(Math.min(5, Math.max(1, garment.formality))),
    material: garment.material,
    brand: garment.brand ?? null,
    notes: garment.notes ?? null,
    image_path: imagePath,
    original_image_path: originalPath,
    bg_removed: garment.bgRemoved,
    studio_enhanced: Boolean(garment.studioEnhanced),
    is_wishlist: garment.status === "wishlist",
    purchase_url: sanitizeHttpUrl(garment.purchaseUrl) ?? null,
    price:
      typeof garment.price === "number" &&
      Number.isFinite(garment.price) &&
      garment.price >= 0
        ? Number(garment.price.toFixed(2))
        : null,
    is_favorite: garment.isFavorite,
    status: garment.status === "wishlist" ? "active" : garment.status,
    created_at: garment.createdAt,
  });

  if (error) {
    throw new Error(error.message);
  }

  const stalePaths = Array.from(
    new Set(
      [oldImagePath, oldOriginalPath].filter(
        (p): p is string =>
          Boolean(p) && p !== imagePath && p !== originalPath
      )
    )
  );
  if (stalePaths.length > 0) {
    try {
      await supabase.storage.from(STORAGE_BUCKET).remove(stalePaths);
    } catch {
      // Best-effort cleanup; do not fail the save if removal fails
    }
  }

  return {
    ...garment,
    imageUrl,
    imageStoragePath: imagePath,
    originalImageUrl: originalUrl,
    originalStoragePath: originalPath ?? undefined,
    isDemo: false,
  };
}

export async function deleteCloudGarment(garment: Garment): Promise<void> {
  const supabase = getSupabaseBrowserClient();
  const { error } = await supabase
    .from("garments")
    .delete()
    .eq("id", garment.id);

  if (error) {
    throw new Error(error.message);
  }

  const toRemove = [garment.imageStoragePath, garment.originalStoragePath].filter(
    (p): p is string => Boolean(p)
  );
  if (toRemove.length > 0) {
    await supabase.storage.from(STORAGE_BUCKET).remove(toRemove);
  }
}

export async function saveCloudOutfit(
  householdId: string,
  outfit: Outfit
): Promise<Outfit> {
  const supabase = getSupabaseBrowserClient();
  const oldPreviewPath = outfit.previewStoragePath ?? null;
  let previewPath = oldPreviewPath;
  let previewUrl = outfit.previewImageUrl;

  if (!outfit.previewImageUrl) {
    previewPath = null;
    previewUrl = undefined;
  } else if (outfit.previewImageUrl.startsWith("data:")) {
    previewPath = await uploadDataUrlToStorage(
      householdId,
      "outfits",
      `${outfit.id}-${Date.now()}`,
      outfit.previewImageUrl
    );
    const signedMap = await createSignedUrlMap([previewPath]);
    previewUrl = signedMap.get(previewPath) ?? outfit.previewImageUrl;
  }

  const { error } = await supabase.from("outfits").upsert({
    id: outfit.id,
    household_id: householdId,
    owner_id: outfit.ownerId,
    created_by_member_id: outfit.createdByMemberId,
    name: outfit.name,
    occasion: outfit.occasion,
    season: outfit.season ?? null,
    garment_ids: outfit.garmentIds,
    ai_reasoning: outfit.aiReasoning ?? null,
    trend_note: outfit.trendNote ?? null,
    trend_sources: outfit.trendSources ?? null,
    preview_image_path: previewPath,
    is_ai_generated: outfit.isAiGenerated,
    is_favorite: outfit.isFavorite,
    created_at: outfit.createdAt,
  });

  if (error) {
    throw new Error(error.message);
  }

  if (oldPreviewPath && oldPreviewPath !== previewPath) {
    try {
      await supabase.storage.from(STORAGE_BUCKET).remove([oldPreviewPath]);
    } catch {
      // Best-effort cleanup; do not fail the save if removal fails
    }
  }

  return {
    ...outfit,
    previewImageUrl: previewUrl,
    previewStoragePath: previewPath ?? undefined,
  };
}

export async function deleteCloudOutfit(outfit: Outfit): Promise<void> {
  const supabase = getSupabaseBrowserClient();
  const { error } = await supabase.from("outfits").delete().eq("id", outfit.id);

  if (error) {
    throw new Error(error.message);
  }

  if (outfit.previewStoragePath) {
    await supabase.storage
      .from(STORAGE_BUCKET)
      .remove([outfit.previewStoragePath]);
  }
}

export async function saveCloudSuitcase(
  householdId: string,
  suitcase: Suitcase
): Promise<Suitcase> {
  const supabase = getSupabaseBrowserClient();
  const { error } = await supabase.from("suitcases").upsert({
    id: suitcase.id,
    household_id: householdId,
    owner_id: suitcase.ownerId,
    name: suitcase.name,
    destination: suitcase.destination,
    days: Math.round(Math.min(30, Math.max(1, suitcase.days))),
    weather: suitcase.weather,
    luggage_size: suitcase.luggageSize,
    activities: suitcase.activities,
    garment_ids: suitcase.garmentIds,
    packed_garment_ids: suitcase.packedGarmentIds,
    day_plans: suitcase.dayPlans,
    missing_items: suitcase.missingItems,
    packing_tips: suitcase.packingTips,
    summary: suitcase.summary,
    created_at: suitcase.createdAt,
  });

  if (error) {
    throw new Error(error.message);
  }

  return suitcase;
}

export async function deleteCloudSuitcase(suitcaseId: string): Promise<void> {
  const supabase = getSupabaseBrowserClient();
  const { error } = await supabase
    .from("suitcases")
    .delete()
    .eq("id", suitcaseId);

  if (error) {
    throw new Error(error.message);
  }
}

export async function migrateLocalDataToCloud(
  householdId: string,
  cloudMembers: WardrobeMember[],
  localMembers: WardrobeMember[],
  localGarments: Garment[],
  localOutfits: Outfit[],
  includeDemo: boolean,
  onProgress?: (done: number, total: number, label: string) => void
): Promise<{ migratedGarments: number; migratedOutfits: number }> {
  const garmentsToMigrate = includeDemo
    ? localGarments
    : localGarments.filter(
        (g) =>
          !(
            g.isDemo === true ||
            g.id.startsWith("g-m1-") ||
            g.id.startsWith("g-m2-")
          )
      );

  const memberMap = new Map<string, string>();
  if (cloudMembers[0]) {
    const localFirst = localMembers.find((m) => m.id === "member-1") ?? localMembers[0];
    memberMap.set(localFirst?.id ?? "member-1", cloudMembers[0].id);
  }
  if (cloudMembers[1]) {
    const localSecond = localMembers.find((m) => m.id === "member-2") ?? localMembers[1];
    memberMap.set(localSecond?.id ?? "member-2", cloudMembers[1].id);
  }

  const totalSteps = garmentsToMigrate.length + localOutfits.length + 1;
  let done = 0;

  onProgress?.(done, totalSteps, "Actualizando perfiles...");
  for (let i = 0; i < Math.min(2, cloudMembers.length); i++) {
    const cm = cloudMembers[i];
    const lm = localMembers[i];
    if (!lm) continue;
    await saveCloudMember(householdId, {
      ...cm,
      name: lm.name,
      styleNotes: lm.styleNotes,
      tryOnPhotoUrl: lm.tryOnPhotoUrl ?? cm.tryOnPhotoUrl,
    });
  }
  done += 1;

  const garmentIdMap = new Map<string, string>();
  let migratedGarments = 0;

  for (const g of garmentsToMigrate) {
    const newId = crypto.randomUUID();
    const mappedOwnerId = memberMap.get(g.ownerId) ?? cloudMembers[0]?.id;
    if (!mappedOwnerId) continue;

    onProgress?.(done, totalSteps, `Subiendo ${g.name}...`);
    await saveCloudGarment(householdId, {
      ...g,
      id: newId,
      ownerId: mappedOwnerId,
      imageStoragePath: undefined,
      originalStoragePath: undefined,
      isDemo: false,
    });
    garmentIdMap.set(g.id, newId);
    migratedGarments += 1;
    done += 1;
  }

  let migratedOutfits = 0;
  for (const o of localOutfits) {
    const mappedGarmentIds = o.garmentIds
      .map((oldId) => garmentIdMap.get(oldId))
      .filter((id): id is string => Boolean(id));
    if (mappedGarmentIds.length === 0) {
      done += 1;
      continue;
    }
    const mappedOwnerId = memberMap.get(o.ownerId) ?? cloudMembers[0]?.id;
    const mappedCreatorId =
      memberMap.get(o.createdByMemberId) ?? mappedOwnerId;
    if (!mappedOwnerId || !mappedCreatorId) {
      done += 1;
      continue;
    }

    onProgress?.(done, totalSteps, `Subiendo outfit ${o.name}...`);
    await saveCloudOutfit(householdId, {
      ...o,
      id: crypto.randomUUID(),
      ownerId: mappedOwnerId,
      createdByMemberId: mappedCreatorId,
      garmentIds: mappedGarmentIds,
      previewStoragePath: undefined,
    });
    migratedOutfits += 1;
    done += 1;
  }

  onProgress?.(totalSteps, totalSteps, "Migración completada");
  return { migratedGarments, migratedOutfits };
}

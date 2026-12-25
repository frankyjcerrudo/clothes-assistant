"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type {
  Garment,
  Outfit,
  Suitcase,
  WardrobeMember,
} from "@/types/wardrobe";
import { DEMO_GARMENTS, DEMO_MEMBERS } from "@/lib/storage/demo-data";
import {
  clearDemoGarments,
  deleteGarmentById,
  deleteOutfitById,
  deleteSuitcaseById,
  loadWardrobeState,
  resetToDemoData,
  saveGarment,
  saveMember,
  saveOutfit,
  saveSuitcase,
} from "@/lib/storage/indexeddb";
import {
  getSupabaseBrowserClient,
  isSupabaseConfigured,
} from "@/lib/supabase/client";
import { checkAiHealth } from "@/lib/ai/client";
import {
  claimCloudMember,
  createCloudHousehold,
  deleteCloudGarment,
  deleteCloudOutfit,
  deleteCloudSuitcase,
  fetchCurrentHousehold,
  joinCloudHousehold,
  loadCloudWardrobe,
  migrateLocalDataToCloud,
  saveCloudGarment,
  saveCloudMember,
  saveCloudOutfit,
  saveCloudSuitcase,
  type CloudHousehold,
} from "@/lib/storage/supabase-repo";

interface ToastMessage {
  id: number;
  text: string;
}

interface AuthUserSummary {
  id: string;
  email: string;
}

interface WardrobeContextValue {
  members: WardrobeMember[];
  garments: Garment[];
  outfits: Outfit[];
  suitcases: Suitcase[];
  activeScope: "all" | string;
  isLoading: boolean;
  isAddModalOpen: boolean;
  addModalInitialStatus: "active" | "wishlist";
  geminiConfigured: boolean;
  supabaseConfigured: boolean;
  healthChecked: boolean;
  storageMode: "local" | "cloud";
  authLoading: boolean;
  authUser: AuthUserSummary | null;
  currentMemberId: string | null;
  household: CloudHousehold | null;
  localPendingCount: number;
  setActiveScope: (scope: "all" | string) => void;
  claimMember: (memberId: string) => Promise<void>;
  openAddModal: (initialStatus?: "active" | "wishlist") => void;
  closeAddModal: () => void;
  addGarment: (garment: Garment) => Promise<void>;
  toggleFavorite: (garmentId: string) => Promise<void>;
  updateGarment: (garment: Garment) => Promise<Garment>;
  deleteGarment: (garmentId: string) => Promise<void>;
  addOutfit: (outfit: Outfit) => Promise<void>;
  updateOutfit: (outfit: Outfit) => Promise<void>;
  deleteOutfit: (outfitId: string) => Promise<void>;
  toggleOutfitFavorite: (outfitId: string) => Promise<void>;
  addSuitcase: (suitcase: Suitcase) => Promise<void>;
  updateSuitcase: (suitcase: Suitcase) => Promise<void>;
  deleteSuitcase: (suitcaseId: string) => Promise<void>;
  toggleSuitcasePackedItem: (
    suitcaseId: string,
    garmentId: string
  ) => Promise<void>;
  updateMember: (member: WardrobeMember) => Promise<void>;
  clearDemo: () => Promise<void>;
  resetDemo: () => Promise<void>;
  refreshHealth: () => Promise<void>;
  signInWithPassword: (
    email: string,
    password: string
  ) => Promise<{ error?: string }>;
  signUpWithPassword: (
    email: string,
    password: string
  ) => Promise<{ error?: string; needsEmailConfirmation?: boolean }>;
  signInWithGoogle: () => Promise<{ error?: string }>;
  signOut: () => Promise<void>;
  createHousehold: (
    name: string,
    member1Name: string,
    member2Name: string
  ) => Promise<{ error?: string }>;
  joinHousehold: (code: string) => Promise<{ error?: string }>;
  syncNow: () => Promise<void>;
  migrateLocalToCloud: (
    includeDemo: boolean,
    onProgress?: (done: number, total: number, label: string) => void
  ) => Promise<{ migratedGarments: number; migratedOutfits: number }>;
  notify: (text: string) => void;
}

const WardrobeContext = createContext<WardrobeContextValue | null>(null);

function isRealLocalGarment(g: Garment): boolean {
  return !(
    g.isDemo === true ||
    g.id.startsWith("g-m1-") ||
    g.id.startsWith("g-m2-")
  );
}

export function WardrobeProvider({ children }: { children: React.ReactNode }) {
  const [members, setMembers] = useState<WardrobeMember[]>(() =>
    isSupabaseConfigured() ? [] : DEMO_MEMBERS
  );
  const [garments, setGarments] = useState<Garment[]>(() =>
    isSupabaseConfigured() ? [] : DEMO_GARMENTS
  );
  const [outfits, setOutfits] = useState<Outfit[]>([]);
  const [suitcases, setSuitcases] = useState<Suitcase[]>([]);
  const [activeScope, setActiveScope] = useState<"all" | string>("all");
  const [isLoading, setIsLoading] = useState(true);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [addModalInitialStatus, setAddModalInitialStatus] = useState<
    "active" | "wishlist"
  >("active");

  const [geminiConfigured, setGeminiConfigured] = useState(false);
  const [supabaseConfigured, setSupabaseConfigured] = useState(
    isSupabaseConfigured()
  );
  const [healthChecked, setHealthChecked] = useState(false);

  const [authLoading, setAuthLoading] = useState(isSupabaseConfigured());
  const [authUser, setAuthUser] = useState<AuthUserSummary | null>(null);
  const [household, setHousehold] = useState<CloudHousehold | null>(null);
  const [localCache, setLocalCache] = useState<{
    members: WardrobeMember[];
    garments: Garment[];
    outfits: Outfit[];
    suitcases: Suitcase[];
  }>({ members: [], garments: [], outfits: [], suitcases: [] });

  const [toast, setToast] = useState<ToastMessage | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const realtimeRefreshTimerRef = useRef<number | null>(null);
  const scopeInitializedForUserRef = useRef<string | null>(null);
  const activeUserIdRef = useRef<string | null>(null);
  const householdIdRef = useRef<string | null>(null);

  const storageMode: "local" | "cloud" =
    supabaseConfigured && authUser && household ? "cloud" : "local";

  const currentMemberId = useMemo(() => {
    if (authUser) {
      const linked = members.find((m) => m.userId === authUser.id);
      if (linked) return linked.id;
    }
    return members[0]?.id ?? null;
  }, [authUser, members]);

  const localPendingCount = useMemo(
    () => localCache.garments.filter(isRealLocalGarment).length,
    [localCache.garments]
  );

  const notify = useCallback((text: string) => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToast({ id: Date.now(), text });
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 3400);
  }, []);

  const refreshHealth = useCallback(async () => {
    const configured = isSupabaseConfigured();
    setSupabaseConfigured(configured);
    if (!configured) {
      setGeminiConfigured(false);
      setHealthChecked(true);
      return;
    }
    try {
      const health = await checkAiHealth();
      setGeminiConfigured(health.geminiConfigured);
    } catch {
      setGeminiConfigured(false);
    } finally {
      setHealthChecked(true);
    }
  }, []);

  const loadLocal = useCallback(async () => {
    try {
      const state = await loadWardrobeState();
      setLocalCache(state);
      return state;
    } catch {
      const fallback = {
        members: DEMO_MEMBERS,
        garments: DEMO_GARMENTS,
        outfits: [] as Outfit[],
        suitcases: [] as Suitcase[],
      };
      setLocalCache(fallback);
      return fallback;
    }
  }, []);

  const loadCloudSession = useCallback(
    async (user: AuthUserSummary | null) => {
      setAuthUser(user);
      activeUserIdRef.current = user?.id ?? null;
      if (!user) {
        householdIdRef.current = null;
        scopeInitializedForUserRef.current = null;
        setHousehold(null);
        if (isSupabaseConfigured()) {
          setMembers([]);
          setGarments([]);
          setOutfits([]);
          setSuitcases([]);
        } else {
          const local = await loadLocal();
          setMembers(local.members);
          setGarments(local.garments);
          setOutfits(local.outfits);
          setSuitcases(local.suitcases);
        }
        setActiveScope("all");
        setAuthLoading(false);
        setIsLoading(false);
        return;
      }

      try {
        const hh = await fetchCurrentHousehold();
        setHousehold(hh);
        householdIdRef.current = hh?.id ?? null;
        if (hh) {
          const cloudState = await loadCloudWardrobe(hh.id);
          setMembers(cloudState.members);
          setGarments(cloudState.garments);
          setOutfits(cloudState.outfits);
          setSuitcases(cloudState.suitcases);
          const ownMember =
            cloudState.members.find((m) => m.userId === user.id) ??
            cloudState.members[0];
          if (scopeInitializedForUserRef.current !== user.id) {
            scopeInitializedForUserRef.current = user.id;
            setActiveScope(ownMember?.id ?? "all");
          } else {
            setActiveScope((prev) =>
              prev === "all" || cloudState.members.some((m) => m.id === prev)
                ? prev
                : ownMember?.id ?? "all"
            );
          }
        } else {
          const local = await loadLocal();
          setMembers(local.members);
          setGarments(local.garments);
          setOutfits(local.outfits);
          setSuitcases(local.suitcases);
        }
        void refreshHealth();
      } catch (err) {
        notify(
          err instanceof Error
            ? err.message
            : "No se pudo conectar con tu armario en la nube."
        );
      } finally {
        setAuthLoading(false);
        setIsLoading(false);
      }
    },
    [loadLocal, notify, refreshHealth]
  );

  // Initial load + auth subscription
  useEffect(() => {
    let mounted = true;
    void refreshHealth();
    void loadLocal().then((local) => {
      if (!mounted) return;
      if (!isSupabaseConfigured()) {
        setMembers(local.members);
        setGarments(local.garments);
        setOutfits(local.outfits);
        setSuitcases(local.suitcases);
        setIsLoading(false);
      }
    });

    if (!isSupabaseConfigured()) {
      setAuthLoading(false);
      return () => {
        mounted = false;
      };
    }

    const supabase = getSupabaseBrowserClient();

    // Show OAuth error returned in query/hash if any and clean the URL
    if (typeof window !== "undefined") {
      const searchParams = new URLSearchParams(window.location.search);
      const hashParams = new URLSearchParams(
        window.location.hash.startsWith("#")
          ? window.location.hash.slice(1)
          : window.location.hash
      );
      const oauthError =
        searchParams.get("error_description") ||
        hashParams.get("error_description");
      if (oauthError) {
        notify(`Error al iniciar sesión con Google: ${oauthError}`);
        window.history.replaceState({}, document.title, window.location.pathname);
      }
    }

    void supabase.auth.getUser().then(({ data }) => {
      if (!mounted) return;
      const user = data.user
        ? { id: data.user.id, email: data.user.email ?? "" }
        : null;
      void loadCloudSession(user);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (!mounted) return;
      if (
        event === "SIGNED_IN" &&
        typeof window !== "undefined" &&
        window.location.search.includes("code=")
      ) {
        window.history.replaceState({}, document.title, window.location.pathname);
      }
      if (
        event === "SIGNED_IN" ||
        event === "SIGNED_OUT" ||
        event === "USER_UPDATED"
      ) {
        const user = session?.user
          ? { id: session.user.id, email: session.user.email ?? "" }
          : null;
        // Avoid reloading state (and resetting open camera/upload modals) when
        // mobile browsers resume from the camera app and re-emit SIGNED_IN.
        if (
          event === "SIGNED_IN" &&
          user &&
          user.id === activeUserIdRef.current &&
          householdIdRef.current
        ) {
          return;
        }
        void loadCloudSession(user);
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, [loadCloudSession, loadLocal, notify, refreshHealth]);

  // Realtime sync between the couple's devices
  useEffect(() => {
    if (storageMode !== "cloud" || !household) return;

    const supabase = getSupabaseBrowserClient();
    const householdId = household.id;

    const scheduleRefresh = () => {
      if (realtimeRefreshTimerRef.current !== null) {
        window.clearTimeout(realtimeRefreshTimerRef.current);
      }
      realtimeRefreshTimerRef.current = window.setTimeout(() => {
        void loadCloudWardrobe(householdId)
          .then((cloudState) => {
            setMembers(cloudState.members);
            setGarments(cloudState.garments);
            setOutfits(cloudState.outfits);
            setSuitcases(cloudState.suitcases);
          })
          .catch(() => {
            // Silent retry on next event
          });
      }, 450);
    };

    const channel = supabase
      .channel(`household-${householdId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "garments",
          filter: `household_id=eq.${householdId}`,
        },
        scheduleRefresh
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "outfits",
          filter: `household_id=eq.${householdId}`,
        },
        scheduleRefresh
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "wardrobe_members",
          filter: `household_id=eq.${householdId}`,
        },
        scheduleRefresh
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "suitcases",
          filter: `household_id=eq.${householdId}`,
        },
        scheduleRefresh
      )
      .subscribe();

    return () => {
      if (realtimeRefreshTimerRef.current !== null) {
        window.clearTimeout(realtimeRefreshTimerRef.current);
        realtimeRefreshTimerRef.current = null;
      }
      void supabase.removeChannel(channel);
    };
  }, [household, storageMode]);

  const openAddModal = useCallback(
    (initialStatus: "active" | "wishlist" = "active") => {
      setAddModalInitialStatus(initialStatus);
      setIsAddModalOpen(true);
    },
    []
  );
  const closeAddModal = useCallback(() => setIsAddModalOpen(false), []);

  const addGarment = useCallback(
    async (garment: Garment) => {
      const normalized: Garment = {
        ...garment,
        id:
          /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
            garment.id
          )
            ? garment.id
            : crypto.randomUUID(),
      };
      setGarments((prev) => [normalized, ...prev]);

      if (storageMode === "cloud" && household) {
        try {
          const saved = await saveCloudGarment(household.id, normalized);
          setGarments((prev) =>
            prev.map((item) => (item.id === normalized.id ? saved : item))
          );
          const owner = members.find((m) => m.id === saved.ownerId);
          notify(
            owner
              ? `Prenda guardada en la nube (${owner.name})`
              : "Prenda guardada en la nube"
          );
        } catch (err) {
          setGarments((prev) =>
            prev.filter((item) => item.id !== normalized.id)
          );
          notify(
            err instanceof Error
              ? err.message
              : "No se pudo subir la prenda a Supabase."
          );
        }
        return;
      }

      try {
        await saveGarment(normalized);
        setLocalCache((prev) => ({
          ...prev,
          garments: [normalized, ...prev.garments],
        }));
        const owner = members.find((m) => m.id === normalized.ownerId);
        notify(
          owner
            ? `Prenda añadida al armario de ${owner.name}`
            : "Prenda añadida al armario"
        );
      } catch {
        notify("No se pudo guardar la prenda en el navegador.");
      }
    },
    [household, members, notify, storageMode]
  );

  const updateGarment = useCallback(
    async (updated: Garment): Promise<Garment> => {
      setGarments((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item))
      );

      if (storageMode === "cloud" && household) {
        try {
          const saved = await saveCloudGarment(household.id, updated);
          setGarments((prev) =>
            prev.map((item) => (item.id === updated.id ? saved : item))
          );
          return saved;
        } catch (err) {
          notify(
            err instanceof Error
              ? err.message
              : "No se pudo guardar el cambio en la nube."
          );
          return updated;
        }
      }

      try {
        await saveGarment(updated);
        setLocalCache((prev) => ({
          ...prev,
          garments: prev.garments.map((item) =>
            item.id === updated.id ? updated : item
          ),
        }));
      } catch {
        notify("No se pudo guardar el cambio en el navegador.");
      }
      return updated;
    },
    [household, notify, storageMode]
  );

  const toggleFavorite = useCallback(
    async (garmentId: string) => {
      const target = garments.find((g) => g.id === garmentId);
      if (!target) return;
      await updateGarment({ ...target, isFavorite: !target.isFavorite });
    },
    [garments, updateGarment]
  );

  const deleteGarment = useCallback(
    async (garmentId: string) => {
      const removed = garments.find((g) => g.id === garmentId);
      setGarments((prev) => prev.filter((item) => item.id !== garmentId));

      if (storageMode === "cloud" && removed) {
        try {
          await deleteCloudGarment(removed);
          notify(`Prenda eliminada: ${removed.name}`);
        } catch (err) {
          setGarments((prev) => [removed, ...prev]);
          notify(
            err instanceof Error
              ? err.message
              : "No se pudo eliminar la prenda."
          );
        }
        return;
      }

      try {
        await deleteGarmentById(garmentId);
        setLocalCache((prev) => ({
          ...prev,
          garments: prev.garments.filter((item) => item.id !== garmentId),
        }));
        if (removed) notify(`Prenda eliminada: ${removed.name}`);
      } catch {
        notify("No se pudo eliminar la prenda.");
      }
    },
    [garments, notify, storageMode]
  );

  const addOutfit = useCallback(
    async (outfit: Outfit) => {
      const normalized: Outfit = {
        ...outfit,
        id:
          /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
            outfit.id
          )
            ? outfit.id
            : crypto.randomUUID(),
      };
      setOutfits((prev) => [normalized, ...prev]);

      if (storageMode === "cloud" && household) {
        try {
          const saved = await saveCloudOutfit(household.id, normalized);
          setOutfits((prev) =>
            prev.map((item) => (item.id === normalized.id ? saved : item))
          );
          notify(`Outfit guardado en la nube: ${saved.name}`);
        } catch (err) {
          setOutfits((prev) =>
            prev.filter((item) => item.id !== normalized.id)
          );
          notify(
            err instanceof Error
              ? err.message
              : "No se pudo guardar el outfit en la nube."
          );
        }
        return;
      }

      try {
        await saveOutfit(normalized);
        setLocalCache((prev) => ({
          ...prev,
          outfits: [normalized, ...prev.outfits],
        }));
        notify(`Outfit guardado: ${normalized.name}`);
      } catch {
        notify("No se pudo guardar el outfit en el navegador.");
      }
    },
    [household, notify, storageMode]
  );

  const updateOutfit = useCallback(
    async (updated: Outfit) => {
      setOutfits((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item))
      );

      if (storageMode === "cloud" && household) {
        try {
          const saved = await saveCloudOutfit(household.id, updated);
          setOutfits((prev) =>
            prev.map((item) => (item.id === updated.id ? saved : item))
          );
        } catch (err) {
          notify(
            err instanceof Error
              ? err.message
              : "No se pudo actualizar el outfit en la nube."
          );
        }
        return;
      }

      try {
        await saveOutfit(updated);
        setLocalCache((prev) => ({
          ...prev,
          outfits: prev.outfits.map((item) =>
            item.id === updated.id ? updated : item
          ),
        }));
      } catch {
        notify("No se pudo actualizar el outfit.");
      }
    },
    [household, notify, storageMode]
  );

  const deleteOutfit = useCallback(
    async (outfitId: string) => {
      const removed = outfits.find((o) => o.id === outfitId);
      setOutfits((prev) => prev.filter((item) => item.id !== outfitId));

      if (storageMode === "cloud" && removed) {
        try {
          await deleteCloudOutfit(removed);
          notify(`Outfit eliminado: ${removed.name}`);
        } catch (err) {
          setOutfits((prev) => [removed, ...prev]);
          notify(
            err instanceof Error
              ? err.message
              : "No se pudo eliminar el outfit."
          );
        }
        return;
      }

      try {
        await deleteOutfitById(outfitId);
        setLocalCache((prev) => ({
          ...prev,
          outfits: prev.outfits.filter((item) => item.id !== outfitId),
        }));
        if (removed) notify(`Outfit eliminado: ${removed.name}`);
      } catch {
        notify("No se pudo eliminar el outfit.");
      }
    },
    [notify, outfits, storageMode]
  );

  const toggleOutfitFavorite = useCallback(
    async (outfitId: string) => {
      const target = outfits.find((o) => o.id === outfitId);
      if (!target) return;
      await updateOutfit({ ...target, isFavorite: !target.isFavorite });
    },
    [outfits, updateOutfit]
  );

  const addSuitcase = useCallback(
    async (suitcase: Suitcase) => {
      const normalized: Suitcase = {
        ...suitcase,
        id:
          /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
            suitcase.id
          )
            ? suitcase.id
            : crypto.randomUUID(),
      };
      setSuitcases((prev) => [normalized, ...prev]);

      if (storageMode === "cloud" && household) {
        try {
          const saved = await saveCloudSuitcase(household.id, normalized);
          setSuitcases((prev) =>
            prev.map((item) => (item.id === normalized.id ? saved : item))
          );
          notify(`Maleta guardada: ${saved.name}`);
        } catch (err) {
          setSuitcases((prev) =>
            prev.filter((item) => item.id !== normalized.id)
          );
          notify(
            err instanceof Error
              ? err.message
              : "No se pudo guardar la maleta en la nube."
          );
        }
        return;
      }

      try {
        await saveSuitcase(normalized);
        setLocalCache((prev) => ({
          ...prev,
          suitcases: [normalized, ...prev.suitcases],
        }));
        notify(`Maleta guardada: ${normalized.name}`);
      } catch {
        notify("No se pudo guardar la maleta en el navegador.");
      }
    },
    [household, notify, storageMode]
  );

  const updateSuitcase = useCallback(
    async (updated: Suitcase) => {
      setSuitcases((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item))
      );

      if (storageMode === "cloud" && household) {
        try {
          const saved = await saveCloudSuitcase(household.id, updated);
          setSuitcases((prev) =>
            prev.map((item) => (item.id === updated.id ? saved : item))
          );
        } catch (err) {
          notify(
            err instanceof Error
              ? err.message
              : "No se pudo actualizar la maleta en la nube."
          );
        }
        return;
      }

      try {
        await saveSuitcase(updated);
        setLocalCache((prev) => ({
          ...prev,
          suitcases: prev.suitcases.map((item) =>
            item.id === updated.id ? updated : item
          ),
        }));
      } catch {
        notify("No se pudo actualizar la maleta.");
      }
    },
    [household, notify, storageMode]
  );

  const deleteSuitcase = useCallback(
    async (suitcaseId: string) => {
      const removed = suitcases.find((s) => s.id === suitcaseId);
      setSuitcases((prev) => prev.filter((item) => item.id !== suitcaseId));

      if (storageMode === "cloud") {
        try {
          await deleteCloudSuitcase(suitcaseId);
          if (removed) notify(`Maleta eliminada: ${removed.name}`);
        } catch (err) {
          if (removed) setSuitcases((prev) => [removed, ...prev]);
          notify(
            err instanceof Error
              ? err.message
              : "No se pudo eliminar la maleta."
          );
        }
        return;
      }

      try {
        await deleteSuitcaseById(suitcaseId);
        setLocalCache((prev) => ({
          ...prev,
          suitcases: prev.suitcases.filter((item) => item.id !== suitcaseId),
        }));
        if (removed) notify(`Maleta eliminada: ${removed.name}`);
      } catch {
        notify("No se pudo eliminar la maleta.");
      }
    },
    [notify, storageMode, suitcases]
  );

  const toggleSuitcasePackedItem = useCallback(
    async (suitcaseId: string, garmentId: string) => {
      const target = suitcases.find((s) => s.id === suitcaseId);
      if (!target) return;
      const isPacked = target.packedGarmentIds.includes(garmentId);
      const nextPacked = isPacked
        ? target.packedGarmentIds.filter((id) => id !== garmentId)
        : [...target.packedGarmentIds, garmentId];
      await updateSuitcase({ ...target, packedGarmentIds: nextPacked });
    },
    [suitcases, updateSuitcase]
  );

  const updateMember = useCallback(
    async (updated: WardrobeMember) => {
      setMembers((prev) =>
        prev.map((m) => (m.id === updated.id ? updated : m))
      );

      if (storageMode === "cloud" && household) {
        try {
          const saved = await saveCloudMember(household.id, updated);
          setMembers((prev) =>
            prev.map((m) => (m.id === updated.id ? saved : m))
          );
        } catch (err) {
          notify(
            err instanceof Error
              ? err.message
              : "No se pudo actualizar el perfil en la nube."
          );
        }
        return;
      }

      try {
        await saveMember(updated);
        setLocalCache((prev) => ({
          ...prev,
          members: prev.members.map((m) => (m.id === updated.id ? updated : m)),
        }));
      } catch {
        notify("No se pudo actualizar el perfil.");
      }
    },
    [household, notify, storageMode]
  );

  const clearDemo = useCallback(async () => {
    try {
      const remaining = await clearDemoGarments();
      setLocalCache((prev) => ({ ...prev, garments: remaining }));
      if (storageMode === "local") {
        setGarments(remaining);
      }
      notify("Prendas de ejemplo eliminadas.");
    } catch {
      notify("No se pudieron quitar las prendas de ejemplo.");
    }
  }, [notify, storageMode]);

  const resetDemo = useCallback(async () => {
    try {
      const state = await resetToDemoData();
      const fullLocal = {
        ...state,
        outfits: [] as Outfit[],
        suitcases: [] as Suitcase[],
      };
      setLocalCache(fullLocal);
      if (storageMode === "local") {
        setMembers(state.members);
        setGarments(state.garments);
        setActiveScope("all");
      }
      notify("Se han restaurado las 10 prendas de ejemplo en local.");
    } catch {
      notify("No se pudieron restaurar los datos de ejemplo.");
    }
  }, [notify, storageMode]);

  const signInWithPassword = useCallback(
    async (email: string, password: string) => {
      try {
        const supabase = getSupabaseBrowserClient();
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (error) return { error: error.message };
        return {};
      } catch (err) {
        return {
          error:
            err instanceof Error ? err.message : "Error al iniciar sesión.",
        };
      }
    },
    []
  );

  const signUpWithPassword = useCallback(
    async (email: string, password: string) => {
      try {
        const supabase = getSupabaseBrowserClient();
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
        });
        if (error) return { error: error.message };
        return { needsEmailConfirmation: !data.session };
      } catch (err) {
        return {
          error: err instanceof Error ? err.message : "Error al crear la cuenta.",
        };
      }
    },
    []
  );

  const signInWithGoogle = useCallback(async () => {
    try {
      const supabase = getSupabaseBrowserClient();
      const basePath = process.env.NEXT_PUBLIC_BASE_PATH?.trim() || "";
      const redirectTo = `${window.location.origin}${basePath}/`;
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo,
          queryParams: {
            prompt: "select_account",
          },
        },
      });
      if (error) return { error: error.message };
      return {};
    } catch (err) {
      return {
        error:
          err instanceof Error
            ? err.message
            : "Error al iniciar sesión con Google.",
      };
    }
  }, []);

  const signOut = useCallback(async () => {
    try {
      const supabase = getSupabaseBrowserClient();
      await supabase.auth.signOut();
      notify("Sesión cerrada. Estás en modo local.");
    } catch {
      notify("No se pudo cerrar la sesión.");
    }
  }, [notify]);

  const claimMember = useCallback(
    async (memberId: string) => {
      if (storageMode !== "cloud" || !authUser) return;
      try {
        await claimCloudMember(memberId);
        setMembers((prev) =>
          prev.map((m) => ({
            ...m,
            userId:
              m.id === memberId
                ? authUser.id
                : m.userId === authUser.id
                  ? undefined
                  : m.userId,
          }))
        );
        setActiveScope(memberId);
        const target = members.find((m) => m.id === memberId);
        notify(
          target
            ? `Tu cuenta ahora abrirá el armario de ${target.name} por defecto.`
            : "Perfil asociado a tu cuenta."
        );
      } catch (err) {
        notify(
          err instanceof Error ? err.message : "No se pudo asociar el perfil."
        );
      }
    },
    [authUser, members, notify, storageMode]
  );

  const createHousehold = useCallback(
    async (name: string, member1Name: string, member2Name: string) => {
      try {
        const hh = await createCloudHousehold(name, member1Name, member2Name);
        setHousehold(hh);
        householdIdRef.current = hh.id;
        const cloudState = await loadCloudWardrobe(hh.id);
        setMembers(cloudState.members);
        setGarments(cloudState.garments);
        setOutfits(cloudState.outfits);
        setSuitcases(cloudState.suitcases);
        const ownMember =
          cloudState.members.find((m) => m.userId === activeUserIdRef.current) ??
          cloudState.members[0];
        if (activeUserIdRef.current) {
          scopeInitializedForUserRef.current = activeUserIdRef.current;
        }
        setActiveScope(ownMember?.id ?? "all");
        notify(`Hogar creado: ${hh.name}`);
        return {};
      } catch (err) {
        return {
          error:
            err instanceof Error ? err.message : "No se pudo crear el hogar.",
        };
      }
    },
    [notify]
  );

  const joinHousehold = useCallback(
    async (code: string) => {
      try {
        const hh = await joinCloudHousehold(code);
        setHousehold(hh);
        householdIdRef.current = hh.id;
        const cloudState = await loadCloudWardrobe(hh.id);
        setMembers(cloudState.members);
        setGarments(cloudState.garments);
        setOutfits(cloudState.outfits);
        setSuitcases(cloudState.suitcases);
        const ownMember =
          cloudState.members.find((m) => m.userId === activeUserIdRef.current) ??
          cloudState.members[0];
        if (activeUserIdRef.current) {
          scopeInitializedForUserRef.current = activeUserIdRef.current;
        }
        setActiveScope(ownMember?.id ?? "all");
        notify(`Te has unido a ${hh.name}`);
        return {};
      } catch (err) {
        return {
          error:
            err instanceof Error
              ? err.message
              : "Código de invitación no válido.",
        };
      }
    },
    [notify]
  );

  const syncNow = useCallback(async () => {
    if (!household) return;
    try {
      const cloudState = await loadCloudWardrobe(household.id);
      setMembers(cloudState.members);
      setGarments(cloudState.garments);
      setOutfits(cloudState.outfits);
      setSuitcases(cloudState.suitcases);
      notify("Armario sincronizado con la nube.");
    } catch (err) {
      notify(
        err instanceof Error ? err.message : "Error al sincronizar con Supabase."
      );
    }
  }, [household, notify]);

  const migrateLocalToCloud = useCallback(
    async (
      includeDemo: boolean,
      onProgress?: (done: number, total: number, label: string) => void
    ) => {
      if (!household) {
        throw new Error("Conecta primero tu hogar en la nube.");
      }
      const local = await loadLocal();
      const result = await migrateLocalDataToCloud(
        household.id,
        members,
        local.members,
        local.garments,
        local.outfits,
        includeDemo,
        onProgress
      );
      const cloudState = await loadCloudWardrobe(household.id);
      setMembers(cloudState.members);
      setGarments(cloudState.garments);
      setOutfits(cloudState.outfits);
      setSuitcases(cloudState.suitcases);
      notify(
        `Migración lista: ${result.migratedGarments} prendas y ${result.migratedOutfits} outfits subidos.`
      );
      return result;
    },
    [household, loadLocal, members, notify]
  );

  return (
    <WardrobeContext.Provider
      value={{
        members,
        garments,
        outfits,
        suitcases,
        activeScope,
        isLoading,
        isAddModalOpen,
        addModalInitialStatus,
        geminiConfigured,
        supabaseConfigured,
        healthChecked,
        storageMode,
        authLoading,
        authUser,
        currentMemberId,
        household,
        localPendingCount,
        setActiveScope,
        claimMember,
        openAddModal,
        closeAddModal,
        addGarment,
        toggleFavorite,
        updateGarment,
        deleteGarment,
        addOutfit,
        updateOutfit,
        deleteOutfit,
        toggleOutfitFavorite,
        addSuitcase,
        updateSuitcase,
        deleteSuitcase,
        toggleSuitcasePackedItem,
        updateMember,
        clearDemo,
        resetDemo,
        refreshHealth,
        signInWithPassword,
        signUpWithPassword,
        signInWithGoogle,
        signOut,
        createHousehold,
        joinHousehold,
        syncNow,
        migrateLocalToCloud,
        notify,
      }}
    >
      {children}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed left-1/2 bottom-[calc(76px+env(safe-area-inset-bottom,0px))] lg:bottom-6 -translate-x-1/2 z-50 px-4 py-2.5 rounded-[8px] border border-[var(--border)] bg-[var(--primary)] text-[var(--primary-ink)] text-[13px] font-medium whitespace-nowrap max-w-[calc(100vw-24px)] truncate"
        >
          {toast.text}
        </div>
      )}
    </WardrobeContext.Provider>
  );
}

export function useWardrobe() {
  const ctx = useContext(WardrobeContext);
  if (!ctx) {
    throw new Error("useWardrobe debe usarse dentro de WardrobeProvider");
  }
  return ctx;
}

"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import type { Garment, WardrobeMember } from "@/types/wardrobe";
import { DEMO_GARMENTS, DEMO_MEMBERS } from "@/lib/storage/demo-data";
import {
  clearDemoGarments,
  deleteGarmentById,
  loadWardrobeState,
  resetToDemoData,
  saveGarment,
  saveMember,
} from "@/lib/storage/indexeddb";

interface ToastMessage {
  id: number;
  text: string;
}

interface WardrobeContextValue {
  members: WardrobeMember[];
  garments: Garment[];
  activeScope: "all" | string;
  isLoading: boolean;
  isAddModalOpen: boolean;
  setActiveScope: (scope: "all" | string) => void;
  openAddModal: () => void;
  closeAddModal: () => void;
  addGarment: (garment: Garment) => Promise<void>;
  toggleFavorite: (garmentId: string) => Promise<void>;
  updateGarment: (garment: Garment) => Promise<void>;
  deleteGarment: (garmentId: string) => Promise<void>;
  updateMember: (member: WardrobeMember) => Promise<void>;
  clearDemo: () => Promise<void>;
  resetDemo: () => Promise<void>;
  notify: (text: string) => void;
}

const WardrobeContext = createContext<WardrobeContextValue | null>(null);

export function WardrobeProvider({ children }: { children: React.ReactNode }) {
  const [members, setMembers] = useState<WardrobeMember[]>(DEMO_MEMBERS);
  const [garments, setGarments] = useState<Garment[]>(DEMO_GARMENTS);
  const [activeScope, setActiveScope] = useState<"all" | string>("all");
  const [isLoading, setIsLoading] = useState(true);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const notify = useCallback((text: string) => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToast({ id: Date.now(), text });
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 3200);
  }, []);

  useEffect(() => {
    let mounted = true;
    loadWardrobeState()
      .then((state) => {
        if (!mounted) return;
        setMembers(state.members);
        setGarments(state.garments);
      })
      .catch(() => {
        if (!mounted) return;
        setMembers(DEMO_MEMBERS);
        setGarments(DEMO_GARMENTS);
      })
      .finally(() => {
        if (mounted) setIsLoading(false);
      });

    return () => {
      mounted = false;
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const openAddModal = useCallback(() => setIsAddModalOpen(true), []);
  const closeAddModal = useCallback(() => setIsAddModalOpen(false), []);

  const addGarment = useCallback(
    async (garment: Garment) => {
      setGarments((prev) => [garment, ...prev]);
      try {
        await saveGarment(garment);
        const owner = members.find((m) => m.id === garment.ownerId);
        notify(
          owner
            ? `Prenda añadida al armario de ${owner.name}`
            : "Prenda añadida al armario"
        );
      } catch {
        notify("No se pudo guardar la prenda en el navegador.");
      }
    },
    [members, notify]
  );

  const updateGarment = useCallback(
    async (updated: Garment) => {
      setGarments((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item))
      );
      try {
        await saveGarment(updated);
      } catch {
        notify("No se pudo guardar el cambio en el navegador.");
      }
    },
    [notify]
  );

  const toggleFavorite = useCallback(
    async (garmentId: string) => {
      const target = garments.find((g) => g.id === garmentId);
      if (!target) return;
      const updated: Garment = { ...target, isFavorite: !target.isFavorite };
      await updateGarment(updated);
    },
    [garments, updateGarment]
  );

  const deleteGarment = useCallback(
    async (garmentId: string) => {
      const removed = garments.find((g) => g.id === garmentId);
      setGarments((prev) => prev.filter((item) => item.id !== garmentId));
      try {
        await deleteGarmentById(garmentId);
        if (removed) {
          notify(`Prenda eliminada: ${removed.name}`);
        }
      } catch {
        notify("No se pudo eliminar la prenda.");
      }
    },
    [garments, notify]
  );

  const updateMember = useCallback(
    async (updated: WardrobeMember) => {
      setMembers((prev) =>
        prev.map((m) => (m.id === updated.id ? updated : m))
      );
      try {
        await saveMember(updated);
      } catch {
        notify("No se pudo actualizar el perfil.");
      }
    },
    [notify]
  );

  const clearDemo = useCallback(async () => {
    try {
      const remaining = await clearDemoGarments();
      setGarments(remaining);
      notify("Prendas de ejemplo eliminadas.");
    } catch {
      notify("No se pudieron quitar las prendas de ejemplo.");
    }
  }, [notify]);

  const resetDemo = useCallback(async () => {
    try {
      const state = await resetToDemoData();
      setMembers(state.members);
      setGarments(state.garments);
      setActiveScope("all");
      notify("Se han restaurado las 10 prendas de ejemplo.");
    } catch {
      notify("No se pudieron restaurar los datos de ejemplo.");
    }
  }, [notify]);

  return (
    <WardrobeContext.Provider
      value={{
        members,
        garments,
        activeScope,
        isLoading,
        isAddModalOpen,
        setActiveScope,
        openAddModal,
        closeAddModal,
        addGarment,
        toggleFavorite,
        updateGarment,
        deleteGarment,
        updateMember,
        clearDemo,
        resetDemo,
        notify,
      }}
    >
      {children}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed left-1/2 bottom-[calc(76px+env(safe-area-inset-bottom,0px))] lg:bottom-6 -translate-x-1/2 z-50 px-4 py-2.5 rounded-[8px] border border-[var(--border)] bg-[var(--primary)] text-[var(--primary-ink)] text-[13px] font-medium whitespace-nowrap"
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

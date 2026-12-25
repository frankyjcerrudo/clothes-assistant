"use client";

import React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Briefcase,
  Layers,
  Plus,
  Settings,
  Shirt,
  Sparkles,
  Users,
} from "lucide-react";
import { MEMBER_TONE_STYLES } from "@/types/wardrobe";
import { useWardrobe } from "./WardrobeProvider";
import { AddGarmentModal } from "./AddGarmentModal";

const NAV_ITEMS = [
  { href: "/", label: "Armario", icon: Shirt },
  { href: "/stylist", label: "Estilista", icon: Sparkles },
  { href: "/outfits", label: "Outfits", icon: Layers },
  { href: "/suitcase", label: "Maleta", icon: Briefcase },
  { href: "/settings", label: "Ajustes", icon: Settings },
] as const;

function BrandMark() {
  return (
    <svg
      width="24"
      height="24"
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect width="32" height="32" rx="7" fill="var(--primary)" />
      <path
        d="M16 10.2c0-1.2 1-2.1 2.2-2.1 1.1 0 2 .8 2 1.9 0 .9-.5 1.5-1.4 1.9l-2.8 1.2v2.1"
        stroke="#F7F6F3"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M16 15.2 7.4 21.1c-.8.5-.4 1.8.6 1.8h16c1 0 1.4-1.3.6-1.8L16 15.2Z"
        stroke="#F7F6F3"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <line
        x1="10.8"
        y1="24.9"
        x2="21.2"
        y2="24.9"
        stroke="#78A894"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const {
    members,
    garments,
    activeScope,
    storageMode,
    supabaseConfigured,
    authUser,
    household,
    setActiveScope,
    openAddModal,
  } = useWardrobe();

  const isOnWardrobe = pathname === "/";

  const handleSelectScope = (scope: "all" | string) => {
    setActiveScope(scope);
    if (!isOnWardrobe) {
      router.push("/");
    }
  };

  const totalCount = garments.filter(
    (g) => g.status !== "archived" && g.status !== "wishlist"
  ).length;
  const countFor = (memberId: string) =>
    garments.filter(
      (g) =>
        g.ownerId === memberId &&
        g.status !== "archived" &&
        g.status !== "wishlist"
    ).length;

  return (
    <div className="min-h-[100dvh] flex flex-col lg:flex-row bg-[var(--ground)]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-[236px] lg:shrink-0 lg:sticky lg:top-0 lg:h-[100dvh] border-r border-[var(--border)] bg-[var(--ground)] px-4 py-5">
        <Link
          href="/"
          className="flex items-center gap-2.5 px-2 mb-7 text-[var(--text)]"
        >
          <BrandMark />
          <span className="font-serif text-[23px] leading-none tracking-[-0.01em]">
            Vestidor
          </span>
        </Link>

        {/* Primary Action */}
        <button
          type="button"
          onClick={() => openAddModal()}
          className="pressable hover-primary w-full h-9 px-3 mb-6 rounded-[6px] bg-[var(--primary)] text-[var(--primary-ink)] text-[13px] font-medium flex items-center justify-center gap-2 cursor-pointer"
        >
          <Plus className="w-4 h-4" strokeWidth={1.75} />
          <span>Añadir prenda</span>
        </button>

        {/* Wardrobe Scope Switcher */}
        <div className="mb-6">
          <p className="px-2 mb-2 text-[12px] font-medium text-[var(--faint)]">
            Armarios
          </p>
          <div className="flex flex-col gap-0.5">
            <button
              type="button"
              onClick={() => handleSelectScope("all")}
              className={`pressable hover-surface w-full h-[34px] px-2.5 rounded-[6px] flex items-center justify-between text-[13px] cursor-pointer ${
                isOnWardrobe && activeScope === "all"
                  ? "bg-[var(--active)] text-[var(--text)] font-medium"
                  : activeScope === "all"
                    ? "text-[var(--text)] font-medium"
                    : "text-[var(--muted)]"
              }`}
            >
              <span className="flex items-center gap-2 min-w-0">
                <Users className="w-4 h-4 shrink-0" strokeWidth={1.5} />
                <span className="truncate">Ambos</span>
              </span>
              <span className="num text-[12px] text-[var(--faint)]">
                {totalCount}
              </span>
            </button>

            {members.map((member) => {
              const tone = MEMBER_TONE_STYLES[member.tone];
              const isSelected = activeScope === member.id;
              const initial = member.name.trim().charAt(0).toUpperCase() || "?";
              return (
                <button
                  key={member.id}
                  type="button"
                  onClick={() => handleSelectScope(member.id)}
                  className={`pressable hover-surface w-full h-[34px] px-2.5 rounded-[6px] flex items-center justify-between text-[13px] cursor-pointer ${
                    isOnWardrobe && isSelected
                      ? "bg-[var(--active)] text-[var(--text)] font-medium"
                      : isSelected
                        ? "text-[var(--text)] font-medium"
                        : "text-[var(--muted)]"
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-5 h-5 rounded-full text-[11px] font-semibold flex items-center justify-center shrink-0"
                      style={{ backgroundColor: tone.bg, color: tone.ink }}
                    >
                      {initial}
                    </span>
                    <span className="truncate">{member.name}</span>
                  </span>
                  <span className="num text-[12px] text-[var(--faint)]">
                    {countFor(member.id)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Navigation */}
        <nav aria-label="Navegación principal" className="flex flex-col gap-0.5">
          <p className="px-2 mb-2 text-[12px] font-medium text-[var(--faint)]">
            Secciones
          </p>
          {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
            const active =
              href === "/" ? pathname === "/" : pathname.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                className={`pressable hover-surface h-[34px] px-2.5 rounded-[6px] flex items-center gap-2.5 text-[14px] ${
                  active
                    ? "bg-[var(--active)] text-[var(--text)] font-medium"
                    : "text-[var(--muted)]"
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" strokeWidth={1.5} />
                <span>{label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="mt-auto pt-4 px-2 border-t border-[var(--rule)]">
          <p className="text-[12px] font-medium text-[var(--muted)]">
            {storageMode === "cloud" && household
              ? household.name
              : "Clothes Assistant"}
          </p>
          {storageMode === "cloud" ? (
            <p className="text-[11px] font-medium text-[var(--accent)] mt-0.5">
              Nube · Sincronizado
            </p>
          ) : (
            <Link
              href="/settings"
              className="block text-[11px] text-[var(--faint)] mt-0.5 underline underline-offset-2"
            >
              {authUser && !household
                ? "Sesión iniciada · Crear hogar"
                : supabaseConfigured
                  ? "Modo local · Conectar nube"
                  : "Modo local · Fase 5"}
            </Link>
          )}
        </div>
      </aside>

      {/* Mobile Top Header */}
      <header className="lg:hidden sticky top-0 z-30 bg-[var(--ground)] border-b border-[var(--border)] safe-top">
        <div className="h-[52px] px-4 flex items-center justify-between gap-2">
          <Link href="/" className="flex items-center gap-2 shrink-0">
            <BrandMark />
            <span className="font-serif text-[21px] leading-none text-[var(--text)]">
              Vestidor
            </span>
          </Link>

          <div
            role="group"
            aria-label="Seleccionar armario"
            className="flex items-center bg-[var(--raised)] border border-[var(--border)] rounded-[6px] p-0.5"
          >
            <button
              type="button"
              onClick={() => handleSelectScope("all")}
              className={`pressable h-7 px-2.5 rounded-[4px] text-[12px] whitespace-nowrap cursor-pointer ${
                activeScope === "all"
                  ? "bg-[var(--surface)] text-[var(--text)] font-medium border border-[var(--border)]"
                  : "text-[var(--muted)] border border-transparent"
              }`}
            >
              Ambos
            </button>
            {members.map((member) => {
              const isSelected = activeScope === member.id;
              return (
                <button
                  key={member.id}
                  type="button"
                  onClick={() => handleSelectScope(member.id)}
                  className={`pressable h-7 px-2.5 rounded-[4px] text-[12px] whitespace-nowrap cursor-pointer max-w-[84px] truncate ${
                    isSelected
                      ? "bg-[var(--surface)] text-[var(--text)] font-medium border border-[var(--border)]"
                      : "text-[var(--muted)] border border-transparent"
                  }`}
                >
                  {member.name}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 min-w-0 pb-[calc(76px+env(safe-area-inset-bottom,0px))] lg:pb-12">
        <div className="max-w-[1160px] mx-auto px-4 sm:px-6 lg:px-8 pt-6 lg:pt-8">
          {children}
        </div>
      </main>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Navegación móvil"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-[var(--surface)] border-t border-[var(--border)] safe-bottom"
      >
        <div className="grid grid-cols-5 h-[60px]">
          {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
            const active =
              href === "/" ? pathname === "/" : pathname.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                className={`pressable flex flex-col items-center justify-center gap-1 min-h-[44px] text-[11px] ${
                  active
                    ? "text-[var(--text)] font-semibold"
                    : "text-[var(--muted)] font-normal"
                }`}
              >
                <Icon
                  className="w-[18px] h-[18px]"
                  strokeWidth={active ? 1.9 : 1.5}
                />
                <span>{label}</span>
              </Link>
            );
          })}
        </div>
      </nav>

      <AddGarmentModal />
    </div>
  );
}

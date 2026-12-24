"use client";

import React, { useState } from "react";
import {
  Check,
  Cloud,
  Copy,
  LogOut,
  RefreshCw,
  Upload,
} from "lucide-react";
import { useWardrobe } from "./WardrobeProvider";

export function CloudSyncCard() {
  const {
    supabaseConfigured,
    storageMode,
    authLoading,
    authUser,
    household,
    localPendingCount,
    signInWithPassword,
    signUpWithPassword,
    signInWithGoogle,
    signOut,
    createHousehold,
    joinHousehold,
    syncNow,
    migrateLocalToCloud,
    notify,
  } = useWardrobe();

  const [authTab, setAuthTab] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authInfo, setAuthInfo] = useState<string | null>(null);

  const [householdName, setHouseholdName] = useState("Nuestro Vestidor");
  const [member1Name, setMember1Name] = useState("Él");
  const [member2Name, setMember2Name] = useState("Ella");
  const [inviteInput, setInviteInput] = useState("");
  const [hhSubmitting, setHhSubmitting] = useState(false);
  const [hhError, setHhError] = useState<string | null>(null);

  const [copiedCode, setCopiedCode] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [includeDemo, setIncludeDemo] = useState(false);
  const [migrating, setMigrating] = useState(false);
  const [migrateLabel, setMigrateLabel] = useState("");
  const [migratePct, setMigratePct] = useState(0);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthSubmitting(true);
    setAuthError(null);
    setAuthInfo(null);

    if (authTab === "signin") {
      const res = await signInWithPassword(email, password);
      if (res.error) setAuthError(res.error);
    } else {
      const res = await signUpWithPassword(email, password);
      if (res.error) {
        setAuthError(res.error);
      } else if (res.needsEmailConfirmation) {
        setAuthInfo(
          "Cuenta creada. Revisa tu correo para confirmar la dirección y después inicia sesión."
        );
        setAuthTab("signin");
      }
    }
    setAuthSubmitting(false);
  };

  const handleGoogleSignIn = async () => {
    setGoogleLoading(true);
    setAuthError(null);
    setAuthInfo(null);
    const res = await signInWithGoogle();
    if (res.error) {
      setAuthError(res.error);
      setGoogleLoading(false);
    }
  };

  const handleCreateHousehold = async (e: React.FormEvent) => {
    e.preventDefault();
    setHhSubmitting(true);
    setHhError(null);
    const res = await createHousehold(householdName, member1Name, member2Name);
    if (res.error) setHhError(res.error);
    setHhSubmitting(false);
  };

  const handleJoinHousehold = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteInput.trim()) return;
    setHhSubmitting(true);
    setHhError(null);
    const res = await joinHousehold(inviteInput);
    if (res.error) setHhError(res.error);
    setHhSubmitting(false);
  };

  const handleCopyInvite = async () => {
    if (!household?.inviteCode) return;
    try {
      await navigator.clipboard.writeText(household.inviteCode);
      setCopiedCode(true);
      notify("Código de invitación copiado.");
      window.setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      notify(`Código: ${household.inviteCode}`);
    }
  };

  const handleSync = async () => {
    setIsSyncing(true);
    await syncNow();
    setIsSyncing(false);
  };

  const handleMigrate = async () => {
    setMigrating(true);
    setMigratePct(5);
    setMigrateLabel("Preparando migración...");
    try {
      await migrateLocalToCloud(includeDemo, (done, total, label) => {
        const pct = total > 0 ? Math.round((done / total) * 100) : 100;
        setMigratePct(pct);
        setMigrateLabel(label);
      });
    } catch (err) {
      notify(err instanceof Error ? err.message : "Error migrando datos.");
    } finally {
      setMigrating(false);
    }
  };

  return (
    <section className="rounded-[8px] border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6 flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Cloud className="w-4 h-4 text-[var(--accent)]" strokeWidth={1.7} />
          <h2 className="text-[16px] font-semibold text-[var(--text)]">
            Sincronización en la nube (Supabase)
          </h2>
        </div>

        <span
          className={`text-[11px] font-medium px-2 py-0.5 rounded-[4px] whitespace-nowrap ${
            storageMode === "cloud"
              ? "bg-[var(--accent-soft)] text-[var(--accent)]"
              : authUser
                ? "bg-[#fffbeb] text-[#73510d] border border-[#e5d9b8]"
                : supabaseConfigured
                  ? "bg-[var(--raised)] text-[var(--muted)] border border-[var(--border)]"
                  : "bg-[#fffbeb] text-[#73510d] border border-[#e5d9b8]"
          }`}
        >
          {storageMode === "cloud"
            ? "Sincronizado"
            : authUser
              ? "Falta crear o unirse al hogar"
              : supabaseConfigured
                ? "Modo local (sin sesión)"
                : "Pendiente de claves"}
        </span>
      </div>

      {!supabaseConfigured ? (
        <p className="text-[13px] leading-[1.5] text-[var(--muted)]">
          Añade <code className="font-mono">NEXT_PUBLIC_SUPABASE_URL</code> y{" "}
          <code className="font-mono">NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY</code>{" "}
          en <code className="font-mono">.env.local</code> y reinicia el
          servidor para activar la sincronización entre los dos móviles.
        </p>
      ) : authLoading ? (
        <div className="h-14 rounded-[6px] bg-[var(--raised)]" />
      ) : !authUser ? (
        <div className="flex flex-col gap-4">
          <p className="text-[13px] text-[var(--muted)]">
            Inicia sesión o crea vuestras cuentas para compartir el mismo armario
            y las mismas fotos en tiempo real desde cualquier móvil o PC.
          </p>

          <button
            type="button"
            disabled={googleLoading || authSubmitting}
            onClick={() => void handleGoogleSignIn()}
            className="pressable hover-surface w-full sm:w-auto sm:self-start h-10 px-4 rounded-[6px] border border-[var(--control)] bg-[var(--surface)] text-[14px] font-medium text-[var(--text)] flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-50"
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              aria-hidden="true"
              className="shrink-0"
            >
              <path
                fill="#4285F4"
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
              />
              <path
                fill="#34A853"
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
              />
              <path
                fill="#FBBC05"
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
              />
              <path
                fill="#EA4335"
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
              />
            </svg>
            <span>
              {googleLoading ? "Redirigiendo a Google..." : "Continuar con Google"}
            </span>
          </button>

          <div className="flex items-center gap-3 text-[12px] text-[var(--faint)]">
            <span className="h-px flex-1 bg-[var(--rule)]" />
            <span>o con correo y contraseña</span>
            <span className="h-px flex-1 bg-[var(--rule)]" />
          </div>

          <div className="flex items-center gap-4 border-b border-[var(--rule)]">
            <button
              type="button"
              onClick={() => {
                setAuthTab("signin");
                setAuthError(null);
              }}
              className={`pb-2 text-[13px] border-b-2 -mb-px cursor-pointer ${
                authTab === "signin"
                  ? "border-[var(--primary)] text-[var(--text)] font-medium"
                  : "border-transparent text-[var(--muted)]"
              }`}
            >
              Iniciar sesión
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthTab("signup");
                setAuthError(null);
              }}
              className={`pb-2 text-[13px] border-b-2 -mb-px cursor-pointer ${
                authTab === "signup"
                  ? "border-[var(--primary)] text-[var(--text)] font-medium"
                  : "border-transparent text-[var(--muted)]"
              }`}
            >
              Crear cuenta
            </button>
          </div>

          <form
            onSubmit={handleAuthSubmit}
            className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-3 items-end"
          >
            <div>
              <label
                htmlFor="sb-email"
                className="block text-[12px] font-medium text-[var(--muted)] mb-1"
              >
                Correo electrónico
              </label>
              <input
                id="sb-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="tu@correo.com"
                className="w-full h-10 px-3 rounded-[6px] border border-[var(--control)] bg-[var(--surface)] text-[14px] text-[var(--text)]"
              />
            </div>

            <div>
              <label
                htmlFor="sb-password"
                className="block text-[12px] font-medium text-[var(--muted)] mb-1"
              >
                Contraseña
              </label>
              <input
                id="sb-password"
                type="password"
                required
                minLength={6}
                autoComplete={
                  authTab === "signin" ? "current-password" : "new-password"
                }
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Mínimo 6 caracteres"
                className="w-full h-10 px-3 rounded-[6px] border border-[var(--control)] bg-[var(--surface)] text-[14px] text-[var(--text)]"
              />
            </div>

            <button
              type="submit"
              disabled={authSubmitting}
              className="pressable hover-primary h-10 px-4 rounded-[6px] bg-[var(--primary)] text-[var(--primary-ink)] text-[13px] font-medium cursor-pointer disabled:opacity-50"
            >
              {authSubmitting
                ? "Enviando..."
                : authTab === "signin"
                  ? "Entrar"
                  : "Registrarme"}
            </button>
          </form>

          {authError && (
            <p className="text-[12px] text-[var(--negative)] bg-[var(--negative-soft)] border border-[#e7c5c2] rounded-[6px] px-3 py-2">
              {authError}
            </p>
          )}
          {authInfo && (
            <p className="text-[12px] text-[var(--accent)] bg-[var(--accent-soft)] rounded-[6px] px-3 py-2">
              {authInfo}
            </p>
          )}
        </div>
      ) : !household ? (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[13px] text-[var(--muted)]">
            <span>
              Sesión iniciada como{" "}
              <strong className="text-[var(--text)] font-medium">
                {authUser.email}
              </strong>
            </span>
            <button
              type="button"
              onClick={() => void signOut()}
              className="text-[12px] font-medium text-[var(--negative)] cursor-pointer"
            >
              Cerrar sesión
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <form
              onSubmit={handleCreateHousehold}
              className="rounded-[8px] border border-[var(--border)] bg-[var(--ground)] p-4 flex flex-col gap-3"
            >
              <h3 className="text-[14px] font-semibold text-[var(--text)]">
                Crear nuestro hogar
              </h3>
              <div>
                <label
                  htmlFor="hh-name"
                  className="block text-[12px] text-[var(--muted)] mb-1"
                >
                  Nombre del armario
                </label>
                <input
                  id="hh-name"
                  type="text"
                  value={householdName}
                  onChange={(e) => setHouseholdName(e.target.value)}
                  className="w-full h-9 px-3 rounded-[6px] border border-[var(--control)] bg-[var(--surface)] text-[14px] text-[var(--text)]"
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label
                    htmlFor="hh-m1"
                    className="block text-[12px] text-[var(--muted)] mb-1"
                  >
                    Perfil 1
                  </label>
                  <input
                    id="hh-m1"
                    type="text"
                    value={member1Name}
                    onChange={(e) => setMember1Name(e.target.value)}
                    className="w-full h-9 px-3 rounded-[6px] border border-[var(--control)] bg-[var(--surface)] text-[14px] text-[var(--text)]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="hh-m2"
                    className="block text-[12px] text-[var(--muted)] mb-1"
                  >
                    Perfil 2
                  </label>
                  <input
                    id="hh-m2"
                    type="text"
                    value={member2Name}
                    onChange={(e) => setMember2Name(e.target.value)}
                    className="w-full h-9 px-3 rounded-[6px] border border-[var(--control)] bg-[var(--surface)] text-[14px] text-[var(--text)]"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={hhSubmitting}
                className="pressable hover-primary mt-1 h-9 px-4 rounded-[6px] bg-[var(--primary)] text-[var(--primary-ink)] text-[13px] font-medium cursor-pointer disabled:opacity-50"
              >
                {hhSubmitting ? "Creando..." : "Crear hogar compartido"}
              </button>
            </form>

            <form
              onSubmit={handleJoinHousehold}
              className="rounded-[8px] border border-[var(--border)] bg-[var(--ground)] p-4 flex flex-col gap-3"
            >
              <h3 className="text-[14px] font-semibold text-[var(--text)]">
                Unirme con código de invitación
              </h3>
              <p className="text-[12px] text-[var(--muted)]">
                Si tu pareja ya creó el hogar, pega aquí su código para ver y
                editar el mismo armario.
              </p>
              <div>
                <label
                  htmlFor="hh-code"
                  className="block text-[12px] text-[var(--muted)] mb-1"
                >
                  Código
                </label>
                <input
                  id="hh-code"
                  type="text"
                  required
                  value={inviteInput}
                  onChange={(e) => setInviteInput(e.target.value.toUpperCase())}
                  placeholder="VEST-A1B2C3"
                  className="w-full h-9 px-3 rounded-[6px] border border-[var(--control)] bg-[var(--surface)] text-[14px] text-[var(--text)] uppercase tracking-[0.04em]"
                />
              </div>
              <button
                type="submit"
                disabled={hhSubmitting}
                className="pressable hover-surface mt-auto h-9 px-4 rounded-[6px] border border-[var(--control)] bg-[var(--surface)] text-[13px] font-medium text-[var(--text)] cursor-pointer disabled:opacity-50"
              >
                {hhSubmitting ? "Conectando..." : "Unirme al hogar"}
              </button>
            </form>
          </div>

          {hhError && (
            <p className="text-[12px] text-[var(--negative)] bg-[var(--negative-soft)] border border-[#e7c5c2] rounded-[6px] px-3 py-2">
              {hhError}
            </p>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-[8px] border border-[var(--border)] bg-[var(--ground)] p-4">
            <div>
              <p className="text-[12px] text-[var(--faint)]">Hogar activo</p>
              <p className="text-[15px] font-semibold text-[var(--text)] mt-0.5">
                {household.name}
              </p>
              <p className="text-[12px] text-[var(--muted)] mt-0.5 truncate">
                {authUser.email}
              </p>
            </div>

            <div className="flex flex-col sm:items-end justify-center gap-1.5">
              <p className="text-[12px] text-[var(--faint)]">
                Código para invitar a tu pareja
              </p>
              <div className="flex items-center gap-2">
                <code className="px-2.5 py-1 rounded-[5px] border border-[var(--control)] bg-[var(--surface)] text-[13px] font-semibold tracking-[0.05em] text-[var(--text)]">
                  {household.inviteCode}
                </code>
                <button
                  type="button"
                  onClick={() => void handleCopyInvite()}
                  className="pressable hover-surface h-8 px-2.5 rounded-[5px] border border-[var(--control)] bg-[var(--surface)] text-[12px] font-medium text-[var(--text)] inline-flex items-center gap-1 cursor-pointer"
                >
                  {copiedCode ? (
                    <>
                      <Check className="w-3.5 h-3.5" strokeWidth={1.8} />
                      <span>Copiado</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" strokeWidth={1.6} />
                      <span>Copiar</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <button
              type="button"
              onClick={() => void handleSync()}
              disabled={isSyncing}
              className="pressable hover-surface h-9 px-3.5 rounded-[6px] border border-[var(--control)] bg-[var(--surface)] text-[13px] font-medium text-[var(--text)] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className="w-4 h-4" strokeWidth={1.6} />
              <span>{isSyncing ? "Sincronizando..." : "Sincronizar ahora"}</span>
            </button>

            <button
              type="button"
              onClick={() => void signOut()}
              className="pressable hover-danger h-9 px-3 rounded-[6px] text-[13px] font-medium text-[var(--negative)] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-4 h-4" strokeWidth={1.6} />
              <span>Cerrar sesión</span>
            </button>
          </div>

          {/* Local -> Cloud Migration (only shown when local real items exist) */}
          {localPendingCount > 0 && (
            <div className="pt-3 border-t border-[var(--rule)] flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-[13px] font-medium text-[var(--text)]">
                    Migración desde este navegador ({localPendingCount} prendas
                    reales detectadas)
                  </p>
                  <p className="text-[12px] text-[var(--muted)]">
                    Sube las prendas y outfits que guardaste antes en local al
                    hogar compartido en la nube.
                  </p>
                </div>

                <button
                  type="button"
                  disabled={migrating}
                  onClick={() => void handleMigrate()}
                  className="pressable hover-primary h-9 px-3.5 rounded-[6px] bg-[var(--primary)] text-[var(--primary-ink)] text-[13px] font-medium inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
                >
                  <Upload className="w-4 h-4" strokeWidth={1.6} />
                  <span>{migrating ? "Subiendo..." : "Subir a la nube"}</span>
                </button>
              </div>

              <label className="flex items-center gap-2 text-[12px] text-[var(--muted)] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={includeDemo}
                  onChange={(e) => setIncludeDemo(e.target.checked)}
                  className="w-4 h-4 accent-[var(--accent)]"
                />
                <span>Incluir también las prendas de ejemplo</span>
              </label>

              {migrating && (
                <div className="rounded-[6px] border border-[var(--border)] bg-[var(--ground)] p-3">
                  <div className="flex items-center justify-between gap-2 text-[12px] mb-1.5">
                    <span className="text-[var(--text)] truncate">
                      {migrateLabel}
                    </span>
                    <span className="num text-[var(--muted)]">
                      {migratePct}%
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-[var(--active)] overflow-hidden">
                    <div
                      className="h-full bg-[var(--accent)] transition-all duration-200"
                      style={{ width: `${Math.max(4, migratePct)}%` }}
                    />
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}

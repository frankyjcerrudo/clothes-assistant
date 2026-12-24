"use client";

import React, { useState } from "react";
import { LogOut } from "lucide-react";
import { useWardrobe } from "./WardrobeProvider";

function BrandMarkLarge() {
  return (
    <svg
      width="32"
      height="32"
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect width="32" height="32" rx="8" fill="var(--primary)" />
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

function GoogleIcon() {
  return (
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
  );
}

export function AuthGate({ children }: { children: React.ReactNode }) {
  const {
    supabaseConfigured,
    authLoading,
    authUser,
    household,
    signInWithGoogle,
    signInWithPassword,
    signUpWithPassword,
    signOut,
    createHousehold,
    joinHousehold,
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

  if (!supabaseConfigured) {
    return <>{children}</>;
  }

  if (authLoading) {
    return (
      <div className="min-h-[100dvh] flex flex-col items-center justify-center bg-[var(--ground)] px-6 safe-top safe-bottom">
        <div className="flex items-center gap-3">
          <BrandMarkLarge />
          <span className="font-serif text-[32px] leading-none text-[var(--text)]">
            Vestidor
          </span>
        </div>
        <p className="mt-3 text-[13px] text-[var(--muted)]">
          Cargando tu vestidor...
        </p>
      </div>
    );
  }

  if (!authUser) {
    const handleGoogle = async () => {
      setGoogleLoading(true);
      setAuthError(null);
      setAuthInfo(null);
      const res = await signInWithGoogle();
      if (res.error) {
        setAuthError(res.error);
        setGoogleLoading(false);
      }
    };

    const handleEmailSubmit = async (e: React.FormEvent) => {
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
            "Cuenta creada. Revisa tu correo para confirmarla y después inicia sesión."
          );
          setAuthTab("signin");
        }
      }
      setAuthSubmitting(false);
    };

    return (
      <div className="min-h-[100dvh] flex items-center justify-center bg-[var(--ground)] px-4 py-10 safe-top safe-bottom">
        <div className="w-full max-w-[420px] rounded-[10px] border border-[var(--border)] bg-[var(--surface)] p-6 sm:p-8 flex flex-col gap-5">
          <div className="flex flex-col items-center text-center">
            <BrandMarkLarge />
            <h1 className="mt-3 font-serif text-[34px] leading-[1.05] text-[var(--text)]">
              Vestidor
            </h1>
            <p className="mt-1.5 text-[14px] text-[var(--muted)]">
              Vuestro armario compartido con estilista IA.
            </p>
          </div>

          <button
            type="button"
            disabled={googleLoading || authSubmitting}
            onClick={() => void handleGoogle()}
            className="pressable hover-surface w-full h-11 px-4 rounded-[6px] border border-[var(--control)] bg-[var(--surface)] text-[14px] font-medium text-[var(--text)] flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-50"
          >
            <GoogleIcon />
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

          <form onSubmit={handleEmailSubmit} className="flex flex-col gap-3.5">
            <div>
              <label
                htmlFor="gate-email"
                className="block text-[12px] font-medium text-[var(--muted)] mb-1"
              >
                Correo electrónico
              </label>
              <input
                id="gate-email"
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
                htmlFor="gate-password"
                className="block text-[12px] font-medium text-[var(--muted)] mb-1"
              >
                Contraseña
              </label>
              <input
                id="gate-password"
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
              disabled={authSubmitting || googleLoading}
              className="pressable hover-primary mt-1 w-full h-10 px-4 rounded-[6px] bg-[var(--primary)] text-[var(--primary-ink)] text-[14px] font-medium cursor-pointer disabled:opacity-50"
            >
              {authSubmitting
                ? "Entrando..."
                : authTab === "signin"
                  ? "Entrar"
                  : "Crear cuenta"}
            </button>
          </form>

          {authError && (
            <p className="text-[12px] leading-[1.4] text-[var(--negative)] bg-[var(--negative-soft)] border border-[#e7c5c2] rounded-[6px] px-3 py-2">
              {authError}
            </p>
          )}
          {authInfo && (
            <p className="text-[12px] leading-[1.4] text-[var(--accent)] bg-[var(--accent-soft)] rounded-[6px] px-3 py-2">
              {authInfo}
            </p>
          )}
        </div>
      </div>
    );
  }

  if (!household) {
    const handleCreate = async (e: React.FormEvent) => {
      e.preventDefault();
      setHhSubmitting(true);
      setHhError(null);
      const res = await createHousehold(householdName, member1Name, member2Name);
      if (res.error) setHhError(res.error);
      setHhSubmitting(false);
    };

    const handleJoin = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!inviteInput.trim()) return;
      setHhSubmitting(true);
      setHhError(null);
      const res = await joinHousehold(inviteInput);
      if (res.error) setHhError(res.error);
      setHhSubmitting(false);
    };

    return (
      <div className="min-h-[100dvh] flex flex-col bg-[var(--ground)] px-4 py-8 safe-top safe-bottom">
        <div className="w-full max-w-[780px] mx-auto flex flex-col gap-6 my-auto">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <BrandMarkLarge />
              <span className="font-serif text-[26px] leading-none text-[var(--text)]">
                Vestidor
              </span>
            </div>

            <div className="flex items-center gap-3 text-[13px]">
              <span className="text-[var(--muted)] truncate max-w-[200px]">
                {authUser.email}
              </span>
              <button
                type="button"
                onClick={() => void signOut()}
                className="pressable hover-danger h-8 px-2.5 rounded-[6px] text-[12px] font-medium text-[var(--negative)] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" strokeWidth={1.6} />
                <span>Salir</span>
              </button>
            </div>
          </div>

          <div>
            <h1 className="text-[24px] leading-[1.2] font-semibold tracking-[-0.02em] text-[var(--text)]">
              Configura vuestro armario
            </h1>
            <p className="mt-1 text-[14px] text-[var(--muted)]">
              Crea un hogar nuevo para empezar o únete al de tu pareja con su
              código de invitación.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <form
              onSubmit={handleCreate}
              className="rounded-[8px] border border-[var(--border)] bg-[var(--surface)] p-5 flex flex-col gap-3.5"
            >
              <h2 className="text-[16px] font-semibold text-[var(--text)]">
                Crear nuestro hogar
              </h2>
              <div>
                <label
                  htmlFor="gate-hh-name"
                  className="block text-[12px] font-medium text-[var(--muted)] mb-1"
                >
                  Nombre del armario
                </label>
                <input
                  id="gate-hh-name"
                  type="text"
                  value={householdName}
                  onChange={(e) => setHouseholdName(e.target.value)}
                  className="w-full h-10 px-3 rounded-[6px] border border-[var(--control)] bg-[var(--surface)] text-[14px] text-[var(--text)]"
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label
                    htmlFor="gate-hh-m1"
                    className="block text-[12px] font-medium text-[var(--muted)] mb-1"
                  >
                    Perfil 1
                  </label>
                  <input
                    id="gate-hh-m1"
                    type="text"
                    value={member1Name}
                    onChange={(e) => setMember1Name(e.target.value)}
                    className="w-full h-10 px-3 rounded-[6px] border border-[var(--control)] bg-[var(--surface)] text-[14px] text-[var(--text)]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="gate-hh-m2"
                    className="block text-[12px] font-medium text-[var(--muted)] mb-1"
                  >
                    Perfil 2
                  </label>
                  <input
                    id="gate-hh-m2"
                    type="text"
                    value={member2Name}
                    onChange={(e) => setMember2Name(e.target.value)}
                    className="w-full h-10 px-3 rounded-[6px] border border-[var(--control)] bg-[var(--surface)] text-[14px] text-[var(--text)]"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={hhSubmitting}
                className="pressable hover-primary mt-1 h-10 px-4 rounded-[6px] bg-[var(--primary)] text-[var(--primary-ink)] text-[13px] font-medium cursor-pointer disabled:opacity-50"
              >
                {hhSubmitting ? "Creando..." : "Crear hogar compartido"}
              </button>
            </form>

            <form
              onSubmit={handleJoin}
              className="rounded-[8px] border border-[var(--border)] bg-[var(--surface)] p-5 flex flex-col gap-3.5"
            >
              <h2 className="text-[16px] font-semibold text-[var(--text)]">
                Unirme con código de invitación
              </h2>
              <p className="text-[13px] text-[var(--muted)]">
                Si tu pareja ya creó el hogar, pega aquí su código para acceder
                al mismo armario sincronizado.
              </p>
              <div>
                <label
                  htmlFor="gate-hh-code"
                  className="block text-[12px] font-medium text-[var(--muted)] mb-1"
                >
                  Código
                </label>
                <input
                  id="gate-hh-code"
                  type="text"
                  required
                  value={inviteInput}
                  onChange={(e) => setInviteInput(e.target.value.toUpperCase())}
                  placeholder="VEST-A1B2C3"
                  className="w-full h-10 px-3 rounded-[6px] border border-[var(--control)] bg-[var(--surface)] text-[14px] text-[var(--text)] uppercase tracking-[0.04em]"
                />
              </div>
              <button
                type="submit"
                disabled={hhSubmitting}
                className="pressable hover-surface mt-auto h-10 px-4 rounded-[6px] border border-[var(--control)] bg-[var(--surface)] text-[13px] font-medium text-[var(--text)] cursor-pointer disabled:opacity-50"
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
      </div>
    );
  }

  return <>{children}</>;
}

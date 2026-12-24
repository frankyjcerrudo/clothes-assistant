import type { Metadata, Viewport } from "next";
import { Instrument_Serif, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { WardrobeProvider } from "@/components/WardrobeProvider";
import { AppShell } from "@/components/AppShell";
import { AuthGate } from "@/components/AuthGate";
import { ServiceWorkerRegistrar } from "@/components/ServiceWorkerRegistrar";

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-plus-jakarta-sans",
  display: "swap",
});

const instrumentSerif = Instrument_Serif({
  subsets: ["latin"],
  weight: ["400"],
  variable: "--font-instrument-serif",
  display: "swap",
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
  themeColor: "#F7F6F3",
};

export const metadata: Metadata = {
  title: "Vestidor — Clothes Assistant",
  description:
    "Armario virtual compartido para dos. Organiza vuestras prendas y preparad combinaciones.",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Vestidor",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="es"
      className={`${plusJakartaSans.variable} ${instrumentSerif.variable}`}
    >
      <body className="antialiased">
        <ServiceWorkerRegistrar />
        <WardrobeProvider>
          <AuthGate>
            <AppShell>{children}</AppShell>
          </AuthGate>
        </WardrobeProvider>
      </body>
    </html>
  );
}

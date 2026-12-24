import type { MetadataRoute } from "next";

export const dynamic = "force-static";

const basePath = process.env.NEXT_PUBLIC_BASE_PATH?.trim() || "";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Vestidor — Armario Virtual",
    short_name: "Vestidor",
    description:
      "Armario virtual compartido para dos con recorte de fondo y estilista IA.",
    start_url: `${basePath}/`,
    display: "standalone",
    background_color: "#F7F6F3",
    theme_color: "#F7F6F3",
    orientation: "portrait-primary",
    lang: "es",
    icons: [
      {
        src: `${basePath}/icons/icon-192.png`,
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: `${basePath}/icons/icon-512.png`,
        sizes: "512x512",
        type: "image/png",
      },
      {
        src: `${basePath}/icons/icon-512.png`,
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
      {
        src: `${basePath}/icons/icon.svg`,
        sizes: "any",
        type: "image/svg+xml",
      },
    ],
  };
}

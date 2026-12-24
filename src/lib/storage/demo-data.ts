import type { Garment, WardrobeMember } from "@/types/wardrobe";

function svgDataUrl(body: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 300" width="240" height="300">${body}</svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

// Flat-lay editorial vector illustrations (replace automatically when uploading real photos in Phase 3)
const ILLUSTRATIONS = {
  oxfordShirt: svgDataUrl(`
    <path d="M84 52 L106 42 L120 56 L134 42 L156 52 L198 84 L182 114 L162 100 L162 246 L78 246 L78 100 L58 114 L42 84 Z" fill="#DCE6F0" stroke="#2D3744" stroke-width="2.5" stroke-linejoin="round"/>
    <path d="M84 52 L108 78 L120 56 L132 78 L156 52" fill="#EDF2F7" stroke="#2D3744" stroke-width="2" stroke-linejoin="round"/>
    <line x1="120" y1="56" x2="120" y2="246" stroke="#2D3744" stroke-width="1.8"/>
    <circle cx="120" cy="96" r="2.6" fill="#5A6B7C"/>
    <circle cx="120" cy="128" r="2.6" fill="#5A6B7C"/>
    <circle cx="120" cy="160" r="2.6" fill="#5A6B7C"/>
    <circle cx="120" cy="192" r="2.6" fill="#5A6B7C"/>
    <circle cx="120" cy="224" r="2.6" fill="#5A6B7C"/>
    <path d="M134 106 H156 V130 Q145 136 134 130 Z" fill="none" stroke="#6E8094" stroke-width="1.8"/>
    <path d="M52 108 L40 166 L60 171 L74 116" fill="#DCE6F0" stroke="#2D3744" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M188 108 L200 166 L180 171 L166 116" fill="#DCE6F0" stroke="#2D3744" stroke-width="2.2" stroke-linejoin="round"/>
  `),
  navyKnit: svgDataUrl(`
    <path d="M78 56 Q120 72 162 56 L204 90 L196 198 L174 198 L168 118 L166 238 L74 238 L72 118 L66 198 L44 198 L36 90 Z" fill="#233042" stroke="#151C26" stroke-width="2.5" stroke-linejoin="round"/>
    <path d="M84 56 Q120 82 156 56" fill="none" stroke="#3B4D66" stroke-width="6" stroke-linecap="round"/>
    <rect x="74" y="226" width="92" height="14" rx="2" fill="#1C2635" stroke="#151C26" stroke-width="1.8"/>
    <line x1="88" y1="227" x2="88" y2="239" stroke="#36465C" stroke-width="1.6"/>
    <line x1="104" y1="227" x2="104" y2="239" stroke="#36465C" stroke-width="1.6"/>
    <line x1="120" y1="227" x2="120" y2="239" stroke="#36465C" stroke-width="1.6"/>
    <line x1="136" y1="227" x2="136" y2="239" stroke="#36465C" stroke-width="1.6"/>
    <line x1="152" y1="227" x2="152" y2="239" stroke="#36465C" stroke-width="1.6"/>
    <rect x="44" y="186" width="22" height="12" fill="#1C2635" stroke="#151C26" stroke-width="1.8"/>
    <rect x="174" y="186" width="22" height="12" fill="#1C2635" stroke="#151C26" stroke-width="1.8"/>
  `),
  stoneChino: svgDataUrl(`
    <path d="M74 44 H166 L176 254 H136 L120 116 L104 254 H64 Z" fill="#C9BCA6" stroke="#4D4539" stroke-width="2.5" stroke-linejoin="round"/>
    <rect x="74" y="44" width="92" height="18" fill="#BFB097" stroke="#4D4539" stroke-width="2"/>
    <line x1="120" y1="44" x2="120" y2="112" stroke="#4D4539" stroke-width="1.8"/>
    <circle cx="114" cy="53" r="3" fill="#4D4539"/>
    <path d="M74 66 Q94 82 98 104" fill="none" stroke="#6E6352" stroke-width="1.8"/>
    <path d="M166 66 Q146 82 142 104" fill="none" stroke="#6E6352" stroke-width="1.8"/>
    <rect x="92" y="44" width="6" height="18" fill="#9E9079"/>
    <rect x="142" y="44" width="6" height="18" fill="#9E9079"/>
    <line x1="65" y1="242" x2="103" y2="242" stroke="#6E6352" stroke-width="1.8"/>
    <line x1="137" y1="242" x2="175" y2="242" stroke="#6E6352" stroke-width="1.8"/>
  `),
  oliveCoat: svgDataUrl(`
    <path d="M84 42 L120 62 L156 42 L198 76 L208 190 L182 192 L170 114 L176 260 H64 L70 114 L58 192 L32 190 L42 76 Z" fill="#495443" stroke="#242B21" stroke-width="2.5" stroke-linejoin="round"/>
    <path d="M84 42 L106 118 L120 62 L134 118 L156 42" fill="#3C4637" stroke="#242B21" stroke-width="2" stroke-linejoin="round"/>
    <line x1="120" y1="118" x2="120" y2="260" stroke="#242B21" stroke-width="2"/>
    <circle cx="106" cy="146" r="4" fill="#242B21"/>
    <circle cx="134" cy="146" r="4" fill="#242B21"/>
    <circle cx="106" cy="184" r="4" fill="#242B21"/>
    <circle cx="134" cy="184" r="4" fill="#242B21"/>
    <rect x="78" y="196" width="28" height="7" rx="1.5" fill="#3C4637" stroke="#242B21" stroke-width="1.6"/>
    <rect x="134" y="196" width="28" height="7" rx="1.5" fill="#3C4637" stroke="#242B21" stroke-width="1.6"/>
  `),
  whiteSneakers: svgDataUrl(`
    <g transform="translate(18, 92)">
      <path d="M18 76 C22 44 46 32 76 36 C100 40 120 58 154 64 C178 68 188 78 188 94 L188 106 L16 106 Z" fill="#F8F7F4" stroke="#363532" stroke-width="2.5" stroke-linejoin="round"/>
      <path d="M14 96 H190 L188 112 H16 Z" fill="#E6E2DA" stroke="#363532" stroke-width="2.2" stroke-linejoin="round"/>
      <line x1="94" y1="45" x2="112" y2="57" stroke="#8F8B82" stroke-width="2.4" stroke-linecap="round"/>
      <line x1="104" y1="51" x2="122" y2="63" stroke="#8F8B82" stroke-width="2.4" stroke-linecap="round"/>
      <line x1="116" y1="57" x2="132" y2="68" stroke="#8F8B82" stroke-width="2.4" stroke-linecap="round"/>
      <path d="M36 52 Q52 68 78 62" fill="none" stroke="#B7B2A8" stroke-width="2"/>
    </g>
    <g transform="translate(40, 128) scale(0.9)">
      <path d="M18 76 C22 44 46 32 76 36 C100 40 120 58 154 64 C178 68 188 78 188 94 L188 106 L16 106 Z" fill="#FFFFFF" stroke="#363532" stroke-width="2.5" stroke-linejoin="round"/>
      <path d="M14 96 H190 L188 112 H16 Z" fill="#E2DDD4" stroke="#363532" stroke-width="2.2" stroke-linejoin="round"/>
      <line x1="94" y1="45" x2="112" y2="57" stroke="#8F8B82" stroke-width="2.4" stroke-linecap="round"/>
      <line x1="104" y1="51" x2="122" y2="63" stroke="#8F8B82" stroke-width="2.4" stroke-linecap="round"/>
    </g>
  `),
  silkBlouse: svgDataUrl(`
    <path d="M88 52 Q120 74 152 52 L192 84 L184 176 L162 174 L158 116 L164 236 Q120 246 76 236 L82 116 L78 174 L56 176 L48 84 Z" fill="#F2EBE0" stroke="#4D4539" stroke-width="2.4" stroke-linejoin="round"/>
    <path d="M88 52 L120 100 L152 52" fill="none" stroke="#4D4539" stroke-width="2" stroke-linejoin="round"/>
    <path d="M120 100 L120 144" stroke="#4D4539" stroke-width="1.8"/>
    <circle cx="120" cy="112" r="2.2" fill="#8C7E69"/>
    <circle cx="120" cy="128" r="2.2" fill="#8C7E69"/>
    <path d="M98 110 Q106 168 98 228" fill="none" stroke="#D5C8B5" stroke-width="2"/>
    <path d="M142 110 Q134 168 142 228" fill="none" stroke="#D5C8B5" stroke-width="2"/>
  `),
  camelBlazer: svgDataUrl(`
    <path d="M84 44 L120 66 L156 44 L196 76 L202 192 L176 194 L168 118 L174 242 H66 L72 118 L64 194 L38 192 L44 76 Z" fill="#B68B60" stroke="#3F2D1D" stroke-width="2.5" stroke-linejoin="round"/>
    <path d="M84 44 L106 140 L120 66 L134 140 L156 44" fill="#A67C52" stroke="#3F2D1D" stroke-width="2" stroke-linejoin="round"/>
    <line x1="120" y1="140" x2="120" y2="242" stroke="#3F2D1D" stroke-width="2"/>
    <circle cx="110" cy="162" r="4" fill="#3F2D1D"/>
    <circle cx="130" cy="162" r="4" fill="#3F2D1D"/>
    <circle cx="110" cy="188" r="4" fill="#3F2D1D"/>
    <circle cx="130" cy="188" r="4" fill="#3F2D1D"/>
    <line x1="80" y1="204" x2="106" y2="204" stroke="#3F2D1D" stroke-width="2"/>
    <line x1="134" y1="204" x2="160" y2="204" stroke="#3F2D1D" stroke-width="2"/>
  `),
  blackDress: svgDataUrl(`
    <path d="M96 40 L108 40 L114 78 Q120 84 126 78 L132 40 L144 40 L154 96 L148 134 L178 264 Q120 274 62 264 L92 134 L86 96 Z" fill="#222220" stroke="#111110" stroke-width="2.5" stroke-linejoin="round"/>
    <line x1="90" y1="134" x2="150" y2="134" stroke="#3D3D39" stroke-width="2"/>
    <path d="M108 136 Q96 202 88 262" fill="none" stroke="#353532" stroke-width="2"/>
    <path d="M132 136 Q144 202 152 262" fill="none" stroke="#353532" stroke-width="2"/>
  `),
  indigoJeans: svgDataUrl(`
    <path d="M74 44 H166 L180 256 H134 L120 118 L106 256 H60 Z" fill="#364C68" stroke="#1C2736" stroke-width="2.5" stroke-linejoin="round"/>
    <rect x="74" y="44" width="92" height="18" fill="#2E425B" stroke="#1C2736" stroke-width="2"/>
    <line x1="120" y1="44" x2="120" y2="112" stroke="#1C2736" stroke-width="1.8"/>
    <circle cx="114" cy="53" r="3" fill="#B59B70"/>
    <path d="M74 68 Q94 84 96 102" fill="none" stroke="#536E91" stroke-width="1.8"/>
    <path d="M166 68 Q146 84 144 102" fill="none" stroke="#536E91" stroke-width="1.8"/>
    <line x1="63" y1="244" x2="104" y2="244" stroke="#536E91" stroke-width="1.8"/>
    <line x1="136" y1="244" x2="177" y2="244" stroke="#536E91" stroke-width="1.8"/>
  `),
  leatherBag: svgDataUrl(`
    <path d="M88 124 C88 68 152 68 152 124" fill="none" stroke="#5A2825" stroke-width="8" stroke-linecap="round"/>
    <path d="M56 128 H184 L194 238 Q120 248 46 238 Z" fill="#733431" stroke="#361614" stroke-width="2.5" stroke-linejoin="round"/>
    <path d="M56 128 Q120 158 184 128" fill="#632B28" stroke="#361614" stroke-width="2"/>
    <rect x="111" y="140" width="18" height="22" rx="3" fill="#C9A86A" stroke="#361614" stroke-width="1.8"/>
    <line x1="56" y1="194" x2="184" y2="194" stroke="#51211F" stroke-width="1.6"/>
  `),
};

export const DEMO_MEMBERS: WardrobeMember[] = [
  {
    id: "member-1",
    name: "Él",
    tone: "sage",
    styleNotes: "Líneas limpias, tonos neutros, capas ligeras y calzado cómodo.",
    createdAt: "2026-12-20T09:00:00.000Z",
  },
  {
    id: "member-2",
    name: "Ella",
    tone: "clay",
    styleNotes: "Estilo minimalista cálido, sastrería relajada y tejidos naturales.",
    createdAt: "2026-12-20T09:05:00.000Z",
  },
];

export const DEMO_GARMENTS: Garment[] = [
  {
    id: "g-m1-shirt",
    ownerId: "member-1",
    name: "Camisa Oxford azul celeste",
    category: "tops",
    subcategory: "Camisa",
    primaryColor: "Azul celeste",
    primaryColorHex: "#A8C3DC",
    seasons: ["spring", "summer", "autumn"],
    styles: ["Casual", "Smart casual", "Oficina"],
    formality: 3,
    material: "Algodón Oxford",
    brand: "Massimo Dutti",
    notes: "Corte regular, ideal con chino o bajo jersey.",
    imageUrl: ILLUSTRATIONS.oxfordShirt,
    bgRemoved: true,
    isDemo: true,
    isFavorite: true,
    status: "active",
    createdAt: "2026-12-20T10:00:00.000Z",
  },
  {
    id: "g-m1-knit",
    ownerId: "member-1",
    name: "Jersey merino azul marino",
    category: "tops",
    subcategory: "Jersey",
    primaryColor: "Azul marino",
    primaryColorHex: "#233042",
    seasons: ["autumn", "winter"],
    styles: ["Minimalista", "Smart casual"],
    formality: 3,
    material: "Lana merino",
    brand: "COS",
    imageUrl: ILLUSTRATIONS.navyKnit,
    bgRemoved: true,
    isDemo: true,
    isFavorite: false,
    status: "active",
    createdAt: "2026-12-20T10:10:00.000Z",
  },
  {
    id: "g-m1-chino",
    ownerId: "member-1",
    name: "Pantalón chino piedra",
    category: "bottoms",
    subcategory: "Chino",
    primaryColor: "Beige piedra",
    primaryColorHex: "#C9BCA6",
    seasons: ["spring", "autumn", "winter"],
    styles: ["Casual", "Oficina"],
    formality: 3,
    material: "Sarga de algodón",
    brand: "Uniqlo",
    imageUrl: ILLUSTRATIONS.stoneChino,
    bgRemoved: true,
    isDemo: true,
    isFavorite: true,
    status: "active",
    createdAt: "2026-12-20T10:20:00.000Z",
  },
  {
    id: "g-m1-coat",
    ownerId: "member-1",
    name: "Abrigo de paño verde oliva",
    category: "outerwear",
    subcategory: "Abrigo",
    primaryColor: "Verde oliva",
    primaryColorHex: "#495443",
    seasons: ["autumn", "winter"],
    styles: ["Urbano", "Clásico"],
    formality: 4,
    material: "Lana reciclada",
    brand: "Zara",
    imageUrl: ILLUSTRATIONS.oliveCoat,
    bgRemoved: true,
    isDemo: true,
    isFavorite: false,
    status: "active",
    createdAt: "2026-12-20T10:30:00.000Z",
  },
  {
    id: "g-m1-shoes",
    ownerId: "member-1",
    name: "Zapatillas de piel blanca",
    category: "shoes",
    subcategory: "Zapatillas",
    primaryColor: "Blanco roto",
    primaryColorHex: "#E8E5DF",
    seasons: ["spring", "summer", "autumn", "winter"],
    styles: ["Minimalista", "Casual"],
    formality: 2,
    material: "Piel",
    brand: "Veja",
    imageUrl: ILLUSTRATIONS.whiteSneakers,
    bgRemoved: true,
    isDemo: true,
    isFavorite: true,
    status: "laundry",
    createdAt: "2026-12-20T10:40:00.000Z",
  },
  {
    id: "g-m2-blouse",
    ownerId: "member-2",
    name: "Blusa fluida marfil",
    category: "tops",
    subcategory: "Blusa",
    primaryColor: "Marfil",
    primaryColorHex: "#F2EBE0",
    seasons: ["spring", "summer", "autumn"],
    styles: ["Minimalista", "Elegante"],
    formality: 4,
    material: "Seda lavada",
    brand: "Arket",
    imageUrl: ILLUSTRATIONS.silkBlouse,
    bgRemoved: true,
    isDemo: true,
    isFavorite: true,
    status: "active",
    createdAt: "2026-12-20T11:00:00.000Z",
  },
  {
    id: "g-m2-blazer",
    ownerId: "member-2",
    name: "Blazer sastre camel",
    category: "outerwear",
    subcategory: "Blazer",
    primaryColor: "Camel",
    primaryColorHex: "#B68B60",
    seasons: ["spring", "autumn", "winter"],
    styles: ["Sastrería", "Oficina", "Elegante"],
    formality: 4,
    material: "Lana fría",
    brand: "Mango",
    imageUrl: ILLUSTRATIONS.camelBlazer,
    bgRemoved: true,
    isDemo: true,
    isFavorite: true,
    status: "active",
    createdAt: "2026-12-20T11:10:00.000Z",
  },
  {
    id: "g-m2-dress",
    ownerId: "member-2",
    name: "Vestido midi negro",
    category: "full_body",
    subcategory: "Vestido midi",
    primaryColor: "Negro",
    primaryColorHex: "#222220",
    seasons: ["spring", "summer", "autumn"],
    styles: ["Noche", "Minimalista"],
    formality: 4,
    material: "Crepé de viscosa",
    brand: "COS",
    imageUrl: ILLUSTRATIONS.blackDress,
    bgRemoved: true,
    isDemo: true,
    isFavorite: false,
    status: "active",
    createdAt: "2026-12-20T11:20:00.000Z",
  },
  {
    id: "g-m2-jeans",
    ownerId: "member-2",
    name: "Vaquero recto índigo",
    category: "bottoms",
    subcategory: "Vaquero",
    primaryColor: "Azul índigo",
    primaryColorHex: "#364C68",
    seasons: ["spring", "autumn", "winter"],
    styles: ["Casual", "Urbano"],
    formality: 2,
    material: "Denim 100% algodón",
    brand: "Levi's",
    imageUrl: ILLUSTRATIONS.indigoJeans,
    bgRemoved: true,
    isDemo: true,
    isFavorite: true,
    status: "active",
    createdAt: "2026-12-20T11:30:00.000Z",
  },
  {
    id: "g-m2-bag",
    ownerId: "member-2",
    name: "Bolso de piel burdeos",
    category: "accessories",
    subcategory: "Bolso de hombro",
    primaryColor: "Burdeos",
    primaryColorHex: "#733431",
    seasons: ["autumn", "winter", "spring"],
    styles: ["Clásico", "Elegante"],
    formality: 4,
    material: "Piel vacuna",
    brand: "Polène",
    imageUrl: ILLUSTRATIONS.leatherBag,
    bgRemoved: true,
    isDemo: true,
    isFavorite: true,
    status: "active",
    createdAt: "2026-12-20T11:40:00.000Z",
  },
];

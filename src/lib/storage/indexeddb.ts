import type { Garment, Outfit, WardrobeMember } from "@/types/wardrobe";
import { DEMO_GARMENTS, DEMO_MEMBERS } from "./demo-data";

const DB_NAME = "clothes-assistant-db";
const DB_VERSION = 2;
const MEMBERS_STORE = "members";
const GARMENTS_STORE = "garments";
const OUTFITS_STORE = "outfits";

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(MEMBERS_STORE)) {
        db.createObjectStore(MEMBERS_STORE, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(GARMENTS_STORE)) {
        db.createObjectStore(GARMENTS_STORE, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(OUTFITS_STORE)) {
        db.createObjectStore(OUTFITS_STORE, { keyPath: "id" });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function getAllFromStore<T>(db: IDBDatabase, storeName: string): Promise<T[]> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readonly");
    const store = tx.objectStore(storeName);
    const req = store.getAll();
    req.onsuccess = () => resolve(req.result as T[]);
    req.onerror = () => reject(req.error);
  });
}

function putInStore<T>(
  db: IDBDatabase,
  storeName: string,
  value: T
): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readwrite");
    const store = tx.objectStore(storeName);
    const req = store.put(value);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

function deleteFromStore(
  db: IDBDatabase,
  storeName: string,
  id: string
): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readwrite");
    const store = tx.objectStore(storeName);
    const req = store.delete(id);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

function clearAndSeed(
  db: IDBDatabase,
  members: WardrobeMember[],
  garments: Garment[]
): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction([MEMBERS_STORE, GARMENTS_STORE], "readwrite");
    const membersStore = tx.objectStore(MEMBERS_STORE);
    const garmentsStore = tx.objectStore(GARMENTS_STORE);

    membersStore.clear();
    garmentsStore.clear();

    for (const m of members) membersStore.put(m);
    for (const g of garments) garmentsStore.put(g);

    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function loadWardrobeState(): Promise<{
  members: WardrobeMember[];
  garments: Garment[];
  outfits: Outfit[];
}> {
  const db = await openDatabase();
  const [members, garments, outfits] = await Promise.all([
    getAllFromStore<WardrobeMember>(db, MEMBERS_STORE),
    getAllFromStore<Garment>(db, GARMENTS_STORE),
    getAllFromStore<Outfit>(db, OUTFITS_STORE),
  ]);

  if (members.length === 0) {
    await clearAndSeed(db, DEMO_MEMBERS, DEMO_GARMENTS);
    return { members: DEMO_MEMBERS, garments: DEMO_GARMENTS, outfits: [] };
  }

  return {
    members: [...members].sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
    garments: [...garments].sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    ),
    outfits: [...outfits].sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    ),
  };
}

export async function saveOutfit(outfit: Outfit): Promise<void> {
  const db = await openDatabase();
  await putInStore(db, OUTFITS_STORE, outfit);
}

export async function deleteOutfitById(id: string): Promise<void> {
  const db = await openDatabase();
  await deleteFromStore(db, OUTFITS_STORE, id);
}

export async function saveMember(member: WardrobeMember): Promise<void> {
  const db = await openDatabase();
  await putInStore(db, MEMBERS_STORE, member);
}

export async function saveGarment(garment: Garment): Promise<void> {
  const db = await openDatabase();
  await putInStore(db, GARMENTS_STORE, garment);
}

export async function deleteGarmentById(id: string): Promise<void> {
  const db = await openDatabase();
  await deleteFromStore(db, GARMENTS_STORE, id);
}

export async function clearDemoGarments(): Promise<Garment[]> {
  const db = await openDatabase();
  const existing = await getAllFromStore<Garment>(db, GARMENTS_STORE);
  const toDelete = existing.filter(
    (g) => g.isDemo === true || g.id.startsWith("g-m1-") || g.id.startsWith("g-m2-")
  );
  if (toDelete.length > 0) {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(GARMENTS_STORE, "readwrite");
      const store = tx.objectStore(GARMENTS_STORE);
      for (const item of toDelete) {
        store.delete(item.id);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }
  const remaining = existing.filter(
    (g) => !(g.isDemo === true || g.id.startsWith("g-m1-") || g.id.startsWith("g-m2-"))
  );
  return remaining.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function resetToDemoData(): Promise<{
  members: WardrobeMember[];
  garments: Garment[];
}> {
  const db = await openDatabase();
  await clearAndSeed(db, DEMO_MEMBERS, DEMO_GARMENTS);
  return { members: DEMO_MEMBERS, garments: DEMO_GARMENTS };
}

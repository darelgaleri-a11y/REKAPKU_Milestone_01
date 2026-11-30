import { db } from "../../lib/db";
import type { BusinessUnit } from "../../types";

export type UnitInput = {
  name: string;
  category?: string;
  aliases?: string[];
};

export function normalizeUnitText(value: string): string {
  return value
    .normalize("NFKC")
    .trim()
    .toLocaleLowerCase("id-ID")
    .replace(/\s+/g, " ");
}

function makeId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `unit-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function cleanAliases(aliases: string[] = []): string[] {
  const unique = new Map<string, string>();
  for (const alias of aliases) {
    const clean = alias.trim().replace(/\s+/g, " ");
    const key = normalizeUnitText(clean);
    if (key) unique.set(key, clean);
  }
  return [...unique.values()];
}

async function assertNameAvailable(name: string, exceptId?: string): Promise<void> {
  const normalizedName = normalizeUnitText(name);
  if (!normalizedName) throw new Error("Nama unit wajib diisi.");

  const existing = await db.businessUnits.where("normalizedName").equals(normalizedName).first();
  if (existing && existing.id !== exceptId) {
    throw new Error("Nama unit tersebut sudah terdaftar.");
  }
}

export async function listBusinessUnits(): Promise<BusinessUnit[]> {
  return db.businessUnits.orderBy("name").toArray();
}

export async function createBusinessUnit(input: UnitInput): Promise<BusinessUnit> {
  const name = input.name.trim().replace(/\s+/g, " ");
  const normalizedName = normalizeUnitText(name);
  await assertNameAvailable(name);

  const now = new Date().toISOString();
  const unit: BusinessUnit = {
    id: makeId(),
    name,
    normalizedName,
    category: input.category?.trim() ?? "",
    aliases: cleanAliases(input.aliases),
    isActive: true,
    createdAt: now,
    updatedAt: now
  };

  await db.businessUnits.add(unit);
  return unit;
}

export async function updateBusinessUnit(
  id: string,
  input: UnitInput
): Promise<BusinessUnit> {
  const existing = await db.businessUnits.get(id);
  if (!existing) throw new Error("Unit usaha tidak ditemukan.");

  const name = input.name.trim().replace(/\s+/g, " ");
  const normalizedName = normalizeUnitText(name);
  await assertNameAvailable(name, id);

  const updated: BusinessUnit = {
    ...existing,
    name,
    normalizedName,
    category: input.category?.trim() ?? "",
    aliases: cleanAliases(input.aliases),
    updatedAt: new Date().toISOString()
  };

  await db.businessUnits.put(updated);
  return updated;
}

export async function setBusinessUnitActive(id: string, isActive: boolean): Promise<void> {
  const existing = await db.businessUnits.get(id);
  if (!existing) throw new Error("Unit usaha tidak ditemukan.");
  await db.businessUnits.update(id, {
    isActive,
    updatedAt: new Date().toISOString()
  });
}

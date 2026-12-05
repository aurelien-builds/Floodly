"use client";

import type { PersonaRole, TabUserSession } from "./types";

const DEFAULT_NAMES: Record<PersonaRole, string[]> = {
  RESIDENT: ["Aurelien", "Kenji", "Aisyah", "Mei Ling"],
  NEIGHBOR: ["Siti", "Hafiz", "Rajan", "Wei Jie"],
  COUNCIL: ["Council Duty Officer", "Civil Defence Ops", "District Flood Desk"],
};

const SLOT_DEFAULT_NAMES: Record<string, string> = {
  user1: "Aurelien (User 1)",
  user2: "Siti (User 2)",
  resident: "Aurelien (User 1)",
  neighbor: "Siti (User 2)",
};

const DEFAULT_LANGS: Record<PersonaRole, string> = {
  RESIDENT: "English",
  NEIGHBOR: "English",
  COUNCIL: "English",
};

export const SUPPORTED_LANGUAGES = [
  "English",
  "Bahasa Melayu",
  "Bahasa Indonesia",
  "中文 (Mandarin)",
  "தமிழ் (Tamil)",
  "ภาษาไทย (Thai)",
  "Tiếng Việt (Vietnamese)",
  "Tagalog",
  "日本語 (Japanese)",
  "한국어 (Korean)",
  "Français (French)",
  "Español (Spanish)",
];

function getSessionSlotFromUrl(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const params = new URLSearchParams(window.location.search);
    const raw = params.get("frame") || params.get("slot");
    if (!raw) return null;
    const cleaned = raw.trim().toLowerCase().replace(/[^a-z0-9_-]/g, "");
    return cleaned || null;
  } catch {
    return null;
  }
}

function getSessionStorageKey(role: PersonaRole): string {
  const slot = getSessionSlotFromUrl();
  return `floodly_tab_session_${slot || role}`;
}

/**
 * Per-tab isolated user session via window.sessionStorage, keyed by URL ?frame= / ?slot=
 * when embedded in /stage so multiple live community iframes get distinct user identities
 * with zero login friction.
 */
export function getOrCreateTabSession(role: PersonaRole): TabUserSession {
  const slot = getSessionSlotFromUrl();
  const key = getSessionStorageKey(role);

  if (typeof window === "undefined") {
    return {
      userId: `${slot || role.toLowerCase()}-ssr`,
      role,
      displayName: (slot && SLOT_DEFAULT_NAMES[slot]) || DEFAULT_NAMES[role][0],
      preferredLanguage: DEFAULT_LANGS[role],
    };
  }

  try {
    const existing = window.sessionStorage.getItem(key);
    if (existing) {
      return JSON.parse(existing) as TabUserSession;
    }
  } catch {
    // ignore storage parse error
  }

  const rand = Math.random().toString(36).slice(2, 7);
  const pool = DEFAULT_NAMES[role];
  const pick =
    (slot && SLOT_DEFAULT_NAMES[slot]) ||
    pool[Math.floor(Math.random() * pool.length)];

  const created: TabUserSession = {
    userId: `${slot || role.toLowerCase()}-${rand}`,
    role,
    displayName: pick,
    preferredLanguage: DEFAULT_LANGS[role],
  };

  try {
    window.sessionStorage.setItem(key, JSON.stringify(created));
  } catch {
    // ignore quota error
  }

  return created;
}

export function updateTabSession(
  role: PersonaRole,
  updates: Partial<Pick<TabUserSession, "displayName" | "preferredLanguage">>
): TabUserSession {
  const current = getOrCreateTabSession(role);
  const next: TabUserSession = { ...current, ...updates };
  if (typeof window !== "undefined") {
    try {
      window.sessionStorage.setItem(
        getSessionStorageKey(role),
        JSON.stringify(next)
      );
    } catch {
      // ignore
    }
  }
  return next;
}

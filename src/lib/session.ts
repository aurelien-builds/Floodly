"use client";

import type { PersonaRole, TabUserSession } from "./types";

const DEFAULT_NAMES: Record<PersonaRole, string[]> = {
  RESIDENT: ["Aurelien (Resident)", "Kenji (Tourist)", "Aisyah (Resident)", "Mei Ling (Resident)"],
  NEIGHBOR: ["Hafiz (Neighbour)", "Siti (Block Helper)", "Rajan (Community Volunteer)", "Wei Jie (Neighbour)"],
  COUNCIL: ["Council Duty Officer", "Civil Defence Ops", "District Flood Desk"],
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

/**
 * Per-tab isolated user session via window.sessionStorage so 3 tabs on 1 laptop
 * act as 3 completely independent live users with zero login friction.
 */
export function getOrCreateTabSession(role: PersonaRole): TabUserSession {
  const key = `floodly_tab_session_${role}`;
  if (typeof window === "undefined") {
    return {
      userId: `${role.toLowerCase()}-ssr`,
      role,
      displayName: DEFAULT_NAMES[role][0],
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
  const pick = pool[Math.floor(Math.random() * pool.length)];

  const created: TabUserSession = {
    userId: `${role.toLowerCase()}-${rand}`,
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
      window.sessionStorage.setItem(`floodly_tab_session_${role}`, JSON.stringify(next));
    } catch {
      // ignore
    }
  }
  return next;
}

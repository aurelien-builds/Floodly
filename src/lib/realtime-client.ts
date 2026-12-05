"use client";

import { useEffect, useState, useCallback } from "react";
import { getApps, initializeApp, type FirebaseApp } from "firebase/app";
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  getFirestore,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  type Firestore,
} from "firebase/firestore";
import type {
  AgentTraceEvent,
  AidThread,
  ChatMessage,
  FloodlySnapshot,
  FloodReport,
} from "./types";

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

export const HAS_FIRESTORE_CONFIG = Boolean(
  firebaseConfig.projectId &&
    firebaseConfig.apiKey &&
    firebaseConfig.projectId.trim().length > 0 &&
    !firebaseConfig.apiKey.includes("your_")
);

let cachedDb: Firestore | null = null;

export function getClientFirestore(): Firestore | null {
  if (!HAS_FIRESTORE_CONFIG) return null;
  if (cachedDb) return cachedDb;
  try {
    const app: FirebaseApp =
      getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
    cachedDb = getFirestore(app);
    return cachedDb;
  } catch (err) {
    console.warn("Firestore init fallback to local realtime:", err);
    return null;
  }
}

/**
 * Mirrors server-validated documents to Cloud Firestore when configured,
 * and broadcasts across local tabs via BroadcastChannel for 0ms multi-tab sync.
 */
export async function syncMutationToFirestoreAndTabs(payload: {
  report?: FloodReport;
  thread?: AidThread;
  message?: ChatMessage;
  trace?: AgentTraceEvent;
  reset?: boolean;
}): Promise<void> {
  if (typeof window !== "undefined" && "BroadcastChannel" in window) {
    try {
      const bc = new BroadcastChannel("floodly-realtime-bus");
      bc.postMessage({ type: "REFRESH_NEEDED", ts: Date.now() });
      bc.close();
    } catch {
      // ignore
    }
  }

  const db = getClientFirestore();
  if (!db) return;

  try {
    if (payload.reset) {
      void (async () => {
        try {
          for (const colName of ["reports", "threads", "messages", "agentTraces"]) {
            const snap = await getDocs(collection(db, colName));
            await Promise.all(snap.docs.map((d) => deleteDoc(doc(db, colName, d.id))));
          }
        } catch {
          // non-blocking if Cloud Firestore API is still propagating
        }
      })();
      return;
    }
    const ops: Promise<unknown>[] = [];
    if (payload.report) {
      ops.push(setDoc(doc(db, "reports", payload.report.id), payload.report, { merge: true }));
    }
    if (payload.thread) {
      ops.push(setDoc(doc(db, "threads", payload.thread.id), payload.thread, { merge: true }));
    }
    if (payload.message) {
      ops.push(setDoc(doc(db, "messages", payload.message.id), payload.message, { merge: true }));
    }
    if (payload.trace) {
      ops.push(setDoc(doc(db, "agentTraces", payload.trace.id), payload.trace, { merge: true }));
    }
    void Promise.all(ops).catch(() => {
      // non-blocking background mirror to Cloud Firestore
    });
  } catch (err) {
    console.warn("Firestore client mirror warning:", err);
  }
}

/**
 * Unified real-time hook used by /, /neighbor, /ops, and /stage:
 * - Subscribes to Cloud Firestore `onSnapshot` listeners when NEXT_PUBLIC_FIREBASE_* is configured
 * - Simultaneously maintains SSE (`/api/stream`) + BroadcastChannel sync so multi-tab laptop demos
 *   update in <50ms with zero configuration friction.
 */
export function useFloodlyRealtime(): FloodlySnapshot & {
  loading: boolean;
  refresh: () => Promise<void>;
} {
  const [snapshot, setSnapshot] = useState<FloodlySnapshot>({
    reports: [],
    threads: [],
    messages: [],
    traces: [],
    storageMode: HAS_FIRESTORE_CONFIG ? "FIRESTORE" : "LOCAL_REALTIME",
  });
  const [loading, setLoading] = useState(true);

  const fetchLatest = useCallback(async () => {
    try {
      const res = await fetch("/api/sync", { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as FloodlySnapshot;
        setSnapshot((prev) => ({
          ...data,
          storageMode: HAS_FIRESTORE_CONFIG ? "FIRESTORE" : data.storageMode ?? prev.storageMode,
        }));
      }
    } catch {
      // ignore transient network error
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchLatest();

    // 1. Cloud Firestore real-time listeners when configured
    const db = getClientFirestore();
    const unsubs: Array<() => void> = [];

    if (db) {
      try {
        unsubs.push(
          onSnapshot(
            query(collection(db, "reports"), orderBy("createdAt", "desc")),
            (snap) => {
              const items = snap.docs.map((d) => d.data() as FloodReport);
              if (items.length > 0) {
                setSnapshot((prev) => ({ ...prev, reports: items, storageMode: "FIRESTORE" }));
              }
            },
            () => {
              // fallback silently to SSE if Firestore rules/project pending
            }
          )
        );
        unsubs.push(
          onSnapshot(
            query(collection(db, "threads"), orderBy("updatedAt", "desc")),
            (snap) => {
              const items = snap.docs.map((d) => d.data() as AidThread);
              if (items.length > 0) {
                setSnapshot((prev) => ({ ...prev, threads: items, storageMode: "FIRESTORE" }));
              }
            },
            () => {}
          )
        );
        unsubs.push(
          onSnapshot(
            query(collection(db, "messages"), orderBy("createdAt", "asc")),
            (snap) => {
              const items = snap.docs.map((d) => d.data() as ChatMessage);
              if (items.length > 0) {
                setSnapshot((prev) => ({ ...prev, messages: items, storageMode: "FIRESTORE" }));
              }
            },
            () => {}
          )
        );
        unsubs.push(
          onSnapshot(
            query(collection(db, "agentTraces"), orderBy("createdAt", "desc")),
            (snap) => {
              const items = snap.docs.map((d) => d.data() as AgentTraceEvent);
              if (items.length > 0) {
                setSnapshot((prev) => ({ ...prev, traces: items, storageMode: "FIRESTORE" }));
              }
            },
            () => {}
          )
        );
      } catch {
        // ignore
      }
    }

    // 2. Server-Sent Events stream for instant multi-tab & cross-window live updates
    let es: EventSource | null = null;
    try {
      es = new EventSource("/api/stream");
      es.onmessage = (ev) => {
        try {
          const parsed = JSON.parse(ev.data) as FloodlySnapshot;
          setSnapshot((prev) => ({
            ...parsed,
            storageMode: HAS_FIRESTORE_CONFIG ? "FIRESTORE" : parsed.storageMode ?? prev.storageMode,
          }));
          setLoading(false);
        } catch {
          // ignore keepalive
        }
      };
    } catch {
      // ignore
    }

    // 3. BroadcastChannel instant wakeup across Chrome tabs / Stage iframes
    let bc: BroadcastChannel | null = null;
    if (typeof window !== "undefined" && "BroadcastChannel" in window) {
      try {
        bc = new BroadcastChannel("floodly-realtime-bus");
        bc.onmessage = () => {
          void fetchLatest();
        };
      } catch {
        // ignore
      }
    }

    return () => {
      unsubs.forEach((u) => u());
      if (es) es.close();
      if (bc) bc.close();
    };
  }, [fetchLatest]);

  return { ...snapshot, loading, refresh: fetchLatest };
}

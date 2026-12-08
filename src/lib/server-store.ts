import fs from "node:fs";
import path from "node:path";
import { buildSeedBangkokStore } from "./demo-scenarios";
import type {
  AgentTraceEvent,
  AidThread,
  ChatMessage,
  CorridorTrend,
  FloodlySnapshot,
  FloodReport,
} from "./types";

interface StoreShape {
  reports: FloodReport[];
  threads: AidThread[];
  messages: ChatMessage[];
  traces: AgentTraceEvent[];
  explicitlyCleared?: boolean;
}

const DATA_DIR = process.env.VERCEL ? "/tmp/.data" : path.join(process.cwd(), ".data");
const STORE_PATH = path.join(DATA_DIR, "floodly-live.json");

type Listener = (snapshot: FloodlySnapshot) => void;

const globalForStore = globalThis as unknown as {
  __floodlyListeners?: Set<Listener>;
  __floodlyMemStore?: StoreShape;
};

if (!globalForStore.__floodlyListeners) {
  globalForStore.__floodlyListeners = new Set<Listener>();
}

function getEmptyStore(explicitlyCleared = true): StoreShape {
  return {
    reports: [],
    threads: [],
    messages: [],
    traces: [],
    explicitlyCleared,
  };
}

function getSeededStore(): StoreShape {
  const seeded = buildSeedBangkokStore();
  return {
    reports: seeded.reports,
    threads: seeded.threads,
    messages: seeded.messages,
    traces: seeded.traces,
    explicitlyCleared: false,
  };
}

function readDiskStore(): StoreShape {
  if (globalForStore.__floodlyMemStore) {
    const mem = globalForStore.__floodlyMemStore;
    if (mem.reports.length === 0 && !mem.explicitlyCleared) {
      const seeded = getSeededStore();
      writeDiskStore(seeded);
      return seeded;
    }
    return mem;
  }

  try {
    if (!fs.existsSync(STORE_PATH)) {
      const seeded = getSeededStore();
      writeDiskStore(seeded);
      return seeded;
    }
    const raw = fs.readFileSync(STORE_PATH, "utf-8");
    const parsed = JSON.parse(raw) as Partial<StoreShape>;
    const reports = Array.isArray(parsed.reports) ? parsed.reports : [];
    const explicitlyCleared = Boolean(parsed.explicitlyCleared);
    if (reports.length === 0 && !explicitlyCleared) {
      const seeded = getSeededStore();
      writeDiskStore(seeded);
      return seeded;
    }
    const loaded: StoreShape = {
      reports,
      threads: Array.isArray(parsed.threads) ? parsed.threads : [],
      messages: Array.isArray(parsed.messages) ? parsed.messages : [],
      traces: Array.isArray(parsed.traces) ? parsed.traces : [],
      explicitlyCleared,
    };
    globalForStore.__floodlyMemStore = loaded;
    return loaded;
  } catch {
    const seeded = getSeededStore();
    writeDiskStore(seeded);
    return seeded;
  }
}

function writeDiskStore(data: StoreShape): void {
  globalForStore.__floodlyMemStore = data;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(STORE_PATH, JSON.stringify(data, null, 2), "utf-8");
  } catch (err) {
    console.warn("Disk store write skipped (using in-memory store):", err);
  }
}

export function isFirestoreConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID &&
      process.env.NEXT_PUBLIC_FIREBASE_API_KEY &&
      process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID.trim().length > 0
  );
}

export function getSnapshot(): FloodlySnapshot {
  const store = readDiskStore();
  return {
    reports: store.reports,
    threads: store.threads,
    messages: store.messages,
    traces: store.traces,
    storageMode: isFirestoreConfigured() ? "FIRESTORE" : "LOCAL_REALTIME",
  };
}

function notifyAll(): FloodlySnapshot {
  const snap = getSnapshot();
  for (const listener of globalForStore.__floodlyListeners ?? []) {
    try {
      listener(snap);
    } catch {
      // ignore disconnected stream listener
    }
  }
  return snap;
}

export function subscribeServerEvents(listener: Listener): () => void {
  globalForStore.__floodlyListeners!.add(listener);
  return () => {
    globalForStore.__floodlyListeners!.delete(listener);
  };
}

/**
 * Recomputes corridor trend (RISING / STABLE / RECEDING) across reports in the same street corridor.
 */
function recomputeCorridorTrends(reports: FloodReport[], targetCorridorId: string): FloodReport[] {
  const inCorridor = reports
    .filter((r) => r.corridorId === targetCorridorId && r.safetyDecision.verdict !== "BLOCK")
    .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());

  if (inCorridor.length === 0) return reports;

  let trend: CorridorTrend = "STABLE";
  if (inCorridor.length >= 2) {
    const prev = inCorridor[inCorridor.length - 2];
    const latest = inCorridor[inCorridor.length - 1];
    const prevMid = (prev.visionAssessment.minDepthCm + prev.visionAssessment.maxDepthCm) / 2;
    const latestMid = (latest.visionAssessment.minDepthCm + latest.visionAssessment.maxDepthCm) / 2;
    if (latestMid - prevMid >= 6) {
      trend = "RISING";
    } else if (prevMid - latestMid >= 6) {
      trend = "RECEDING";
    } else {
      trend = "STABLE";
    }
  }

  const count = inCorridor.length;
  return reports.map((r) =>
    r.corridorId === targetCorridorId
      ? { ...r, corridorTrend: trend, corridorReportCount: count }
      : r
  );
}

export function saveFloodReport(report: FloodReport): FloodReport {
  const store = readDiskStore();
  const withoutExisting = store.reports.filter((r) => r.id !== report.id);
  const nextReports = recomputeCorridorTrends([report, ...withoutExisting], report.corridorId);
  nextReports.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  store.reports = nextReports;
  store.explicitlyCleared = false;
  writeDiskStore(store);
  notifyAll();
  return store.reports.find((r) => r.id === report.id) ?? report;
}

export function updateFloodReport(
  reportId: string,
  updater: (current: FloodReport) => FloodReport
): FloodReport | null {
  const store = readDiskStore();
  const idx = store.reports.findIndex((r) => r.id === reportId);
  if (idx === -1) return null;
  const updated = updater(store.reports[idx]);
  store.reports[idx] = updated;
  store.reports = recomputeCorridorTrends(store.reports, updated.corridorId);
  writeDiskStore(store);
  notifyAll();
  return store.reports.find((r) => r.id === reportId) ?? updated;
}

export function upsertAidThread(thread: AidThread): AidThread {
  const store = readDiskStore();
  const idx = store.threads.findIndex((t) => t.id === thread.id);
  if (idx >= 0) {
    store.threads[idx] = thread;
  } else {
    store.threads.unshift(thread);
  }
  store.threads.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  writeDiskStore(store);
  notifyAll();
  return thread;
}

export function appendChatMessage(msg: ChatMessage): ChatMessage {
  const store = readDiskStore();
  store.messages.push(msg);
  const tIdx = store.threads.findIndex((t) => t.id === msg.threadId);
  if (tIdx >= 0) {
    store.threads[tIdx] = {
      ...store.threads[tIdx],
      updatedAt: msg.createdAt,
    };
  }
  writeDiskStore(store);
  notifyAll();
  return msg;
}

export function appendAgentTrace(trace: AgentTraceEvent): AgentTraceEvent {
  const store = readDiskStore();
  store.traces.unshift(trace);
  if (store.traces.length > 100) {
    store.traces = store.traces.slice(0, 100);
  }
  writeDiskStore(store);
  notifyAll();
  return trace;
}

export function seedDemoData(): FloodlySnapshot {
  const seeded = getSeededStore();
  writeDiskStore(seeded);
  return notifyAll();
}

export function resetAllDemoData(): FloodlySnapshot {
  const empty = getEmptyStore(true);
  writeDiskStore(empty);
  return notifyAll();
}

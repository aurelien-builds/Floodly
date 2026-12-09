/**
 * Depth estimation evaluation for Floodly.
 *
 * Runs every labelled image in public/demo-scenarios/images through the real
 * depth step (analyzeFloodVisionSEA) and writes the results into
 * docs/EVALUATION.md and docs/eval-results.json.
 *
 * Usage:
 *   GEMINI_API_KEY=... npm run eval:depth            # 3 runs per image
 *   GEMINI_API_KEY=... RUNS=1 npm run eval:depth      # quicker, 1 run per image
 *
 * The labelled depth comes from the file name: 13_jakarta_street_65cm.png -> 65 cm.
 * Results are written exactly as returned; nothing is re-run or adjusted.
 *
 * --allow-simulated only exists to test this script without a key. Output then goes to
 * /tmp and is never written to docs/.
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(__dirname, "..");
const IMAGE_DIR = path.join(ROOT, "public", "demo-scenarios", "images");
const DOC_PATH = path.join(ROOT, "docs", "EVALUATION.md");
const JSON_PATH = path.join(ROOT, "docs", "eval-results.json");
const ALLOW_SIMULATED = process.argv.includes("--allow-simulated");

type Severity = "Ankle / Shallow" | "Scooter / Knee" | "Waist / Deep" | "Critical / Chest+";

interface RunResult {
  minDepthCm?: number;
  maxDepthCm?: number;
  confidence?: number;
  severityLabel?: string;
  needsUserAnchorTap?: boolean;
  simulated?: boolean;
  error?: string;
}

interface ImageResult {
  file: string;
  labelledCm: number;
  runs: RunResult[];
}

function loadEnvFile(file: string) {
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && process.env[m[1]] === undefined) {
      process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
    }
  }
}

/** Severity band implied by a labelled depth (same thresholds as the demo data). */
function expectedSeverity(cm: number): Severity {
  if (cm >= 95) return "Critical / Chest+";
  if (cm >= 60) return "Waist / Deep";
  if (cm >= 20) return "Scooter / Knee";
  return "Ankle / Shallow";
}

const ok = (r: RunResult) => r.error === undefined && r.minDepthCm !== undefined && r.maxDepthCm !== undefined;
const inRange = (r: RunResult, cm: number) => ok(r) && cm >= r.minDepthCm! && cm <= r.maxDepthCm!;
const midpoint = (r: RunResult) => (r.minDepthCm! + r.maxDepthCm!) / 2;
const pct = (n: number, d: number) => (d === 0 ? "n/a" : `${Math.round((100 * n) / d)}%`);
const round1 = (n: number) => Math.round(n * 10) / 10;

async function main() {
  loadEnvFile(path.join(ROOT, ".env.local"));
  loadEnvFile(path.join(ROOT, ".env"));
  process.env.DEMO_SIMULATION = "false"; // a failed call must show as an error, never as a simulated estimate

  const hasKey = Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 10);
  if (!hasKey && !ALLOW_SIMULATED) {
    console.error("GEMINI_API_KEY is not set (environment or .env.local). Evaluation needs real Gemini calls.");
    process.exit(1);
  }

  const { analyzeFloodVisionSEA } = await import("../src/lib/gemini");
  const runsPerImage = Math.max(1, Number(process.env.RUNS ?? 3));

  const files = fs
    .readdirSync(IMAGE_DIR)
    .filter((f) => /_(\d+)cm\.(png|jpe?g|webp)$/i.test(f))
    .sort();
  if (files.length === 0) throw new Error(`No labelled images found in ${IMAGE_DIR}`);

  const results: ImageResult[] = [];
  for (const file of files) {
    const labelledCm = Number(file.match(/_(\d+)cm\./i)![1]);
    const ext = path.extname(file).slice(1).toLowerCase();
    const mime = ext === "jpg" ? "image/jpeg" : `image/${ext}`;
    const base64 = fs.readFileSync(path.join(IMAGE_DIR, file)).toString("base64");
    const runs: RunResult[] = [];
    for (let i = 0; i < runsPerImage; i++) {
      try {
        const { vision } = await analyzeFloodVisionSEA({ imageBase64: base64, imageMimeType: mime });
        runs.push({
          minDepthCm: vision.minDepthCm,
          maxDepthCm: vision.maxDepthCm,
          confidence: vision.confidence,
          severityLabel: vision.severityLabel,
          needsUserAnchorTap: vision.needsUserAnchorTap,
          simulated: Boolean(vision.simulated),
        });
      } catch (err) {
        runs.push({ error: err instanceof Error ? err.message.slice(0, 120) : String(err) });
      }
    }
    if (runs.some((r) => r.simulated) && !ALLOW_SIMULATED) {
      console.error(`Simulated result returned for ${file}; aborting. Check GEMINI_API_KEY.`);
      process.exit(1);
    }
    results.push({ file, labelledCm, runs });
    const last = runs[runs.length - 1];
    console.log(
      `${file}: labelled ${labelledCm} cm -> ${ok(last) ? `${last.minDepthCm}-${last.maxDepthCm} cm` : `error: ${last.error}`}`
    );
  }

  // Aggregate over all successful runs
  const all = results.flatMap((r) => r.runs.map((run) => ({ run, cm: r.labelledCm })));
  const good = all.filter((x) => ok(x.run));
  const withinRange = good.filter((x) => inRange(x.run, x.cm)).length;
  const bandMatch = good.filter((x) => x.run.severityLabel === expectedSeverity(x.cm)).length;
  const lowConf = good.filter((x) => x.run.needsUserAnchorTap).length;
  const mae = good.length ? good.reduce((s, x) => s + Math.abs(midpoint(x.run) - x.cm), 0) / good.length : NaN;
  const errors = all.length - good.length;

  const runDate = new Date().toISOString().slice(0, 10);
  const header = ALLOW_SIMULATED && !hasKey ? "> **TEST OUTPUT FROM THE SIMULATOR — NOT A REAL EVALUATION.**\n\n" : "";

  const rows = results.map((r) => {
    const g = r.runs.filter(ok);
    const ranges = r.runs.map((run) => (ok(run) ? `${run.minDepthCm}–${run.maxDepthCm}` : "error")).join(", ");
    const hits = g.filter((run) => inRange(run, r.labelledCm)).length;
    const err = g.length ? round1(g.reduce((s, run) => s + Math.abs(midpoint(run) - r.labelledCm), 0) / g.length) : "n/a";
    const conf = g.length ? (g.reduce((s, run) => s + (run.confidence ?? 0), 0) / g.length).toFixed(2) : "n/a";
    const band = g.length ? `${g.filter((run) => run.severityLabel === expectedSeverity(r.labelledCm)).length}/${g.length}` : "n/a";
    return `| \`${r.file}\` | ${r.labelledCm} | ${ranges} | ${hits}/${g.length} | ${err} | ${band} | ${conf} |`;
  });

  const resultsSection = `## Results

${header}Run on ${runDate}, ${runsPerImage} run(s) per image, ${files.length} images, model \`gemini-4-hydrogen\` via \`analyzeFloodVisionSEA\`. Raw output: [eval-results.json](eval-results.json).

| Measure | Result |
| :--- | :--- |
| Within range | ${withinRange}/${good.length} runs (${pct(withinRange, good.length)}) |
| Mean absolute error to range midpoint | ${Number.isNaN(mae) ? "n/a" : `${round1(mae)} cm`} |
| Severity band match | ${bandMatch}/${good.length} runs (${pct(bandMatch, good.length)}) |
| Asked reporter to confirm depth | ${lowConf}/${good.length} runs (${pct(lowConf, good.length)}) |
| Failed calls | ${errors}/${all.length} |

Severity bands implied by the labelled depth: under 20 cm ankle/shallow, 20–59 cm scooter/knee, 60–94 cm waist/deep, 95 cm and above critical/chest+.

| Image | Labelled (cm) | Predicted range per run (cm) | Within range | Abs. error (cm) | Band match | Mean confidence |
| :--- | ---: | :--- | :---: | ---: | :---: | ---: |
${rows.join("\n")}

These images are AI-generated, so these numbers show how the pipeline behaves on a controlled set. They are not evidence of accuracy on real photos.

`;

  const json = JSON.stringify({ runDate, runsPerImage, simulated: ALLOW_SIMULATED && !hasKey, results }, null, 2);

  if (ALLOW_SIMULATED && !hasKey) {
    fs.writeFileSync("/tmp/floodly-eval-test.md", resultsSection);
    fs.writeFileSync("/tmp/floodly-eval-test.json", json);
    console.log("\nSimulator test output written to /tmp (docs/ left unchanged).");
    return;
  }

  if (good.length === 0) {
    console.error("\nEvery Gemini call failed, so docs/ was not updated. Check the API key, model access and network.");
    process.exit(1);
  }

  const doc = fs.readFileSync(DOC_PATH, "utf8");
  const start = doc.indexOf("## Results");
  const end = doc.indexOf("## Next steps");
  if (start === -1 || end === -1 || end < start) throw new Error("Could not find '## Results' and '## Next steps' in docs/EVALUATION.md");
  let updated = doc.slice(0, start) + resultsSection + doc.slice(end);
  updated = updated.replace(/## Status\n\n[\s\S]*?\n\n(?=## )/, `## Status\n\nFirst benchmark run on ${runDate}. Method below; results in [Results](#results).\n\n`);
  fs.writeFileSync(DOC_PATH, updated);
  fs.writeFileSync(JSON_PATH, json);
  console.log(`\nWithin range: ${withinRange}/${good.length} · MAE: ${round1(mae)} cm · Failed calls: ${errors}/${all.length}`);
  console.log("Updated docs/EVALUATION.md and docs/eval-results.json");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

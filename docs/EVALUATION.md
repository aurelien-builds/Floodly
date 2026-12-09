# Evaluation

## Status

Depth estimation has not yet been benchmarked. This page sets out how it will be measured, so results can be added without changing the method afterwards.

## Test set

The 15 demo images in `public/demo-scenarios/images/` carry an intended depth in their file names (for example `13_jakarta_street_65cm.png` means 65 cm). They cover 25–150 cm across Jakarta, Bangkok, Manila, Cebu, Kuala Lumpur, Hanoi and Ho Chi Minh City.

These images are AI-generated (see [CREDITS.md](../CREDITS.md)). The depth in each file name is what the image was generated to show, not a field measurement. Results on this set show whether the pipeline behaves sensibly. They are not evidence of accuracy on real photos.

## Method

For each image, run the depth step (`analyzeFloodVisionSEA` in `src/lib/gemini.ts`) with a real Gemini key and simulation disabled, then record:

| Measure | Definition |
| :--- | :--- |
| Within range | The labelled depth falls inside the predicted `minDepthCm`–`maxDepthCm` range |
| Absolute error | Distance from the labelled depth to the midpoint of the predicted range, in cm |
| Severity band match | Predicted severity label matches the band implied by the labelled depth |
| Low-confidence rate | Share of images where the model asks the reporter to confirm depth |

Each image is run three times to show run-to-run variation. Results are reported as they come out, without re-running to improve them.

To run it, put `GEMINI_API_KEY` in `.env.local` and run:

```bash
npm install
npm run eval:depth          # 3 runs per image (45 Gemini calls)
RUNS=1 npm run eval:depth   # 1 run per image (15 calls)
```

The script (`scripts/eval-depth.ts`) fills in the Results section below and saves the raw output to `docs/eval-results.json`. It refuses to run without a key, stops if any result comes from the simulator, and leaves this page unchanged if every call fails.

## Results

Not yet run.

## Next steps

1. Run the method above on the synthetic set and publish the table here.
2. Collect 30–50 real flood photos from Bangkok with known depths (for example, photos taken next to a measured kerb or depth gauge, with permission) and repeat the evaluation.
3. Report results separately for day and night photos and for clear and murky water.

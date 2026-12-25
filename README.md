# 請款通 landing page

Marketing page for 請款通, the billing system in `construction-invoice-ocr`: scan 簽單 and 地磅單, check them, export the 請款單.

Vite, TypeScript, plain CSS and GSAP. The page is static; `npm run build` writes `dist/`, which any static host can serve.

```bash
npm install
npm run dev
npm run build
npm test        # needs a build and Chromium (npx playwright install chromium)
```

## Before going live

Set `VITE_CONTACT_URL` in `.env` (a `mailto:` or `https://` booking link). The committed value is a placeholder, and the build warns until it changes. Every 預約示範 button uses it.

## Deploying

Every push to `main` runs the checks in `.github/workflows/ci.yml` and then publishes `dist/` to GitHub Pages at <https://sean85120.github.io/billflow-landing-page/>. This needs Settings > Pages > Source set to "GitHub Actions" once. To deploy again without a change, run the CI workflow by hand from the Actions tab.

## Where things are

| File                         | What it holds                                                                              |
| ---------------------------- | ------------------------------------------------------------------------------------------ |
| `index.html`                 | All copy, the slips and the 請款單 rows used by the hero                                   |
| `src/hero.ts`                | Hero animation. `data-line="n"` on a slip travels to `data-row="n"` on the 請款單          |
| `src/pricing.ts`             | 15-ton freight subsidy and 5% tax, same rules as the product                               |
| `scripts/subset-fonts.mjs`   | Cuts the Chinese fonts to the characters on the page. Runs before `dev` and `build`        |
| `scripts/capture_product.py` | Runs the real dashboard on made-up slips and saves the screenshots in `src/assets/product` |

New characters only show in the right font after `npm run fonts` (restart `npm run dev`).

## Refreshing the screenshots

```bash
<venv>/bin/python scripts/capture_product.py --app ../construction-invoice-ocr/quote-integrator \
  --fonts node_modules/@expo-google-fonts --out src/assets/product
```

The venv needs the product's `requirements-deploy.txt`, its OCR engine, `httpx` and `playwright`; LibreOffice renders the 請款單. The script stops if the product's totals differ from the figures on this page. If the torch OCR weights do not load, change `EngineType.TORCH` to `EngineType.ONNXRUNTIME` in a scratch copy and install `onnxruntime`. All names and prices are invented; never use customer files here.

Fonts: WDXL Lubrifont TC, Iansui, LXGW WenKai TC and Noto Sans TC, all under the SIL Open Font License.

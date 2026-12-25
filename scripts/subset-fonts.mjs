import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import subsetFont from "subset-font";

const require = createRequire(import.meta.url);
const root = new URL("../", import.meta.url);
const out = new URL("src/assets/fonts/", root);
const ascii = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).join("");
const sources = ["index.html", "src/main.ts", "src/hero.ts", "src/pricing.ts", "src/styles.css"];
const text =
  ascii + (await Promise.all(sources.map((f) => readFile(new URL(f, root), "utf8")))).join("");

const faces = {
  display: "wdxl-lubrifont-tc/400Regular/WDXLLubrifontTC_400Regular.ttf",
  hand: "iansui/400Regular/Iansui_400Regular.ttf",
  form: "lxgw-wenkai-tc/400Regular/LXGWWenKaiTC_400Regular.ttf",
  body: "noto-sans-tc/400Regular/NotoSansTC_400Regular.ttf",
  "body-bold": "noto-sans-tc/700Bold/NotoSansTC_700Bold.ttf",
};

await mkdir(out, { recursive: true });
await Promise.all(
  Object.entries(faces).map(async ([name, file]) => {
    const font = await readFile(require.resolve(`@expo-google-fonts/${file}`));
    const subset = await subsetFont(font, text, { targetFormat: "woff2" });
    await writeFile(new URL(`${name}.woff2`, out), subset);
    console.log(`${name}.woff2 ${(subset.length / 1024).toFixed(0)} kB`);
  }),
);

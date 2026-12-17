import { copyFile } from "node:fs/promises";

await copyFile(
  new URL("../node_modules/pptxgenjs/dist/pptxgen.bundle.js", import.meta.url),
  new URL("../dist/pptxgen.bundle.js", import.meta.url),
);

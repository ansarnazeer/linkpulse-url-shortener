import { join } from "node:path";
import { createApp } from "./app.js";
import { JsonFileStore } from "./store.js";

const port = Number(process.env.PORT ?? 4000);
const dataFile = process.env.DATA_FILE ?? join(process.cwd(), "data", "links.json");

const app = createApp(new JsonFileStore(dataFile));
app.listen(port, () => {
  console.log(`LinkPulse API listening on http://localhost:${port}`);
  console.log(`Data file: ${dataFile}`);
});

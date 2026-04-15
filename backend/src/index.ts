import { buildServer } from "./server.js";
import { env } from "./config.js";
import { logger } from "./lib/logger.js";

async function main() {
  const app = await buildServer();
  await app.listen({ port: env.PORT, host: "0.0.0.0" });
  logger.info(`API listening on :${env.PORT}`);
}

main().catch((err) => {
  logger.error("Fatal:", err);
  process.exit(1);
});

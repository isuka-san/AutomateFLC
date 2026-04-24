import { startBot } from "./telegram.js";

startBot().catch((err) => {
  console.error("Bot crashed:", err);
  process.exit(1);
});

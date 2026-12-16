
// YUMISITE — SERVIDOR PRINCIPAL

import { statusRoute } from "./routes/status.js";
import { statsRoute } from "./routes/stats.js";
import { botRoute } from "./routes/bot.js";
import { logsRoute } from "./routes/logs.js";

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/status") {
      return statusRoute();
    }

    if (url.pathname === "/api/stats") {
      return statsRoute(env);
    }

    if (url.pathname === "/api/bot/stats") {
      return botRoute(request, env);
    }

    if (url.pathname === "/api/internal/logs") {
      return logsRoute(request, env);
    }

    return env.ASSETS.fetch(request);
  }
};

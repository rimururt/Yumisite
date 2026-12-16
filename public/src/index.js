// YUMISITE — SERVIDOR PRINCIPAL

import { statusRoute } from "./routes/status.js";
import { statsRoute } from "./routes/stats.js";

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/status") {
      return statusRoute();
    }

    if (url.pathname === "/api/stats") {
      return statsRoute();
    }

    return env.ASSETS.fetch(request);
  }
};
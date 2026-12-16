// YUMISITE — SERVIDOR PRINCIPAL

import { statusRoute } from "./routes/status.js";

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/status") {
      return statusRoute();
    }

    return env.ASSETS.fetch(request);
  }
};
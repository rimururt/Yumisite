
// YUMISITE — SERVIDOR PRINCIPAL

import { statusRoute } from "./routes/status.js";
import { statsRoute } from "./routes/stats.js";
import { botRoute } from "./routes/bot.js";
import { logsRoute } from "./routes/logs.js";
import { authRoute } from "./routes/auth.js";
import { teamRoute } from "./routes/team.js";

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // STATUS
    if (url.pathname === "/api/status") {
      return statusRoute();
    }

    // ESTATÍSTICAS
    if (url.pathname === "/api/stats") {
      return statsRoute(env);
    }

    // ESTATÍSTICAS ENVIADAS PELO BOT
    if (url.pathname === "/api/bot/stats") {
      return botRoute(request, env);
    }

    // LOGS INTERNOS
    if (url.pathname === "/api/internal/logs") {
      return logsRoute(request, env);
    }

    // AUTENTICAÇÃO DISCORD
    if (url.pathname.startsWith("/api/auth/")) {
      return authRoute(request, env);
    }

    // GERENCIAMENTO DA EQUIPE
    if (url.pathname === "/api/team") {
      return teamRoute(request, env);
    }

    // ARQUIVOS DO SITE
    return env.ASSETS.fetch(request);
  }
};

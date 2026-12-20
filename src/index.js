
// YUMISITE — SERVIDOR PRINCIPAL

import { statusRoute } from "./routes/status.js";
import { statsRoute } from "./routes/stats.js";
import { botRoute } from "./routes/bot.js";
import { logsRoute } from "./routes/logs.js";
import { authRoute } from "./routes/auth.js";
import { publicAuthRoute } from "./routes/public_auth.js";
import { publicServiceCenterRoute } from "./routes/public_service_center.js";
import { teamRoute } from "./routes/team.js";
import { auditRoute } from "./routes/audit.js";
import { serviceCenterRoute } from "./routes/service_center.js";

import {
  respostaErro
} from "./utils/response.js";

// SERVIDOR PRINCIPAL

export default {
  async fetch(request, env) {
    try {
      const url = new URL(request.url);

      // STATUS
      if (url.pathname === "/api/status") {
        return await statusRoute(env);
      }

      // ESTATÍSTICAS
      if (url.pathname === "/api/stats") {
        return await statsRoute(env);
      }

      // ESTATÍSTICAS ENVIADAS PELO BOT
      if (url.pathname === "/api/bot/stats") {
        return await botRoute(request, env);
      }

      // LOGS INTERNOS DO BOT
      if (url.pathname === "/api/internal/logs") {
        return await logsRoute(request, env);
      }

      // AUDITORIA ADMINISTRATIVA
      if (url.pathname === "/api/admin/audit") {
        return await auditRoute(request, env);
      }

      // AUTENTICAÇÃO ADMINISTRATIVA
      if (url.pathname.startsWith("/api/auth/")) {
        return await authRoute(request, env);
      }

      // AUTENTICAÇÃO PÚBLICA DISCORD
      if (url.pathname.startsWith("/api/public/auth/")) {
        return await publicAuthRoute(request, env);
      }

      // ABERTURA PÚBLICA DE ATENDIMENTOS
      if (url.pathname === "/api/public/service-center") {
        return await publicServiceCenterRoute(request, env);
      }

      // GERENCIAMENTO DA EQUIPE
      if (url.pathname === "/api/team") {
        return await teamRoute(request, env);
      }

      // CENTRAL DE ATENDIMENTO ADMINISTRATIVA
      if (
        url.pathname === "/api/admin/service-center" ||
        url.pathname.startsWith("/api/admin/service-center/")
      ) {
        return await serviceCenterRoute(request, env);
      }

      // ARQUIVOS DO SITE
      if (!env.ASSETS) {
        console.error(
          "Serviço de arquivos estáticos não configurado."
        );

        return respostaErro(
          "Serviço do site indisponível.",
          503
        );
      }

      return await env.ASSETS.fetch(request);

    } catch (erro) {
      console.error(
        "Erro inesperado no servidor YumiSite:",
        erro
      );

      return respostaErro(
        "Erro interno do servidor.",
        500
      );
    }
  }
};

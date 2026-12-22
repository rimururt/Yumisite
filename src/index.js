
// YUMISITE — SERVIDOR PRINCIPAL

import { statusRoute } from "./routes/status.js";
import { statsRoute } from "./routes/stats.js";
import { botRoute } from "./routes/bot.js";
import { botControlRoute } from "./routes/bot_control.js";
import { logsRoute } from "./routes/logs.js";
import { authRoute } from "./routes/auth.js";
import { publicAuthRoute } from "./routes/public_auth.js";
import { publicServiceCenterRoute } from "./routes/public_service_center.js";
import { teamRoute } from "./routes/team.js";
import { auditRoute } from "./routes/audit.js";
import { serviceCenterRoute } from "./routes/service_center.js";
import { maintenanceRoute } from "./routes/maintenance.js";

import {
  siteSettingsRoute,
  publicSiteContentRoute
} from "./routes/site_settings.js";

import {
  siteResourcesRoute,
  publicSiteResourcesRoute
} from "./routes/site_resources.js";

import {
  siteImagesRoute,
  publicSiteImagesRoute
} from "./routes/site_images.js";

import {
  siteApprovalsRoute
} from "./routes/site_approvals.js";

import { respostaErro } from "./utils/response.js";

export default {
  async fetch(request, env) {
    try {
      const url = new URL(request.url);

      if (url.pathname === "/api/status") {
        return await statusRoute(env);
      }

      if (url.pathname === "/api/stats") {
        return await statsRoute(env);
      }

      if (url.pathname === "/api/bot/stats") {
        return await botRoute(request, env);
      }

      if (url.pathname === "/api/admin/bot-control") {
        return await botControlRoute(request, env);
      }

      if (url.pathname === "/api/internal/logs") {
        return await logsRoute(request, env);
      }

      if (url.pathname === "/api/admin/audit") {
        return await auditRoute(request, env);
      }

      // AUTENTICAÇÃO

      if (url.pathname.startsWith("/api/auth/")) {
        return await authRoute(request, env);
      }

      if (url.pathname.startsWith("/api/public/auth/")) {
        return await publicAuthRoute(request, env);
      }

      // MANUTENÇÃO DO SITE

      if (
        url.pathname === "/api/admin/maintenance" ||
        url.pathname === "/api/maintenance-status"
      ) {
        return await maintenanceRoute(request, env);
      }

      // CENTRAL PÚBLICA DE ATENDIMENTO

      if (
        url.pathname === "/api/public/service-center" ||
        url.pathname.startsWith("/api/public/service-center/")
      ) {
        return await publicServiceCenterRoute(request, env);
      }

      // CONTEÚDO PÚBLICO

      if (url.pathname === "/api/site-content") {
        return await publicSiteContentRoute(request, env);
      }

      if (url.pathname === "/api/site-resources") {
        return await publicSiteResourcesRoute(request, env);
      }

      if (url.pathname === "/api/site-images") {
        return await publicSiteImagesRoute(request, env);
      }

      // EQUIPE

      if (url.pathname === "/api/team") {
        return await teamRoute(request, env);
      }

      // CENTRAL DE ATENDIMENTO

      if (
        url.pathname === "/api/admin/service-center" ||
        url.pathname.startsWith("/api/admin/service-center/")
      ) {
        return await serviceCenterRoute(request, env);
      }

      // APROVAÇÕES DAS ALTERAÇÕES DO SITE

      if (url.pathname === "/api/admin/site-approvals") {
        return await siteApprovalsRoute(request, env);
      }

      // CONFIGURAÇÕES DO SITE

      if (url.pathname === "/api/admin/site-settings") {
        return await siteSettingsRoute(request, env);
      }

      // GERENCIAMENTO DOS RECURSOS

      if (url.pathname === "/api/admin/site-resources") {
        return await siteResourcesRoute(request, env);
      }

      // GERENCIAMENTO DAS IMAGENS

      if (url.pathname === "/api/admin/site-images") {
        return await siteImagesRoute(request, env);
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

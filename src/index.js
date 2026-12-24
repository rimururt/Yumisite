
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
import { rolesRoute } from "./routes/roles.js";

import { verificarSessao } from "./utils/discord_auth.js";
import { respostaErro } from "./utils/response.js";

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

// ACESSO AO PAINEL POR PERMISSÃO

function possuiAcesso(usuario) {
  return (
    Array.isArray(usuario?.permissoes) &&
    usuario.permissoes.includes("panel.access")
  );
}

function possuiPermissao(usuario, permissao) {
  return (
    Array.isArray(usuario?.permissoes) &&
    usuario.permissoes.includes(permissao)
  );
}

// AUTORIZAÇÃO DOS FUNDADORES

function idsFundadores(env) {
  return String(env.YUMI_FOUNDER_IDS || "")
    .split(",")
    .map(id => id.trim())
    .filter(id => /^\d{17,20}$/.test(id));
}

function ehFundadorAutorizado(usuario, env) {
  const possuiCargo = Array.isArray(usuario?.cargos) &&
    usuario.cargos.some(cargo =>
      cargo.chave === "fundador" ||
      cargo.role_key === "fundador"
    );

  return possuiCargo &&
    idsFundadores(env).includes(String(usuario.discord_id));
}

function respostaManutencaoAPI() {
  return new Response(JSON.stringify({
    sucesso: false,
    manutencao: true,
    erro: "O site está temporariamente em manutenção."
  }), {
    status: 503,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store"
    }
  });
}

function redirecionarParaLogin(url) {
  return Response.redirect(
    new URL("/admin", url.origin),
    302
  );
}

// VERIFICAÇÃO DE ACESSO DA EQUIPE

async function verificarAcessoEquipe(request, env) {
  try {
    const usuario = await verificarSessao(request, env);
    const url = new URL(request.url);

    // A página de cargos exige permissão específica
    // ou autorização de fundador.
    if (url.pathname === "/admin/cargos.html") {
      return (
        possuiPermissao(usuario, "roles.request") ||
        ehFundadorAutorizado(usuario, env)
      );
    }

    // Demais páginas internas exigem acesso ao painel.
    return possuiAcesso(usuario);

  } catch (erro) {
    console.error(
      "Erro ao verificar acesso da equipe:",
      erro
    );

    return false;
  }
}

async function verificarManutencao(request, env) {
  try {
    const configuracao = await env.DB.prepare(`
      SELECT enabled
      FROM site_maintenance
      WHERE id = 1
      LIMIT 1
    `).first();

    if (!configuracao || configuracao.enabled !== 1) {
      return {
        bloqueado: false,
        autorizado: false
      };
    }

    let usuario = null;

    try {
      usuario = await verificarSessao(request, env);
    } catch (erro) {
      console.error(
        "Erro ao verificar sessão durante manutenção:",
        erro
      );
    }

    return {
      bloqueado: true,
      autorizado: possuiAcesso(usuario)
    };

  } catch (erro) {
    console.error(
      "Erro ao verificar modo de manutenção:",
      erro
    );

    return {
      bloqueado: true,
      autorizado: false
    };
  }
}

async function bloquearDuranteManutencao(request, env) {
  const url = new URL(request.url);

  if (url.pathname.startsWith("/api/")) {
    return respostaManutencaoAPI();
  }

  if (!env.ASSETS) {
    return respostaErro(
      "O site está temporariamente em manutenção.",
      503
    );
  }

  const pagina = new URL(
    "/manutencao.html",
    url.origin
  );

  const resposta = await env.ASSETS.fetch(
    new Request(pagina, {
      method: request.method === "HEAD" ? "HEAD" : "GET"
    })
  );

  return new Response(resposta.body, {
    status: 503,
    headers: {
      ...Object.fromEntries(resposta.headers),
      "Cache-Control": "no-store"
    }
  });
}

export default {
  async fetch(request, env) {
    try {
      const url = new URL(request.url);

      // STATUS

      if (url.pathname === "/api/status") {
        return await statusRoute(env);
      }

      if (url.pathname === "/api/stats") {
        return await statsRoute(env);
      }

      // AUTENTICAÇÃO DISCORD

      if (url.pathname.startsWith("/api/auth/")) {
        return await authRoute(request, env);
      }

      if (url.pathname.startsWith("/api/public/auth/")) {
        return await publicAuthRoute(request, env);
      }

      // ROTAS NECESSÁRIAS PARA A MANUTENÇÃO

      if (
        url.pathname === "/api/admin/maintenance" ||
        url.pathname === "/api/maintenance-status"
      ) {
        return await maintenanceRoute(request, env);
      }

      // PROTEÇÃO DAS PÁGINAS INTERNAS DA EQUIPE

      const caminhoPainel =
        url.pathname.startsWith("/admin/");

      if (caminhoPainel) {
        const autorizado = await verificarAcessoEquipe(
          request,
          env
        );

        if (!autorizado) {
          return redirecionarParaLogin(url);
        }
      }

      // VERIFICAÇÃO DO MODO DE MANUTENÇÃO

      const estadoManutencao = await verificarManutencao(
        request,
        env
      );

      if (estadoManutencao.bloqueado) {
        const caminhoLogin =
          url.pathname === "/admin" ||
          url.pathname === "/admin.html";

        const paginaManutencao =
          url.pathname === "/manutencao.html";

        const arquivoEstatico =
          /\.[a-zA-Z0-9]+$/.test(url.pathname);

        const paginaHTML =
          /\.html?$/i.test(url.pathname);

        // LOGIN

        if (caminhoLogin) {
          // Continua para carregar o login.
        }

        // PÁGINAS INTERNAS

        else if (caminhoPainel) {
          // Continua somente para equipe autorizada.
        }

        // PÁGINA DE MANUTENÇÃO

        else if (paginaManutencao) {
          // Permitida.
        }

        // ARQUIVOS ESTÁTICOS

        else if (arquivoEstatico && !paginaHTML) {
          // Permitidos para carregar login e manutenção.
        }

        // APIs

        else if (url.pathname.startsWith("/api/")) {
          const apiSolicitacoesCargos =
            url.pathname === "/api/admin/roles";

          const apiAdministrativa =
            url.pathname.startsWith("/api/admin/") ||
            url.pathname === "/api/team" ||
            url.pathname === "/api/bot/stats";

          if (apiSolicitacoesCargos) {
            // A rota de cargos possui autenticação própria.
          } else if (
            !apiAdministrativa ||
            !estadoManutencao.autorizado
          ) {
            return respostaManutencaoAPI();
          }
        }

        // TODO O RESTANTE DO SITE FICA BLOQUEADO

        else {
          return await bloquearDuranteManutencao(
            request,
            env
          );
        }
      }

      // ESTATÍSTICAS E CONTROLE DO BOT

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

      // SOLICITAÇÕES E GERENCIAMENTO DE CARGOS

      if (url.pathname === "/api/admin/roles") {
        return await rolesRoute(request, env);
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

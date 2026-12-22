
// YUMISITE — CONTROLE DO MODO DE MANUTENÇÃO

import { verificarSessao } from "../utils/discord_auth.js";

const CARGOS_COM_ACESSO = new Set([
  "admin_site",
  "desenvolvedor",
  "fundador",
  "moderador",
  "suporte"
]);

const CARGOS_QUE_CONTROLAM = new Set([
  "admin_site",
  "desenvolvedor",
  "fundador"
]);

function resposta(dados, status = 200) {
  return new Response(JSON.stringify(dados), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store"
    }
  });
}

function possuiCargo(usuario, cargosPermitidos) {
  return Array.isArray(usuario?.cargos) &&
    usuario.cargos.some(cargo =>
      cargosPermitidos.has(cargo.chave)
    );
}

function origemPermitida(request) {
  try {
    return request.headers.get("Origin") ===
      new URL(request.url).origin;
  } catch {
    return false;
  }
}

// CONSULTA PÚBLICA: NÃO EXIGE LOGIN
async function consultarEstadoPublico(env) {
  try {
    const configuracao = await env.DB.prepare(`
      SELECT enabled, message
      FROM site_maintenance
      WHERE id = 1
      LIMIT 1
    `).first();

    if (!configuracao) {
      throw new Error("Configuração não encontrada.");
    }

    return resposta({
      sucesso: true,
      ativa: configuracao.enabled === 1,
      mensagem: configuracao.message
    });

  } catch (erro) {
    console.error("Erro ao consultar estado público:", erro);

    return resposta({
      sucesso: false,
      erro: "Não foi possível consultar o estado da manutenção."
    }, 500);
  }
}

async function obterUsuario(request, env) {
  try {
    const usuario = await verificarSessao(request, env);

    if (!usuario) {
      return {
        autorizado: false,
        response: resposta({
          sucesso: false,
          erro: "Autenticação necessária."
        }, 401)
      };
    }

    if (!possuiCargo(usuario, CARGOS_COM_ACESSO)) {
      return {
        autorizado: false,
        response: resposta({
          sucesso: false,
          erro: "Acesso não autorizado."
        }, 403)
      };
    }

    return {
      autorizado: true,
      usuario
    };

  } catch (erro) {
    console.error("Erro ao verificar acesso à manutenção:", erro);

    return {
      autorizado: false,
      response: resposta({
        sucesso: false,
        erro: "Não foi possível verificar sua autorização."
      }, 500)
    };
  }
}

async function consultarManutencao(request, env) {
  const acesso = await obterUsuario(request, env);

  if (!acesso.autorizado) {
    return acesso.response;
  }

  try {
    const configuracao = await env.DB.prepare(`
      SELECT
        enabled,
        message,
        updated_by,
        updated_by_username,
        updated_at
      FROM site_maintenance
      WHERE id = 1
      LIMIT 1
    `).first();

    if (!configuracao) {
      throw new Error("Configuração de manutenção não encontrada.");
    }

    return resposta({
      sucesso: true,
      manutencao: {
        ativa: configuracao.enabled === 1,
        mensagem: configuracao.message,
        atualizado_por: configuracao.updated_by_username,
        atualizado_em: configuracao.updated_at
      },
      pode_controlar: possuiCargo(
        acesso.usuario,
        CARGOS_QUE_CONTROLAM
      )
    });

  } catch (erro) {
    console.error("Erro ao consultar manutenção:", erro);

    return resposta({
      sucesso: false,
      erro: "Não foi possível consultar a manutenção."
    }, 500);
  }
}

async function alterarManutencao(request, env) {
  if (!origemPermitida(request)) {
    return resposta({
      sucesso: false,
      erro: "Origem da solicitação não autorizada."
    }, 403);
  }

  const acesso = await obterUsuario(request, env);

  if (!acesso.autorizado) {
    return acesso.response;
  }

  if (!possuiCargo(acesso.usuario, CARGOS_QUE_CONTROLAM)) {
    return resposta({
      sucesso: false,
      erro: "Seu cargo não pode controlar a manutenção."
    }, 403);
  }

  const tipo = request.headers.get("Content-Type") || "";

  if (!tipo.toLowerCase().includes("application/json")) {
    return resposta({
      sucesso: false,
      erro: "O conteúdo precisa ser JSON."
    }, 415);
  }

  try {
    const texto = await request.text();

    if (!texto || texto.length > 2048) {
      return resposta({
        sucesso: false,
        erro: "Dados inválidos ou muito grandes."
      }, 400);
    }

    let dados;

    try {
      dados = JSON.parse(texto);
    } catch {
      return resposta({
        sucesso: false,
        erro: "JSON inválido."
      }, 400);
    }

    if (
      !dados ||
      typeof dados !== "object" ||
      typeof dados.ativa !== "boolean"
    ) {
      return resposta({
        sucesso: false,
        erro: "Informe se a manutenção deve ficar ativa ou inativa."
      }, 400);
    }

    const resultado = await env.DB.prepare(`
      UPDATE site_maintenance
      SET
        enabled = ?,
        updated_by = ?,
        updated_by_username = ?,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = 1
    `).bind(
      dados.ativa ? 1 : 0,
      acesso.usuario.discord_id,
      acesso.usuario.username
    ).run();

    if (resultado.meta?.changes !== 1) {
      return resposta({
        sucesso: false,
        erro: "Configuração de manutenção não encontrada."
      }, 404);
    }

    await env.DB.prepare(`
      INSERT INTO admin_audit_logs (
        actor_id,
        action,
        target_id,
        details
      ) VALUES (?, ?, ?, ?)
    `).bind(
      acesso.usuario.discord_id,
      dados.ativa
        ? "site.maintenance.enabled"
        : "site.maintenance.disabled",
      "site",
      JSON.stringify({
        enabled: dados.ativa
      })
    ).run();

    return resposta({
      sucesso: true,
      ativa: dados.ativa,
      mensagem: dados.ativa
        ? "Modo de manutenção ativado."
        : "Modo de manutenção desativado."
    });

  } catch (erro) {
    console.error("Erro ao alterar manutenção:", erro);

    return resposta({
      sucesso: false,
      erro: "Não foi possível alterar a manutenção."
    }, 500);
  }
}

export async function maintenanceRoute(request, env) {
  const url = new URL(request.url);

  if (!env?.DB) {
    return resposta({
      sucesso: false,
      erro: "Banco de dados indisponível."
    }, 503);
  }

  // CONSULTA PÚBLICA
  if (url.pathname === "/api/maintenance-status") {
    if (request.method !== "GET") {
      return resposta({
        sucesso: false,
        erro: "Método não permitido."
      }, 405);
    }

    return consultarEstadoPublico(env);
  }

  // CONTROLE ADMINISTRATIVO
  if (url.pathname !== "/api/admin/maintenance") {
    return resposta({
      sucesso: false,
      erro: "Rota não encontrada."
    }, 404);
  }

  if (request.method === "GET") {
    return consultarManutencao(request, env);
  }

  if (request.method === "POST") {
    return alterarManutencao(request, env);
  }

  return resposta({
    sucesso: false,
    erro: "Método não permitido."
  }, 405);
}

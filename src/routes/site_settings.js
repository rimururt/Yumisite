
// YUMISITE — CONFIGURAÇÕES DO SITE

import { exigirPermissao } from "../utils/permissions.js";

const ROTA_ADMIN = "/api/admin/site-settings";
const ROTA_PUBLICA = "/api/site-content";

const LIMITE_JSON = 8 * 1024;

const CONFIGURACOES_PERMITIDAS = {
  hero_title: 120,
  hero_description: 500,
  about_title: 120,
  about_description: 1000
};

function resposta(dados, status = 200) {
  return new Response(JSON.stringify(dados), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store"
    }
  });
}

function origemPermitida(request) {
  const origem = request.headers.get("Origin");

  if (!origem) return false;

  try {
    return origem === new URL(request.url).origin;
  } catch {
    return false;
  }
}

async function verificarAcesso(request, env) {
  return exigirPermissao(
    request,
    env,
    "site.settings"
  );
}

// CONTEÚDO PÚBLICO DA PÁGINA INICIAL

export async function publicSiteContentRoute(request, env) {
  if (request.method !== "GET") {
    return resposta({
      sucesso: false,
      erro: "Método não permitido."
    }, 405);
  }

  if (!env?.DB) {
    return resposta({
      sucesso: false,
      erro: "Banco de dados indisponível."
    }, 503);
  }

  try {
    const resultado = await env.DB.prepare(`
      SELECT setting_key, setting_value
      FROM site_settings
    `).all();

    const configuracoes = {};

    for (const chave of Object.keys(CONFIGURACOES_PERMITIDAS)) {
      configuracoes[chave] = "";
    }

    for (const item of resultado.results || []) {
      if (
        Object.prototype.hasOwnProperty.call(
          CONFIGURACOES_PERMITIDAS,
          item.setting_key
        )
      ) {
        configuracoes[item.setting_key] =
          item.setting_value;
      }
    }

    return resposta({
      sucesso: true,
      configuracoes
    });

  } catch (erro) {
    console.error(
      "Erro ao consultar conteúdo público:",
      erro
    );

    return resposta({
      sucesso: false,
      erro: "Não foi possível carregar o conteúdo."
    }, 500);
  }
}

// CONSULTAR CONFIGURAÇÕES ADMINISTRATIVAS

async function consultarConfiguracoes(request, env) {
  const acesso = await verificarAcesso(request, env);

  if (!acesso.permitido) {
    return acesso.response;
  }

  if (!env?.DB) {
    return resposta({
      sucesso: false,
      erro: "Banco de dados indisponível."
    }, 503);
  }

  try {
    const resultado = await env.DB.prepare(`
      SELECT setting_key, setting_value, updated_at
      FROM site_settings
      ORDER BY setting_key
    `).all();

    const configuracoes = {};

    for (const item of resultado.results || []) {
      if (
        Object.prototype.hasOwnProperty.call(
          CONFIGURACOES_PERMITIDAS,
          item.setting_key
        )
      ) {
        configuracoes[item.setting_key] = item.setting_value;
      }
    }

    return resposta({
      sucesso: true,
      configuracoes
    });

  } catch (erro) {
    console.error(
      "Erro ao consultar configurações do site:",
      erro
    );

    return resposta({
      sucesso: false,
      erro: "Não foi possível consultar as configurações."
    }, 500);
  }
}

// SALVAR CONFIGURAÇÕES

async function salvarConfiguracoes(request, env) {
  if (!origemPermitida(request)) {
    return resposta({
      sucesso: false,
      erro: "Origem da solicitação não autorizada."
    }, 403);
  }

  const acesso = await verificarAcesso(request, env);

  if (!acesso.permitido) {
    return acesso.response;
  }

  if (!env?.DB) {
    return resposta({
      sucesso: false,
      erro: "Banco de dados indisponível."
    }, 503);
  }

  const tipoConteudo =
    request.headers.get("Content-Type") || "";

  if (!tipoConteudo.toLowerCase().includes("application/json")) {
    return resposta({
      sucesso: false,
      erro: "O conteúdo precisa estar em formato JSON."
    }, 415);
  }

  const tamanhoDeclarado = Number(
    request.headers.get("Content-Length") || 0
  );

  if (
    Number.isFinite(tamanhoDeclarado) &&
    tamanhoDeclarado > LIMITE_JSON
  ) {
    return resposta({
      sucesso: false,
      erro: "O conteúdo enviado é muito grande."
    }, 413);
  }

  try {
    const texto = await request.text();

    if (
      !texto ||
      new TextEncoder().encode(texto).length > LIMITE_JSON
    ) {
      return resposta({
        sucesso: false,
        erro: "O conteúdo enviado é inválido ou muito grande."
      }, 413);
    }

    let corpo;

    try {
      corpo = JSON.parse(texto);
    } catch {
      return resposta({
        sucesso: false,
        erro: "JSON inválido."
      }, 400);
    }

    const configuracoes = corpo?.configuracoes;

    if (
      !configuracoes ||
      typeof configuracoes !== "object" ||
      Array.isArray(configuracoes)
    ) {
      return resposta({
        sucesso: false,
        erro: "Envie um objeto de configurações válido."
      }, 400);
    }

    const chaves = Object.keys(configuracoes);

    if (
      chaves.length === 0 ||
      chaves.some(chave =>
        !Object.prototype.hasOwnProperty.call(
          CONFIGURACOES_PERMITIDAS,
          chave
        )
      )
    ) {
      return resposta({
        sucesso: false,
        erro: "Uma ou mais configurações não são permitidas."
      }, 400);
    }

    const valores = [];

    for (const chave of chaves) {
      const valor = configuracoes[chave];
      const limite = CONFIGURACOES_PERMITIDAS[chave];

      if (
        typeof valor !== "string" ||
        valor.length > limite
      ) {
        return resposta({
          sucesso: false,
          erro: `O valor de ${chave} é inválido ou ultrapassa o limite permitido.`
        }, 400);
      }

      valores.push({
        chave,
        valor
      });
    }

    const usuarioId = acesso.usuario.discord_id;

    const comandos = valores.map(item =>
      env.DB.prepare(`
        INSERT INTO site_settings (
          setting_key,
          setting_value,
          updated_by,
          updated_at
        )
        VALUES (?, ?, ?, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
        ON CONFLICT(setting_key) DO UPDATE SET
          setting_value = excluded.setting_value,
          updated_by = excluded.updated_by,
          updated_at = excluded.updated_at
      `).bind(
        item.chave,
        item.valor,
        usuarioId
      )
    );

    comandos.push(
      env.DB.prepare(`
        INSERT INTO admin_audit_logs (
          actor_id,
          action,
          target_id,
          details
        )
        VALUES (?, ?, ?, ?)
      `).bind(
        usuarioId,
        "site.settings.update",
        "site",
        JSON.stringify({
          configuracoes: chaves
        })
      )
    );

    await env.DB.batch(comandos);

    return resposta({
      sucesso: true,
      mensagem: "Configurações salvas com sucesso."
    });

  } catch (erro) {
    console.error(
      "Erro ao salvar configurações do site:",
      erro
    );

    return resposta({
      sucesso: false,
      erro: "Não foi possível salvar as configurações."
    }, 500);
  }
}

// ROTEADOR ADMINISTRATIVO

export async function siteSettingsRoute(request, env) {
  const url = new URL(request.url);

  if (url.pathname !== ROTA_ADMIN) {
    return resposta({
      sucesso: false,
      erro: "Rota não encontrada."
    }, 404);
  }

  if (request.method === "GET") {
    return consultarConfiguracoes(request, env);
  }

  if (request.method === "PUT") {
    return salvarConfiguracoes(request, env);
  }

  return resposta({
    sucesso: false,
    erro: "Método não permitido."
  }, 405);
}

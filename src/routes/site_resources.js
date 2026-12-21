
// YUMISITE — GERENCIAMENTO DOS RECURSOS

import { exigirPermissao } from "../utils/permissions.js";

const CHAVE = "resources";
const ROTA = "/api/admin/site-resources";

const LIMITE_JSON = 16 * 1024;
const LIMITE_RECURSOS = 30;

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

async function verificarPermissao(request, env) {
  return exigirPermissao(request, env, "site.settings");
}

function validarRecursos(recursos) {
  if (
    !Array.isArray(recursos) ||
    recursos.length > LIMITE_RECURSOS
  ) {
    return {
      valido: false,
      erro: `Envie uma lista com até ${LIMITE_RECURSOS} recursos.`
    };
  }

  const ids = new Set();

  for (const recurso of recursos) {
    if (
      !recurso ||
      typeof recurso !== "object" ||
      Array.isArray(recurso)
    ) {
      return {
        valido: false,
        erro: "Um dos recursos possui formato inválido."
      };
    }

    const { id, title, description } = recurso;

    if (
      typeof id !== "string" ||
      !/^[a-zA-Z0-9_-]{1,40}$/.test(id)
    ) {
      return {
        valido: false,
        erro: "Um recurso possui identificador inválido."
      };
    }

    if (ids.has(id)) {
      return {
        valido: false,
        erro: "Não podem existir recursos com identificadores repetidos."
      };
    }

    ids.add(id);

    if (
      typeof title !== "string" ||
      !title.trim() ||
      title.length > 80
    ) {
      return {
        valido: false,
        erro: "Os títulos devem ter entre 1 e 80 caracteres."
      };
    }

    if (
      typeof description !== "string" ||
      !description.trim() ||
      description.length > 300
    ) {
      return {
        valido: false,
        erro: "As descrições devem ter entre 1 e 300 caracteres."
      };
    }
  }

  return {
    valido: true
  };
}

// CONSULTAR RECURSOS

async function consultar(request, env) {
  if (!env?.DB) {
    return resposta({
      sucesso: false,
      erro: "Banco de dados indisponível."
    }, 503);
  }

  try {
    const resultado = await env.DB.prepare(`
      SELECT setting_value
      FROM site_settings
      WHERE setting_key = ?
      LIMIT 1
    `).bind(CHAVE).first();

    let recursos = [];

    if (resultado?.setting_value) {
      try {
        recursos = JSON.parse(resultado.setting_value);
      } catch {
        throw new Error("Os recursos armazenados possuem JSON inválido.");
      }
    }

    if (!Array.isArray(recursos)) {
      throw new Error("Os recursos armazenados são inválidos.");
    }

    return resposta({
      sucesso: true,
      recursos
    });

  } catch (erro) {
    console.error("Erro ao consultar recursos:", erro);

    return resposta({
      sucesso: false,
      erro: "Não foi possível carregar os recursos."
    }, 500);
  }
}

// SALVAR RECURSOS

async function salvar(request, env) {
  if (!origemPermitida(request)) {
    return resposta({
      sucesso: false,
      erro: "Origem da solicitação não autorizada."
    }, 403);
  }

  const acesso = await verificarPermissao(request, env);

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
      erro: "Envie os dados em formato JSON."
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

    const recursos = corpo?.recursos;

    const validacao = validarRecursos(recursos);

    if (!validacao.valido) {
      return resposta({
        sucesso: false,
        erro: validacao.erro
      }, 400);
    }

    const usuarioId = acesso.usuario.discord_id;

    const valor = JSON.stringify(recursos);

    await env.DB.batch([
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
        CHAVE,
        valor,
        usuarioId
      ),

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
        "site.resources.update",
        "site",
        JSON.stringify({
          quantidade: recursos.length
        })
      )
    ]);

    return resposta({
      sucesso: true,
      mensagem: "Recursos salvos com sucesso.",
      quantidade: recursos.length
    });

  } catch (erro) {
    console.error("Erro ao salvar recursos:", erro);

    return resposta({
      sucesso: false,
      erro: "Não foi possível salvar os recursos."
    }, 500);
  }
}

// ROTAS PÚBLICA E ADMINISTRATIVA

export async function publicSiteResourcesRoute(request, env) {
  if (request.method !== "GET") {
    return resposta({
      sucesso: false,
      erro: "Método não permitido."
    }, 405);
  }

  return consultar(request, env);
}

export async function siteResourcesRoute(request, env) {
  const url = new URL(request.url);

  if (url.pathname !== ROTA) {
    return resposta({
      sucesso: false,
      erro: "Rota não encontrada."
    }, 404);
  }

  if (request.method === "GET") {
    const acesso = await verificarPermissao(request, env);

    if (!acesso.permitido) {
      return acesso.response;
    }

    return consultar(request, env);
  }

  if (request.method === "PUT") {
    return salvar(request, env);
  }

  return resposta({
    sucesso: false,
    erro: "Método não permitido."
  }, 405);
}


 // YUMISITE — APROVAÇÃO DE ALTERAÇÕES DO SITE

import { verificarSessao } from "../utils/discord_auth.js";

const ROTA = "/api/admin/site-approvals";
const LIMITE_JSON = 16 * 1024;
const LIMITE_NOTA = 500;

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
  try {
    return request.headers.get("Origin") === new URL(request.url).origin;
  } catch {
    return false;
  }
}

function idFundadorPermitido(env, discordId) {
  const valor = env?.YUMI_FOUNDER_IDS;

  if (typeof valor !== "string" || !valor.trim()) return false;

  const ids = valor.split(",").map(id => id.trim()).filter(Boolean);

  if (
    ids.length !== 2 ||
    new Set(ids).size !== 2 ||
    ids.some(id => !/^\d{17,20}$/.test(id))
  ) return false;

  return ids.includes(String(discordId || "").trim());
}

async function verificarFundador(request, env) {
  const usuario = await verificarSessao(request, env);

  if (!usuario) {
    return {
      autorizado: false,
      response: resposta({ sucesso: false, erro: "Autenticação necessária." }, 401)
    };
  }

  const idsConfigurados = typeof env?.YUMI_FOUNDER_IDS === "string"
    ? env.YUMI_FOUNDER_IDS.split(",").map(id => id.trim()).filter(Boolean)
    : [];

  if (
    idsConfigurados.length !== 2 ||
    new Set(idsConfigurados).size !== 2 ||
    idsConfigurados.some(id => !/^\d{17,20}$/.test(id))
  ) {
    console.error("YUMI_FOUNDER_IDS ausente ou configurada incorretamente.");

    return {
      autorizado: false,
      response: resposta({
        sucesso: false,
        erro: "A proteção dos fundadores não está configurada corretamente."
      }, 503)
    };
  }

  const fundador = Array.isArray(usuario.cargos) &&
    usuario.cargos.some(cargo => cargo.chave === "fundador");

  const idAutorizado = idFundadorPermitido(env, usuario.discord_id);

  if (!fundador || !idAutorizado) {
    return {
      autorizado: false,
      response: resposta({
        sucesso: false,
        erro: "Sua conta não está autorizada a revisar alterações do site."
      }, 403)
    };
  }

  return { autorizado: true, usuario };
}

function validarConfiguracoes(configuracoes) {
  if (
    !configuracoes ||
    typeof configuracoes !== "object" ||
    Array.isArray(configuracoes)
  ) return false;

  const chaves = Object.keys(configuracoes);

  if (
    chaves.length === 0 ||
    chaves.some(chave =>
      !Object.prototype.hasOwnProperty.call(CONFIGURACOES_PERMITIDAS, chave)
    )
  ) return false;

  return chaves.every(chave =>
    typeof configuracoes[chave] === "string" &&
    configuracoes[chave].length <= CONFIGURACOES_PERMITIDAS[chave]
  );
}

function validarRecursos(recursos) {
  if (!Array.isArray(recursos) || recursos.length > 30) return false;

  const ids = new Set();

  for (const recurso of recursos) {
    if (!recurso || typeof recurso !== "object" || Array.isArray(recurso)) {
      return false;
    }

    if (
      typeof recurso.id !== "string" ||
      !/^[a-zA-Z0-9_-]{1,40}$/.test(recurso.id) ||
      ids.has(recurso.id)
    ) return false;

    ids.add(recurso.id);

    if (
      typeof recurso.title !== "string" ||
      !recurso.title.trim() ||
      recurso.title.length > 80
    ) return false;

    if (
      typeof recurso.description !== "string" ||
      !recurso.description.trim() ||
      recurso.description.length > 300
    ) return false;
  }

  return true;
}

function validarImagens(imagens) {
  if (!Array.isArray(imagens) || imagens.length > 30) return false;

  const ids = new Set();

  for (const imagem of imagens) {
    if (!imagem || typeof imagem !== "object" || Array.isArray(imagem)) {
      return false;
    }

    if (
      typeof imagem.id !== "string" ||
      !/^[a-zA-Z0-9_-]{1,40}$/.test(imagem.id) ||
      ids.has(imagem.id)
    ) return false;

    ids.add(imagem.id);

    if (
      typeof imagem.title !== "string" ||
      !imagem.title.trim() ||
      imagem.title.length > 80
    ) return false;

    if (
      typeof imagem.description !== "string" ||
      imagem.description.length > 300
    ) return false;

    if (
      typeof imagem.image_url !== "string" ||
      !/^\/images\/[A-Za-z0-9][A-Za-z0-9._-]{0,120}\.(png|jpe?g|webp|gif)$/i.test(imagem.image_url) ||
      imagem.image_url.includes("..")
    ) return false;
  }

  return true;
}

function validarAlteracao(tipo, dados) {
  if (tipo === "site_settings") {
    return validarConfiguracoes(dados?.configuracoes);
  }

  if (tipo === "resources") {
    return validarRecursos(dados?.recursos);
  }

  if (tipo === "images") {
    return validarImagens(dados?.imagens);
  }

  return false;
}

// LISTAR SOLICITAÇÕES PENDENTES

async function listar(env, usuario) {
  try {
    const resultado = await env.DB.prepare(`
      SELECT
        scr.id,
        scr.change_type,
        scr.change_data,
        scr.status,
        scr.submitted_by,
        COALESCE(
          NULLIF(au.username, ''),
          'Usuário não identificado'
        ) AS submitter_name,
        scr.created_at
      FROM site_change_requests scr
      LEFT JOIN admin_users au
        ON au.discord_id = scr.submitted_by
      WHERE scr.status = 'pendente'
      ORDER BY scr.created_at ASC
      LIMIT 100
    `).all();

    const solicitacoes = (resultado.results || []).map(item => {
      let dados = null;

      try {
        dados = JSON.parse(item.change_data);
      } catch {
        dados = null;
      }

      return {
        id: item.id,
        tipo: item.change_type,
        dados,
        status: item.status,
        enviado_por: item.submitter_name,
        criado_em: item.created_at
      };
    });

    return resposta({
      sucesso: true,
      solicitacoes,
      total: solicitacoes.length,
      usuario: usuario.discord_id
    });

  } catch (erro) {
    console.error("Erro ao listar aprovações:", erro);

    return resposta({
      sucesso: false,
      erro: "Não foi possível carregar as solicitações."
    }, 500);
  }
}

// REVISAR SOLICITAÇÃO

async function revisar(request, env, usuario) {
  if (!origemPermitida(request)) {
    return resposta({
      sucesso: false,
      erro: "Origem da solicitação não autorizada."
    }, 403);
  }

  const tipoConteudo = request.headers.get("Content-Type") || "";

  if (!tipoConteudo.toLowerCase().includes("application/json")) {
    return resposta({
      sucesso: false,
      erro: "Envie os dados em formato JSON."
    }, 415);
  }

  try {
    const texto = await request.text();

    if (!texto || new TextEncoder().encode(texto).length > LIMITE_JSON) {
      return resposta({
        sucesso: false,
        erro: "Conteúdo vazio ou muito grande."
      }, 413);
    }

    let corpo;

    try {
      corpo = JSON.parse(texto);
    } catch {
      return resposta({ sucesso: false, erro: "JSON inválido." }, 400);
    }

    const id = Number(corpo?.id);
    const decisao = corpo?.decisao;
    const nota = corpo?.nota ?? "";

    if (!Number.isSafeInteger(id) || id <= 0) {
      return resposta({
        sucesso: false,
        erro: "Identificador da solicitação inválido."
      }, 400);
    }

    if (!["aprovada", "rejeitada"].includes(decisao)) {
      return resposta({ sucesso: false, erro: "Decisão inválida." }, 400);
    }

    if (typeof nota !== "string" || nota.length > LIMITE_NOTA) {
      return resposta({
        sucesso: false,
        erro: "A observação ultrapassa o limite permitido."
      }, 400);
    }

    const solicitacao = await env.DB.prepare(`
      SELECT id, change_type, change_data, status
      FROM site_change_requests
      WHERE id = ?
      LIMIT 1
    `).bind(id).first();

    if (!solicitacao) {
      return resposta({
        sucesso: false,
        erro: "Solicitação não encontrada."
      }, 404);
    }

    if (solicitacao.status !== "pendente") {
      return resposta({
        sucesso: false,
        erro: "Esta solicitação já foi analisada."
      }, 409);
    }

    let dados;

    try {
      dados = JSON.parse(solicitacao.change_data);
    } catch {
      return resposta({
        sucesso: false,
        erro: "Os dados da solicitação estão inválidos."
      }, 400);
    }

    if (!validarAlteracao(solicitacao.change_type, dados)) {
      return resposta({
        sucesso: false,
        erro: "A alteração contém dados inválidos e não pode ser aplicada."
      }, 400);
    }

    const usuarioId = usuario.discord_id;
    const comandos = [];

    // RESERVAR A REVISÃO

    comandos.push(
      env.DB.prepare(`
        UPDATE site_change_requests
        SET
          status = ?,
          reviewed_by = ?,
          review_note = ?,
          reviewed_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
        WHERE id = ?
          AND status = 'pendente'
      `).bind(decisao, usuarioId, nota.trim(), id)
    );

    // REGISTRAR AUDITORIA APENAS SE A RESERVA FUNCIONOU

    comandos.push(
      env.DB.prepare(`
        INSERT INTO admin_audit_logs (
          actor_id,
          action,
          target_id,
          details
        )
        SELECT ?, ?, ?, ?
        WHERE changes() = 1
      `).bind(
        usuarioId,
        decisao === "aprovada"
          ? "site.change.approve"
          : "site.change.reject",
        String(id),
        JSON.stringify({
          tipo: solicitacao.change_type,
          nota: nota.trim()
        })
      )
    );

    // PUBLICAR CONFIGURAÇÕES

    if (
      decisao === "aprovada" &&
      solicitacao.change_type === "site_settings"
    ) {
      for (const [chave, valor] of Object.entries(dados.configuracoes)) {
        comandos.push(
          env.DB.prepare(`
            INSERT INTO site_settings (
              setting_key,
              setting_value,
              updated_by,
              updated_at
            )
            SELECT ?, ?, ?,
              strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
            WHERE EXISTS (
              SELECT 1
              FROM site_change_requests
              WHERE id = ?
                AND status = 'aprovada'
                AND reviewed_by = ?
            )
            ON CONFLICT(setting_key) DO UPDATE SET
              setting_value = excluded.setting_value,
              updated_by = excluded.updated_by,
              updated_at = excluded.updated_at
          `).bind(chave, valor, usuarioId, id, usuarioId)
        );
      }
    }

    // PUBLICAR RECURSOS

    if (
      decisao === "aprovada" &&
      solicitacao.change_type === "resources"
    ) {
      comandos.push(
        env.DB.prepare(`
          INSERT INTO site_settings (
            setting_key,
            setting_value,
            updated_by,
            updated_at
          )
          SELECT
            'resources',
            ?,
            ?,
            strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
          WHERE EXISTS (
            SELECT 1
            FROM site_change_requests
            WHERE id = ?
              AND status = 'aprovada'
              AND reviewed_by = ?
          )
          ON CONFLICT(setting_key) DO UPDATE SET
            setting_value = excluded.setting_value,
            updated_by = excluded.updated_by,
            updated_at = excluded.updated_at
        `).bind(
          JSON.stringify(dados.recursos),
          usuarioId,
          id,
          usuarioId
        )
      );
    }

    // PUBLICAR IMAGENS

    if (
      decisao === "aprovada" &&
      solicitacao.change_type === "images"
    ) {
      comandos.push(
        env.DB.prepare(`
          DELETE FROM site_images
          WHERE EXISTS (
            SELECT 1
            FROM site_change_requests
            WHERE id = ?
              AND status = 'aprovada'
              AND reviewed_by = ?
          )
        `).bind(id, usuarioId)
      );

      for (let i = 0; i < dados.imagens.length; i++) {
        const imagem = dados.imagens[i];

        comandos.push(
          env.DB.prepare(`
            INSERT INTO site_images (
              id,
              title,
              description,
              image_url,
              sort_order,
              updated_by,
              updated_at
            )
            SELECT
              ?, ?, ?, ?, ?, ?,
              strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
            WHERE EXISTS (
              SELECT 1
              FROM site_change_requests
              WHERE id = ?
                AND status = 'aprovada'
                AND reviewed_by = ?
            )
          `).bind(
            imagem.id,
            imagem.title.trim(),
            imagem.description,
            imagem.image_url,
            i,
            usuarioId,
            id,
            usuarioId
          )
        );
      }
    }

    const resultados = await env.DB.batch(comandos);

    if (resultados[0]?.meta?.changes !== 1) {
      return resposta({
        sucesso: false,
        erro: "A solicitação já foi analisada por outra pessoa."
      }, 409);
    }

    return resposta({
      sucesso: true,
      mensagem: decisao === "aprovada"
        ? "Alteração aprovada e publicada."
        : "Alteração rejeitada.",
      id,
      status: decisao
    });

  } catch (erro) {
    console.error("Erro ao revisar solicitação:", erro);

    return resposta({
      sucesso: false,
      erro: "Não foi possível revisar esta solicitação."
    }, 500);
  }
}

// ROTA PRINCIPAL

export async function siteApprovalsRoute(request, env) {
  const url = new URL(request.url);

  if (url.pathname !== ROTA) {
    return resposta({
      sucesso: false,
      erro: "Rota não encontrada."
    }, 404);
  }

  if (!env?.DB) {
    return resposta({
      sucesso: false,
      erro: "Banco de dados indisponível."
    }, 503);
  }

  const acesso = await verificarFundador(request, env);

  if (!acesso.autorizado) {
    return acesso.response;
  }

  if (request.method === "GET") {
    return listar(env, acesso.usuario);
  }

  if (request.method === "POST") {
    return revisar(request, env, acesso.usuario);
  }

  return resposta({
    sucesso: false,
    erro: "Método não permitido."
  }, 405);
}

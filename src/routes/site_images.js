
 // YUMISITE — GERENCIAMENTO DE IMAGENS

import { exigirPermissao } from "../utils/permissions.js";

const ROTA_ADMIN = "/api/admin/site-images";
const ROTA_PUBLICA = "/api/site-images";
const LIMITE_JSON = 16 * 1024;
const LIMITE_IMAGENS = 30;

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

function validarImagens(imagens) {
  if (!Array.isArray(imagens) || imagens.length > LIMITE_IMAGENS) {
    return {
      valido: false,
      erro: `Envie uma lista com até ${LIMITE_IMAGENS} imagens.`
    };
  }

  const ids = new Set();

  for (let i = 0; i < imagens.length; i++) {
    const imagem = imagens[i];

    if (!imagem || typeof imagem !== "object" || Array.isArray(imagem)) {
      return { valido: false, erro: "Uma imagem possui formato inválido." };
    }

    const { id, title, description, image_url } = imagem;

    if (
      typeof id !== "string" ||
      !/^[a-zA-Z0-9_-]{1,40}$/.test(id) ||
      ids.has(id)
    ) {
      return { valido: false, erro: "Identificador de imagem inválido ou repetido." };
    }

    ids.add(id);

    if (
      typeof title !== "string" ||
      !title.trim() ||
      title.length > 80
    ) {
      return { valido: false, erro: "Os títulos devem ter entre 1 e 80 caracteres." };
    }

    if (
      typeof description !== "string" ||
      description.length > 300
    ) {
      return { valido: false, erro: "Uma descrição ultrapassou 300 caracteres." };
    }

    if (
      typeof image_url !== "string" ||
      !/^\/images\/[A-Za-z0-9][A-Za-z0-9._-]{0,120}\.(png|jpe?g|webp|gif)$/i.test(image_url) ||
      image_url.includes("..")
    ) {
      return {
        valido: false,
        erro: "Use um caminho local válido, como /images/banner.webp."
      };
    }
  }

  return { valido: true };
}

async function consultarImagens(env) {
  if (!env?.DB) {
    return resposta({ sucesso: false, erro: "Banco de dados indisponível." }, 503);
  }

  try {
    const resultado = await env.DB.prepare(`
      SELECT id, title, description, image_url, sort_order
      FROM site_images
      ORDER BY sort_order ASC, title COLLATE NOCASE ASC
      LIMIT 30
    `).all();

    return resposta({
      sucesso: true,
      imagens: resultado.results || []
    });
  } catch (erro) {
    console.error("Erro ao consultar imagens:", erro);
    return resposta({ sucesso: false, erro: "Não foi possível carregar as imagens." }, 500);
  }
}

async function enviarParaAprovacao(request, env) {
  if (!origemPermitida(request)) {
    return resposta({ sucesso: false, erro: "Origem não autorizada." }, 403);
  }

  const acesso = await exigirPermissao(request, env, "site.settings");

  if (!acesso.permitido) {
    return acesso.response;
  }

  if (!env?.DB) {
    return resposta({ sucesso: false, erro: "Banco de dados indisponível." }, 503);
  }

  const contentType = request.headers.get("Content-Type") || "";

  if (!contentType.toLowerCase().includes("application/json")) {
    return resposta({ sucesso: false, erro: "Envie os dados em formato JSON." }, 415);
  }

  try {
    const texto = await request.text();

    if (!texto || new TextEncoder().encode(texto).length > LIMITE_JSON) {
      return resposta({ sucesso: false, erro: "Conteúdo vazio ou muito grande." }, 413);
    }

    let corpo;

    try {
      corpo = JSON.parse(texto);
    } catch {
      return resposta({ sucesso: false, erro: "JSON inválido." }, 400);
    }

    const imagens = corpo?.imagens;
    const validacao = validarImagens(imagens);

    if (!validacao.valido) {
      return resposta({ sucesso: false, erro: validacao.erro }, 400);
    }

    const usuarioId = acesso.usuario.discord_id;

    await env.DB.batch([
      env.DB.prepare(`
        INSERT INTO site_change_requests (
          change_type,
          change_data,
          status,
          submitted_by
        )
        VALUES ('images', ?, 'pendente', ?)
      `).bind(JSON.stringify({ imagens }), usuarioId),

      env.DB.prepare(`
        INSERT INTO admin_audit_logs (
          actor_id,
          action,
          target_id,
          details
        )
        VALUES (?, 'site.images.submit', 'site', ?)
      `).bind(
        usuarioId,
        JSON.stringify({ quantidade: imagens.length })
      )
    ]);

    return resposta({
      sucesso: true,
      pendente: true,
      mensagem: "Imagens enviadas para aprovação dos fundadores.",
      quantidade: imagens.length
    });

  } catch (erro) {
    console.error("Erro ao enviar imagens:", erro);
    return resposta({
      sucesso: false,
      erro: "Não foi possível enviar as imagens para aprovação."
    }, 500);
  }
}

export async function publicSiteImagesRoute(request, env) {
  if (request.method !== "GET") {
    return resposta({ sucesso: false, erro: "Método não permitido." }, 405);
  }

  return consultarImagens(env);
}

export async function siteImagesRoute(request, env) {
  const url = new URL(request.url);

  if (url.pathname !== ROTA_ADMIN) {
    return resposta({ sucesso: false, erro: "Rota não encontrada." }, 404);
  }

  if (request.method === "GET") {
    const acesso = await exigirPermissao(request, env, "site.settings");

    if (!acesso.permitido) {
      return acesso.response;
    }

    return consultarImagens(env);
  }

  if (request.method === "PUT") {
    return enviarParaAprovacao(request, env);
  }

  return resposta({ sucesso: false, erro: "Método não permitido." }, 405);
}

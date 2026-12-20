
// YUMISITE — ABERTURA PÚBLICA DE ATENDIMENTOS

import { gerarHash } from "../utils/discord_auth.js";

const COOKIE_SESSION = "yumi_public_session";
const LIMITE_JSON = 16 * 1024;

const CATEGORIAS_VALIDAS = new Set([
  "feedback",
  "denuncia",
  "suporte",
  "sugestao"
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

function origemPermitida(request) {
  return request.headers.get("Origin") ===
    new URL(request.url).origin;
}

function lerCookie(request, nome) {
  const cookies = request.headers.get("Cookie") || "";

  const encontrado = cookies
    .split(";")
    .map(item => item.trim())
    .find(item => item.startsWith(nome + "="));

  if (!encontrado) return null;

  try {
    return decodeURIComponent(
      encontrado.substring(nome.length + 1)
    );
  } catch {
    return null;
  }
}

// VALIDAR SESSÃO DISCORD

async function consultarUsuario(request, env) {
  const token = lerCookie(request, COOKIE_SESSION);

  if (!token || !/^[a-f0-9]{64}$/.test(token)) {
    return null;
  }

  const hash = await gerarHash(token);

  const sessao = await env.DB.prepare(`
    SELECT discord_id, username, expires_at
    FROM public_sessions
    WHERE token_hash = ?
    LIMIT 1
  `).bind(hash).first();

  if (
    !sessao ||
    Date.parse(sessao.expires_at) <= Date.now() ||
    !/^\d{17,20}$/.test(sessao.discord_id)
  ) {
    if (sessao) {
      await env.DB.prepare(
        "DELETE FROM public_sessions WHERE token_hash = ?"
      ).bind(hash).run();
    }

    return null;
  }

  return {
    discord_id: sessao.discord_id,
    username: sessao.username
  };
}

// LER E VALIDAR JSON

async function lerJson(request) {
  const tamanho = Number(
    request.headers.get("Content-Length")
  );

  if (
    Number.isFinite(tamanho) &&
    tamanho > LIMITE_JSON
  ) {
    return {
      erro: "O conteúdo enviado é muito grande.",
      status: 413
    };
  }

  try {
    const texto = await request.text();

    if (
      new TextEncoder().encode(texto).byteLength >
      LIMITE_JSON
    ) {
      return {
        erro: "O conteúdo enviado é muito grande.",
        status: 413
      };
    }

    const dados = JSON.parse(texto);

    if (
      !dados ||
      typeof dados !== "object" ||
      Array.isArray(dados)
    ) {
      return {
        erro: "Dados inválidos.",
        status: 400
      };
    }

    return { dados };

  } catch {
    return {
      erro: "JSON inválido.",
      status: 400
    };
  }
}

// CRIAR ATENDIMENTO

async function criarAtendimento(request, env) {
  if (!origemPermitida(request)) {
    return resposta({
      sucesso: false,
      erro: "Origem não autorizada."
    }, 403);
  }

  let usuario;

  try {
    usuario = await consultarUsuario(request, env);
  } catch (erro) {
    console.error("Erro ao validar sessão pública:", erro);

    return resposta({
      sucesso: false,
      erro: "Não foi possível validar sua sessão."
    }, 503);
  }

  if (!usuario) {
    return resposta({
      sucesso: false,
      erro: "Você precisa entrar com sua conta Discord."
    }, 401);
  }

  const leitura = await lerJson(request);

  if (leitura.erro) {
    return resposta({
      sucesso: false,
      erro: leitura.erro
    }, leitura.status);
  }

  const dados = leitura.dados;

  const categoria =
    typeof dados.categoria === "string"
      ? dados.categoria.trim()
      : "";

  const titulo =
    typeof dados.titulo === "string"
      ? dados.titulo.trim()
      : "";

  const descricao =
    typeof dados.descricao === "string"
      ? dados.descricao.trim()
      : "";

  if (!CATEGORIAS_VALIDAS.has(categoria)) {
    return resposta({
      sucesso: false,
      erro: "Selecione uma categoria válida."
    }, 400);
  }

  if (titulo.length < 5 || titulo.length > 120) {
    return resposta({
      sucesso: false,
      erro: "O título deve ter entre 5 e 120 caracteres."
    }, 400);
  }

  if (
    descricao.length < 20 ||
    descricao.length > 5000
  ) {
    return resposta({
      sucesso: false,
      erro: "A descrição deve ter entre 20 e 5000 caracteres."
    }, 400);
  }

  const protocolo = "YUMI-" +
    new Date().toISOString().slice(0, 10).replace(/-/g, "") +
    "-" +
    crypto.randomUUID().replace(/-/g, "").slice(0, 8).toUpperCase();

  try {
    await env.DB.batch([
      env.DB.prepare(`
        INSERT INTO service_tickets (
          protocol,
          category,
          title,
          description,
          author_discord_id,
          author_name,
          status,
          priority
        ) VALUES (?, ?, ?, ?, ?, ?, 'aberto', 'normal')
      `).bind(
        protocolo,
        categoria,
        titulo,
        descricao,
        usuario.discord_id,
        usuario.username.slice(0, 100)
      ),

      env.DB.prepare(`
        INSERT INTO service_ticket_history (
          ticket_id,
          actor_discord_id,
          action,
          details
        )
        SELECT
          id,
          ?,
          'atendimento.criado',
          ?
        FROM service_tickets
        WHERE protocol = ?
      `).bind(
        usuario.discord_id,
        JSON.stringify({
          categoria: categoria,
          origem: "site_publico"
        }),
        protocolo
      )
    ]);

    return resposta({
      sucesso: true,
      mensagem: "Atendimento criado com sucesso.",
      protocolo: protocolo
    }, 201);

  } catch (erro) {
    console.error("Erro ao criar atendimento:", erro);

    return resposta({
      sucesso: false,
      erro: "Não foi possível registrar seu atendimento."
    }, 500);
  }
}

// ROTA PÚBLICA

export async function publicServiceCenterRoute(request, env) {
  if (!env?.DB) {
    return resposta({
      sucesso: false,
      erro: "Banco de dados indisponível."
    }, 503);
  }

  const url = new URL(request.url);

  if (
    url.pathname === "/api/public/service-center" &&
    request.method === "POST"
  ) {
    return criarAtendimento(request, env);
  }

  return resposta({
    sucesso: false,
    erro: "Rota não encontrada."
  }, 404);
}

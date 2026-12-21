
// YUMISITE — CENTRAL PÚBLICA DE ATENDIMENTO

import { gerarHash } from "../utils/discord_auth.js";

const COOKIE_SESSION = "yumi_public_session";
const LIMITE_JSON = 16 * 1024;
const LIMITE_ATENDIMENTOS = 20;

const CATEGORIAS_VALIDAS = new Set([
  "feedback",
  "denuncia",
  "suporte",
  "sugestao"
]);

const STATUS_FECHADOS = new Set([
  "resolvido",
  "arquivado"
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

  if (titulo.length < 10 || titulo.length > 80) {
    return resposta({
      sucesso: false,
      erro: "O título deve ter entre 10 e 80 caracteres."
    }, 400);
  }

  if (
    descricao.length < 20 ||
    descricao.length > 1000
  ) {
    return resposta({
      sucesso: false,
      erro: "A descrição deve ter entre 20 e 1000 caracteres."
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
        (usuario.username || "Usuário Discord").slice(0, 100)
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
          categoria,
          origem: "site_publico"
        }),
        protocolo
      )
    ]);

    return resposta({
      sucesso: true,
      mensagem: "Atendimento criado com sucesso.",
      protocolo
    }, 201);

  } catch (erro) {
    console.error("Erro ao criar atendimento:", erro);

    return resposta({
      sucesso: false,
      erro: "Não foi possível registrar seu atendimento."
    }, 500);
  }
}

// CONSULTAR OS ATENDIMENTOS DO PRÓPRIO USUÁRIO

async function listarMeusAtendimentos(request, env) {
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

  try {
    const resultado = await env.DB.prepare(`
      SELECT
        id,
        protocol,
        category,
        title,
        description,
        status,
        priority,
        created_at,
        updated_at,
        closed_at
      FROM service_tickets
      WHERE author_discord_id = ?
      ORDER BY id DESC
      LIMIT ?
    `).bind(
      usuario.discord_id,
      LIMITE_ATENDIMENTOS
    ).all();

    const atendimentos = [];

    for (const atendimento of resultado.results || []) {
      const consultaMensagens = await env.DB.prepare(`
        SELECT
          author_discord_id,
          author_name,
          message,
          created_at
        FROM service_ticket_messages
        WHERE ticket_id = ?
          AND visibility = 'publica'
        ORDER BY id ASC
      `).bind(atendimento.id).all();

      const mensagens = (consultaMensagens.results || []).map(
        mensagem => ({
          author_name: mensagem.author_name,
          message: mensagem.message,
          created_at: mensagem.created_at,
          is_staff:
            mensagem.author_discord_id !== usuario.discord_id
        })
      );

      atendimentos.push({
        ...atendimento,
        mensagens
      });
    }

    return resposta({
      sucesso: true,
      atendimentos
    });

  } catch (erro) {
    console.error(
      "Erro ao consultar atendimentos do usuário:",
      erro
    );

    return resposta({
      sucesso: false,
      erro: "Não foi possível consultar seus atendimentos."
    }, 500);
  }
}

// RESPONDER AO PRÓPRIO ATENDIMENTO

async function responderAtendimento(request, env, id) {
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

  const mensagem =
    typeof leitura.dados.message === "string"
      ? leitura.dados.message.trim()
      : "";

  if (!mensagem || mensagem.length > 3000) {
    return resposta({
      sucesso: false,
      erro: "A mensagem deve ter entre 1 e 3000 caracteres."
    }, 400);
  }

  try {
    const atendimento = await env.DB.prepare(`
      SELECT id, status
      FROM service_tickets
      WHERE id = ?
        AND author_discord_id = ?
      LIMIT 1
    `).bind(
      id,
      usuario.discord_id
    ).first();

    if (!atendimento) {
      return resposta({
        sucesso: false,
        erro: "Atendimento não encontrado."
      }, 404);
    }

    if (STATUS_FECHADOS.has(atendimento.status)) {
      return resposta({
        sucesso: false,
        erro: "Este atendimento está encerrado e não aceita novas mensagens."
      }, 409);
    }

    // A ÚLTIMA MENSAGEM PÚBLICA PRECISA SER DA EQUIPE

    const ultimaMensagem = await env.DB.prepare(`
      SELECT author_discord_id
      FROM service_ticket_messages
      WHERE ticket_id = ?
        AND visibility = 'publica'
      ORDER BY id DESC
      LIMIT 1
    `).bind(id).first();

    if (
      !ultimaMensagem ||
      ultimaMensagem.author_discord_id === usuario.discord_id
    ) {
      return resposta({
        sucesso: false,
        erro: "Aguarde a equipe responder antes de enviar outra mensagem."
      }, 409);
    }

    await env.DB.batch([
      env.DB.prepare(`
        INSERT INTO service_ticket_messages (
          ticket_id,
          author_discord_id,
          author_name,
          message,
          visibility
        ) VALUES (?, ?, ?, ?, 'publica')
      `).bind(
        id,
        usuario.discord_id,
        (usuario.username || "Usuário Discord").slice(0, 100),
        mensagem
      ),

      env.DB.prepare(`
        UPDATE service_tickets
        SET
          status = CASE
            WHEN status = 'aguardando_usuario' THEN 'aberto'
            ELSE status
          END,
          updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
          AND author_discord_id = ?
      `).bind(
        id,
        usuario.discord_id
      ),

      env.DB.prepare(`
        INSERT INTO service_ticket_history (
          ticket_id,
          actor_discord_id,
          action,
          details
        ) VALUES (?, ?, 'mensagem.adicionada', ?)
      `).bind(
        id,
        usuario.discord_id,
        JSON.stringify({
          origem: "site_publico",
          visibility: "publica"
        })
      )
    ]);

    return resposta({
      sucesso: true,
      mensagem: "Resposta enviada com sucesso."
    }, 201);

  } catch (erro) {
    console.error("Erro ao responder atendimento:", erro);

    return resposta({
      sucesso: false,
      erro: "Não foi possível enviar sua resposta."
    }, 500);
  }
}

// ROTAS PÚBLICAS

export async function publicServiceCenterRoute(request, env) {
  if (!env?.DB) {
    return resposta({
      sucesso: false,
      erro: "Banco de dados indisponível."
    }, 503);
  }

  const url = new URL(request.url);

  if (url.pathname === "/api/public/service-center") {
    if (request.method === "POST") {
      return criarAtendimento(request, env);
    }

    if (request.method === "GET") {
      return listarMeusAtendimentos(request, env);
    }

    return resposta({
      sucesso: false,
      erro: "Método não permitido."
    }, 405);
  }

  const mensagens = url.pathname.match(
    /^\/api\/public\/service-center\/([1-9]\d*)\/messages$/
  );

  if (mensagens) {
    const id = Number(mensagens[1]);

    if (!Number.isSafeInteger(id)) {
      return resposta({
        sucesso: false,
        erro: "Identificador inválido."
      }, 400);
    }

    if (request.method === "POST") {
      return responderAtendimento(request, env, id);
    }

    return resposta({
      sucesso: false,
      erro: "Método não permitido."
    }, 405);
  }

  return resposta({
    sucesso: false,
    erro: "Rota não encontrada."
  }, 404);
}

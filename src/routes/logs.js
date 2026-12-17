
// YUMISITE — CENTRAL DE LOGS

import { exigirPermissao } from "../utils/permissions.js";

const LIMITE_CORPO = 16000;
const LIMITE_PAGINA = 50;

function resposta(dados, status = 200) {
  return new Response(JSON.stringify(dados), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store"
    }
  });
}

function compararSegredos(a, b) {
  if (typeof a !== "string" || typeof b !== "string") {
    return false;
  }

  if (!a || a.length !== b.length) return false;

  let diferenca = 0;

  for (let i = 0; i < a.length; i++) {
    diferenca |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }

  return diferenca === 0;
}

// RECEBER LOGS DO BOT
async function receberLogs(request, env) {
  const segredo = env.YUMI_LOGS_SECRET;
  const autorizacao = request.headers.get("Authorization") || "";

  const recebido = autorizacao.startsWith("Bearer ")
    ? autorizacao.slice(7)
    : "";

  if (!compararSegredos(segredo, recebido)) {
    return resposta({ erro: "Não autorizado." }, 401);
  }

  if (!env.DB) {
    return resposta({
      erro: "Banco de dados indisponível."
    }, 500);
  }

  const tamanho = Number(request.headers.get("Content-Length") || 0);

  if (tamanho > LIMITE_CORPO) {
    return resposta({
      erro: "Registro muito grande."
    }, 413);
  }

  let texto;
  let dados;

  try {
    texto = await request.text();

    if (new TextEncoder().encode(texto).byteLength > LIMITE_CORPO) {
      return resposta({
        erro: "Registro muito grande."
      }, 413);
    }

    dados = JSON.parse(texto);
  } catch {
    return resposta({
      erro: "JSON inválido."
    }, 400);
  }

  if (!dados || typeof dados !== "object" || Array.isArray(dados)) {
    return resposta({
      erro: "Formato inválido."
    }, 400);
  }

  const campos = [
    "tipo",
    "evento",
    "origem",
    "detalhes",
    "guild_id",
    "guild_nome",
    "usuario_id",
    "usuario_nome"
  ];

  for (const campo of campos) {
    if (
      dados[campo] !== undefined &&
      (typeof dados[campo] !== "string" || dados[campo].length > 2000)
    ) {
      return resposta({
        erro: `Campo inválido: ${campo}`
      }, 400);
    }
  }

  if (!dados.tipo || !dados.evento || !dados.origem || !dados.detalhes) {
    return resposta({
      erro: "Campos obrigatórios ausentes."
    }, 400);
  }

  try {
    await env.DB.prepare(`
      INSERT INTO yumi_logs (
        tipo,
        evento,
        origem,
        guild_id,
        guild_nome,
        usuario_id,
        usuario_nome,
        detalhes
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).bind(
      dados.tipo,
      dados.evento,
      dados.origem,
      dados.guild_id || null,
      dados.guild_nome || null,
      dados.usuario_id || null,
      dados.usuario_nome || null,
      dados.detalhes
    ).run();

    return resposta({
      sucesso: true,
      mensagem: "Log registrado."
    });

  } catch (erro) {
    console.error("Erro ao salvar log:", erro);

    return resposta({
      erro: "Não foi possível salvar o registro."
    }, 500);
  }
}

// CONSULTAR LOGS ADMINISTRATIVOS
async function consultarLogs(request, env) {
  const acesso = await exigirPermissao(request, env, "logs.view");

  if (!acesso.permitido) return acesso.response;

  if (!env.DB) {
    return resposta({
      sucesso: false,
      erro: "Banco de dados indisponível."
    }, 500);
  }

  const url = new URL(request.url);

  const pagina = Number(url.searchParams.get("pagina") || 1);
  const limite = Number(url.searchParams.get("limite") || 25);

  if (
    !Number.isSafeInteger(pagina) ||
    pagina < 1 ||
    !Number.isSafeInteger(limite) ||
    limite < 1 ||
    limite > LIMITE_PAGINA
  ) {
    return resposta({
      sucesso: false,
      erro: "Parâmetros de paginação inválidos."
    }, 400);
  }

  const deslocamento = (pagina - 1) * limite;

  if (!Number.isSafeInteger(deslocamento)) {
    return resposta({
      sucesso: false,
      erro: "Página inválida."
    }, 400);
  }

  try {
    const totalResultado = await env.DB.prepare(`
      SELECT COUNT(*) AS total
      FROM yumi_logs
    `).first();

    const resultado = await env.DB.prepare(`
      SELECT
        id,
        tipo,
        evento,
        origem,
        guild_id,
        guild_nome,
        usuario_id,
        usuario_nome,
        detalhes,
        criado_em
      FROM yumi_logs
      ORDER BY id DESC
      LIMIT ? OFFSET ?
    `).bind(limite, deslocamento).all();

    return resposta({
      sucesso: true,
      pagina,
      limite,
      total: totalResultado?.total || 0,
      logs: resultado.results || []
    });

  } catch (erro) {
    console.error("Erro ao consultar logs:", erro);

    return resposta({
      sucesso: false,
      erro: "Não foi possível consultar os registros."
    }, 500);
  }
}

// ROTEADOR
export async function logsRoute(request, env) {
  if (request.method === "POST") {
    return receberLogs(request, env);
  }

  if (request.method === "GET") {
    return consultarLogs(request, env);
  }

  return resposta({
    sucesso: false,
    erro: "Método não permitido."
  }, 405);
}

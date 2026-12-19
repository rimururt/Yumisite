
// YUMISITE — CENTRAL DE LOGS

import { exigirPermissao } from "../utils/permissions.js";

const LIMITE_CORPO = 16000;
const LIMITE_PAGINA = 50;
const PAGINA_PADRAO = 1;
const LIMITE_PADRAO = 25;

// RESPOSTA JSON

function resposta(dados, status = 200) {
  return new Response(JSON.stringify(dados), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store"
    }
  });
}

// COMPARAR SEGREDOS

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

// LER CORPO COM LIMITE REAL

async function lerCorpoLimitado(request) {
  if (!request.body) {
    throw new Error("CORPO_VAZIO");
  }

  const leitor = request.body.getReader();
  const partes = [];
  let tamanhoTotal = 0;

  try {
    while (true) {
      const { done, value } = await leitor.read();

      if (done) break;

      tamanhoTotal += value.byteLength;

      if (tamanhoTotal > LIMITE_CORPO) {
        await leitor.cancel();
        throw new Error("CORPO_MUITO_GRANDE");
      }

      partes.push(value);
    }
  } finally {
    leitor.releaseLock();
  }

  const corpo = new Uint8Array(tamanhoTotal);
  let deslocamento = 0;

  for (const parte of partes) {
    corpo.set(parte, deslocamento);
    deslocamento += parte.byteLength;
  }

  return new TextDecoder("utf-8", {
    fatal: true
  }).decode(corpo);
}

// RECEBER LOGS DO BOT

async function receberLogs(request, env) {
  const segredo = env.YUMI_LOGS_SECRET;
  const autorizacao = request.headers.get("Authorization") || "";

  const recebido = autorizacao.startsWith("Bearer ")
    ? autorizacao.slice(7)
    : "";

  if (!compararSegredos(segredo, recebido)) {
    return resposta({
      sucesso: false,
      erro: "Não autorizado."
    }, 401);
  }

  if (!env.DB) {
    return resposta({
      sucesso: false,
      erro: "Banco de dados indisponível."
    }, 503);
  }

  // VALIDAR TIPO DE CONTEÚDO

  const tipoConteudo = request.headers
    .get("Content-Type") || "";

  const mime = tipoConteudo
    .toLowerCase()
    .split(";")[0]
    .trim();

  if (mime !== "application/json") {
    return resposta({
      sucesso: false,
      erro: "O conteúdo precisa ser JSON."
    }, 415);
  }

  // VALIDAR TAMANHO INFORMADO

  const tamanhoInformado = request.headers.get("Content-Length");

  if (tamanhoInformado !== null) {
    if (!/^\d+$/.test(tamanhoInformado)) {
      return resposta({
        sucesso: false,
        erro: "Tamanho da requisição inválido."
      }, 400);
    }

    if (Number(tamanhoInformado) > LIMITE_CORPO) {
      return resposta({
        sucesso: false,
        erro: "Registro muito grande."
      }, 413);
    }
  }

  // LER E VALIDAR JSON

  let dados;

  try {
    const texto = await lerCorpoLimitado(request);
    dados = JSON.parse(texto);

  } catch (erro) {
    if (erro.message === "CORPO_MUITO_GRANDE") {
      return resposta({
        sucesso: false,
        erro: "Registro muito grande."
      }, 413);
    }

    return resposta({
      sucesso: false,
      erro: "JSON inválido."
    }, 400);
  }

  if (!dados || typeof dados !== "object" || Array.isArray(dados)) {
    return resposta({
      sucesso: false,
      erro: "Formato inválido."
    }, 400);
  }

  // VALIDAR CAMPOS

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
      (
        typeof dados[campo] !== "string" ||
        dados[campo].length > 2000
      )
    ) {
      return resposta({
        sucesso: false,
        erro: `Campo inválido: ${campo}`
      }, 400);
    }
  }

  const obrigatorios = [
    "tipo",
    "evento",
    "origem",
    "detalhes"
  ];

  for (const campo of obrigatorios) {
    if (
      typeof dados[campo] !== "string" ||
      !dados[campo].trim()
    ) {
      return resposta({
        sucesso: false,
        erro: `Campo obrigatório inválido: ${campo}`
      }, 400);
    }
  }

  // SALVAR LOG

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
      sucesso: false,
      erro: "Não foi possível salvar o registro."
    }, 500);
  }
}

// VALIDAR PARÂMETROS DE PAGINAÇÃO

function obterInteiroParametro(url, nome, padrao) {
  const valor = url.searchParams.get(nome);

  if (valor === null) {
    return padrao;
  }

  if (!/^\d+$/.test(valor)) {
    return null;
  }

  const numero = Number(valor);

  return Number.isSafeInteger(numero)
    ? numero
    : null;
}

// CONSULTAR LOGS ADMINISTRATIVOS

async function consultarLogs(request, env) {
  const acesso = await exigirPermissao(
    request,
    env,
    "logs.view"
  );

  if (!acesso.permitido) {
    return acesso.response;
  }

  if (!env.DB) {
    return resposta({
      sucesso: false,
      erro: "Banco de dados indisponível."
    }, 503);
  }

  const url = new URL(request.url);

  const pagina = obterInteiroParametro(
    url,
    "pagina",
    PAGINA_PADRAO
  );

  const limite = obterInteiroParametro(
    url,
    "limite",
    LIMITE_PADRAO
  );

  if (
    pagina === null ||
    pagina < 1 ||
    limite === null ||
    limite < 1 ||
    limite > LIMITE_PAGINA
  ) {
    return resposta({
      sucesso: false,
      erro: "Parâmetros de paginação inválidos."
    }, 400);
  }

  try {
    // CONTAR REGISTROS

    const totalResultado = await env.DB.prepare(`
      SELECT COUNT(*) AS total
      FROM yumi_logs
    `).first();

    const total = Number(totalResultado?.total);

    if (
      !Number.isSafeInteger(total) ||
      total < 0
    ) {
      throw new Error("Contagem de logs inválida.");
    }

    const paginas = Math.max(
      1,
      Math.ceil(total / limite)
    );

    // EVITAR OFFSET FORA DO INTERVALO EXISTENTE

    if (pagina > paginas) {
      return resposta({
        sucesso: true,
        pagina: paginas,
        limite,
        total,
        logs: []
      });
    }

    const deslocamento = (pagina - 1) * limite;

    if (!Number.isSafeInteger(deslocamento)) {
      return resposta({
        sucesso: false,
        erro: "Página inválida."
      }, 400);
    }

    // CONSULTAR REGISTROS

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
    `).bind(
      limite,
      deslocamento
    ).all();

    const registros = resultado.results;

    if (!Array.isArray(registros)) {
      throw new Error("Resultado de logs inválido.");
    }

    return resposta({
      sucesso: true,
      pagina,
      limite,
      total,
      logs: registros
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

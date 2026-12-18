
// YUMISITE — COMUNICAÇÃO COM O BOT

import { verificarBot } from "../utils/auth.js";
import { respostaJSON, respostaErro } from "../utils/response.js";

const LIMITE_CORPO = 4096;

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

// ROTA DO BOT
export async function botRoute(request, env) {
  // VALIDAR AUTENTICAÇÃO
  if (!verificarBot(request, env)) {
    return respostaErro("Não autorizado.", 401);
  }

  // VALIDAR MÉTODO
  if (request.method !== "POST") {
    return respostaErro("Método não permitido.", 405);
  }

  // VALIDAR BANCO
  if (!env?.DB) {
    console.error("Banco D1 não configurado na rota do bot.");
    return respostaErro("Banco de dados indisponível.", 503);
  }

  // VALIDAR TAMANHO INFORMADO
  const tamanhoInformado = request.headers.get("Content-Length");

  if (tamanhoInformado !== null) {
    if (!/^\d+$/.test(tamanhoInformado)) {
      return respostaErro("Tamanho da requisição inválido.", 400);
    }

    if (Number(tamanhoInformado) > LIMITE_CORPO) {
      return respostaErro("Requisição muito grande.", 413);
    }
  }

  // VALIDAR TIPO DE CONTEÚDO
  const tipoConteudo = request.headers.get("Content-Type") || "";

  if (
    !tipoConteudo
      .toLowerCase()
      .split(";")[0]
      .trim()
      .includes("application/json")
  ) {
    return respostaErro("O conteúdo precisa ser JSON.", 415);
  }

  // LER JSON COM LIMITE
  let dados;

  try {
    const texto = await lerCorpoLimitado(request);
    dados = JSON.parse(texto);

  } catch (erro) {
    if (erro.message === "CORPO_MUITO_GRANDE") {
      return respostaErro("Requisição muito grande.", 413);
    }

    return respostaErro("JSON inválido.", 400);
  }

  // VALIDAR OBJETO
  if (
    !dados ||
    typeof dados !== "object" ||
    Array.isArray(dados)
  ) {
    return respostaErro("Dados inválidos.", 400);
  }

  // VALIDAR ESTATÍSTICAS
  const { servidores, membros, comandos } = dados;

  const valores = [servidores, membros, comandos];

  if (
    !valores.every(
      valor => Number.isSafeInteger(valor) && valor >= 0
    )
  ) {
    return respostaErro("Estatísticas inválidas.", 400);
  }

  // SALVAR ESTATÍSTICAS
  try {
    const atualizadoEm = new Date().toISOString();

    await env.DB.prepare(`
      INSERT INTO bot_stats (
        id,
        servidores,
        membros,
        comandos,
        atualizado_em
      )
      VALUES (1, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        servidores = excluded.servidores,
        membros = excluded.membros,
        comandos = excluded.comandos,
        atualizado_em = excluded.atualizado_em
    `).bind(
      servidores,
      membros,
      comandos,
      atualizadoEm
    ).run();

    return respostaJSON({
      sucesso: true,
      mensagem: "Estatísticas salvas com sucesso."
    });

  } catch (erro) {
    console.error(
      "Erro ao salvar estatísticas do bot:",
      erro
    );

    return respostaErro(
      "Erro ao salvar estatísticas.",
      500
    );
  }
}

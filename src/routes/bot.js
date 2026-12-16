
// YUMISITE — COMUNICAÇÃO COM O BOT

import { verificarBot } from "../utils/auth.js";
import { respostaJSON, respostaErro } from "../utils/response.js";

export async function botRoute(request, env) {
  if (!verificarBot(request, env)) {
    return respostaErro("Não autorizado.", 401);
  }

  if (request.method !== "POST") {
    return respostaErro("Método não permitido.", 405);
  }

  let dados;

  try {
    dados = await request.json();
  } catch {
    return respostaErro("JSON inválido.", 400);
  }

  const { servidores, membros, comandos } = dados;

  const valores = [servidores, membros, comandos];

  if (!valores.every(
    valor => Number.isSafeInteger(valor) && valor >= 0
  )) {
    return respostaErro("Estatísticas inválidas.", 400);
  }

  try {
    const atualizadoEm = new Date().toISOString();

    await env.DB.prepare(`
      INSERT INTO bot_stats (
        id, servidores, membros, comandos, atualizado_em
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
    return respostaErro("Erro ao salvar estatísticas.", 500);
  }
}

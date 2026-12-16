
// YUMISITE — ESTATÍSTICAS DO BOT

import { respostaJSON, respostaErro } from "../utils/response.js";

export async function statsRoute(env) {
  try {
    const resultado = await env.DB.prepare(`
      SELECT servidores, membros, comandos, atualizado_em
      FROM bot_stats
      WHERE id = 1
    `).first();

    if (!resultado) {
      return respostaJSON({
        sucesso: false,
        configurado: true,
        mensagem: "Aguardando as primeiras estatísticas da Yumi."
      }, 503);
    }

    return respostaJSON({
      sucesso: true,
      configurado: true,
      servidores: resultado.servidores,
      membros: resultado.membros,
      comandos: resultado.comandos,
      atualizado_em: resultado.atualizado_em
    });
  } catch (erro) {
    return respostaErro("Erro ao consultar estatísticas.", 500);
  }
}

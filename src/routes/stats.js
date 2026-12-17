
// YUMISITE — ESTATÍSTICAS DO BOT

import { respostaJSON, respostaErro } from "../utils/response.js";

// CONSULTAR ESTATÍSTICAS

export async function statsRoute(env) {
  // VERIFICAR BANCO

  if (!env.DB) {
    console.error("Banco D1 não configurado na rota de estatísticas.");

    return respostaErro(
      "Banco de dados indisponível.",
      503
    );
  }

  try {
    const resultado = await env.DB.prepare(`
      SELECT
        servidores,
        membros,
        comandos,
        atualizado_em
      FROM bot_stats
      WHERE id = 1
      LIMIT 1
    `).first();

    // AGUARDAR PRIMEIRAS ESTATÍSTICAS

    if (!resultado) {
      return respostaJSON({
        sucesso: false,
        configurado: true,
        mensagem: "Aguardando as primeiras estatísticas da Yumi."
      }, 503);
    }

    // RETORNAR ESTATÍSTICAS

    return respostaJSON({
      sucesso: true,
      configurado: true,
      servidores: resultado.servidores,
      membros: resultado.membros,
      comandos: resultado.comandos,
      atualizado_em: resultado.atualizado_em
    });

  } catch (erro) {
    console.error(
      "Erro ao consultar estatísticas:",
      erro
    );

    return respostaErro(
      "Erro ao consultar estatísticas.",
      500
    );
  }
}

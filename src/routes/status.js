
// YUMISITE — ROTA DE STATUS

import { respostaJSON } from "../utils/response.js";

// CONSULTAR STATUS DO SERVIDOR E DO BANCO

export async function statusRoute(env) {
  // VERIFICAR CONFIGURAÇÃO DO BANCO

  if (!env?.DB) {
    console.error("Banco D1 não configurado.");

    return respostaJSON({
      sucesso: false,
      online: true,
      banco: false,
      projeto: "YumiSite",
      mensagem: "Servidor online, mas banco indisponível."
    }, 503);
  }

  // TESTAR CONEXÃO COM D1

  try {
    await env.DB.prepare("SELECT 1 AS conectado").first();

    return respostaJSON({
      sucesso: true,
      online: true,
      banco: true,
      projeto: "YumiSite",
      mensagem: "Servidor e banco funcionando!"
    });

  } catch (erro) {
    console.error(
      "Erro ao verificar disponibilidade do D1:",
      erro
    );

    return respostaJSON({
      sucesso: false,
      online: true,
      banco: false,
      projeto: "YumiSite",
      mensagem: "Servidor online, mas banco indisponível."
    }, 503);
  }
}

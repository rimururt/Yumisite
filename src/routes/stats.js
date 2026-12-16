// YUMISITE — ESTATÍSTICAS DO BOT

import { respostaJSON } from "../utils/response.js";

export function statsRoute() {
  return respostaJSON({
    sucesso: false,
    configurado: false,
    mensagem: "Estatísticas aguardando conexão com a Yumi."
  }, 503);
}
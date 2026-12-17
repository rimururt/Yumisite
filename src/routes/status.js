
// YUMISITE — ROTA DE STATUS

import { respostaJSON } from "../utils/response.js";

// CONSULTAR STATUS DO SERVIDOR

export function statusRoute() {
  return respostaJSON({
    sucesso: true,
    online: true,
    projeto: "YumiSite",
    mensagem: "Servidor funcionando!"
  });
}

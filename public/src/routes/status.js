// YUMISITE — ROTA DE STATUS

import { respostaJSON } from "../utils/response.js";

export function statusRoute() {
  return respostaJSON({
    online: true,
    projeto: "YumiSite",
    mensagem: "Servidor funcionando!"
  });
}
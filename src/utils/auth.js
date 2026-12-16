// YUMISITE — AUTENTICAÇÃO DO BOT

export function verificarBot(request, env) {
  const autorizacao = request.headers.get("Authorization");

  if (!env.BOT_API_SECRET || !autorizacao) {
    return false;
  }

  return autorizacao === `Bearer ${env.BOT_API_SECRET}`;
}
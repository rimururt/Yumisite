// AUTENTICAÇÃO INTERNA DO BOT YUMI

const PREFIXO_TOKEN = "Bearer ";

export function verificarBot(request, env) {
  const segredoConfigurado = env.BOT_API_SECRET;

  if (
    typeof segredoConfigurado !== "string" ||
    segredoConfigurado.length === 0
  ) {
    console.error("BOT_API_SECRET não configurado.");
    return false;
  }

  const autorizacao = request.headers.get("Authorization");

  if (
    typeof autorizacao !== "string" ||
    !autorizacao.startsWith(PREFIXO_TOKEN)
  ) {
    return false;
  }

  const tokenRecebido = autorizacao.slice(PREFIXO_TOKEN.length);

  if (
    !tokenRecebido ||
    tokenRecebido.length !== segredoConfigurado.length
  ) {
    return false;
  }

  let diferenca = 0;

  for (let i = 0; i < segredoConfigurado.length; i++) {
    diferenca |=
      segredoConfigurado.charCodeAt(i) ^
      tokenRecebido.charCodeAt(i);
  }

  return diferenca === 0;
}
// YUMISITE — RESPOSTAS DA API

export function respostaJSON(dados, status = 200) {
  return new Response(JSON.stringify(dados), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8"
    }
  });
}

export function respostaErro(mensagem, status = 400) {
  return respostaJSON({
    sucesso: false,
    erro: mensagem
  }, status);
}
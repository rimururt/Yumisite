// =====================================
// YUMISITE — API E FUNÇÕES COMPARTILHADAS
// =====================================

export async function requisicao(url, opcoes = {}) {
  const resposta = await fetch(url, {
    credentials: "same-origin",
    ...opcoes,
    headers: {
      ...(opcoes.headers || {})
    }
  });

  let dados = {};

  try {
    dados = await resposta.json();
  } catch {
    throw new Error("O servidor retornou uma resposta inválida.");
  }

  if (!resposta.ok) {
    const erro = new Error(
      dados.erro ||
      dados.mensagem ||
      "Não foi possível concluir a operação."
    );

    erro.status = resposta.status;
    erro.dados = dados;

    throw erro;
  }

  return dados;
}

export function mostrarAviso(mensagem, tipo = "sucesso") {
  const aviso = document.getElementById("aviso");

  if (!aviso) return;

  aviso.textContent = mensagem;
  aviso.className = "aviso " + tipo;

  window.scrollTo({ top: 0, behavior: "smooth" });

  setTimeout(() => {
    aviso.className = "aviso";
  }, 5000);
}

export function escapar(valor) {
  return String(valor ?? "").replace(/[&<>"']/g, caractere => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[caractere]);
}

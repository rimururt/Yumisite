// YUMISITE — UTILITÁRIOS DO PAINEL

export function criarElemento(tag, classe = "", texto = "") {
  const elemento = document.createElement(tag);

  if (classe) {
    elemento.className = classe;
  }

  if (texto !== undefined && texto !== null) {
    elemento.textContent = String(texto);
  }

  return elemento;
}

export function atualizarStatus(elemento, mensagem) {
  if (elemento) {
    elemento.textContent = mensagem;
  }
}
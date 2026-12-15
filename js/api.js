// =====================================
// YUMI SITE — API E FUNÇÕES AUXILIARES
// =====================================

window.YumiAPI = {

  // =====================================
  // REQUISIÇÕES AO WORKER
  // =====================================

  async requisicao(url, opcoes = {}) {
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
      throw new Error(
        dados.erro ||
        dados.mensagem ||
        "Não foi possível concluir a operação."
      );
    }

    return dados;
  },

  // =====================================
  // AVISOS DO PAINEL
  // =====================================

  mostrarAviso(mensagem, tipo = "sucesso") {
    const aviso = document.getElementById("aviso");

    if (!aviso) {
      console.warn(mensagem);
      return;
    }

    aviso.textContent = mensagem;
    aviso.className = "aviso " + tipo;

    window.scrollTo({
      top: 0,
      behavior: "smooth"
    });

    setTimeout(() => {
      aviso.className = "aviso";
    }, 5000);
  },

  // =====================================
  // PROTEÇÃO CONTRA HTML INJETADO
  // =====================================

  escapar(valor) {
    return String(valor ?? "").replace(/[&<>"']/g, caractere => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    })[caractere]);
  }

};

// =====================================
// COMPATIBILIDADE COM OS MÓDULOS
// =====================================

window.requisicao = (...args) =>
  window.YumiAPI.requisicao(...args);

window.mostrarAviso = (...args) =>
  window.YumiAPI.mostrarAviso(...args);

window.escapar = (...args) =>
  window.YumiAPI.escapar(...args);

// =====================================
// ESTADO COMPARTILHADO
// =====================================

window.YumiState = window.YumiState || {
  usuarioAtual: null,
  membroEditando: null,
  logsCarregados: []
};
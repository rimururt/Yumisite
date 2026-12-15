
// =====================================
// YUMI SITE — API E FUNÇÕES AUXILIARES
// =====================================

window.YumiAPI = {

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

  mostrarAviso(mensagem, tipo = "sucesso") {
    const aviso = document.getElementById("aviso");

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

// Compatibilidade temporária com os módulos antigos.
window.requisicao = (...args) =>
  window.YumiAPI.requisicao(...args);

window.mostrarAviso = (...args) =>
  window.YumiAPI.mostrarAviso(...args);

window.escapar = (...args) =>
  window.YumiAPI.escapar(...args);

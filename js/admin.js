// =====================================
// YUMI SITE — INICIALIZAÇÃO DO PAINEL
// =====================================

(function () {
  "use strict";

  function iniciarPainel() {
    if (window.YumiAdminIniciado) {
      return;
    }

    const modulosObrigatorios = [
      "requisicao",
      "verificarSessao",
      "mostrarUsuario",
      "aplicarPermissoes"
    ];

    const ausentes = modulosObrigatorios.filter(
      nome => typeof window[nome] !== "function"
    );

    if (ausentes.length) {
      console.error(
        "Yumi: módulos não carregados:",
        ausentes.join(", ")
      );

      window.YumiAdminIniciado = false;
      return;
    }

    window.YumiAdminIniciado = true;

    Promise.resolve()
      .then(() => window.verificarSessao())
      .catch(erro => {
        console.error(
          "Yumi: erro ao iniciar o painel:",
          erro
        );

        window.mostrarTelaLogin?.();
      });
  }

  if (document.readyState === "loading") {
    document.addEventListener(
      "DOMContentLoaded",
      iniciarPainel,
      { once: true }
    );
  } else {
    iniciarPainel();
  }
})();
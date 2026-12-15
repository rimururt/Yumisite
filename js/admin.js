
// =====================================
// YUMI SITE — INICIALIZAÇÃO DO PAINEL
// =====================================

(function () {
  "use strict";

  function iniciarPainel() {
    if (window.YumiAdminIniciado) {
      return;
    }

    window.YumiAdminIniciado = true;

    if (typeof window.verificarSessao !== "function") {
      console.error(
        "Yumi: módulo de autenticação não foi carregado."
      );
      window.YumiAdminIniciado = false;
      return;
    }

    window.verificarSessao();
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
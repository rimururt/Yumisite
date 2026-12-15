// =====================================
// YUMI SITE — CONTROLE DE PERMISSÕES
// =====================================

window.ANA_ID = "1393606685024587797";

window.aplicarPermissoes = function (dados = {}) {
  const estado = window.YumiState || {};

  const permissoes = Array.isArray(dados.permissoes)
    ? dados.permissoes
    : [];

  const id = String(estado.usuarioAtual?.id || "");

  const temTudo = permissoes.includes("todas");

  const podeConfigurar =
    temTudo || permissoes.includes("configuracoes");

  const podeVerLogs =
    temTudo || permissoes.includes("logs");

  // =====================================
  // VISIBILIDADE DAS SEÇÕES
  // =====================================

  const secoes = {
    geral: document.getElementById("cardGeral"),
    aparencia: document.getElementById("cardAparencia"),
    logs: document.getElementById("cardLogs"),
    equipe: document.getElementById("cardEquipe")
  };

  secoes.geral?.classList.toggle("oculto", !podeConfigurar);
  secoes.aparencia?.classList.toggle("oculto", !podeConfigurar);
  secoes.logs?.classList.toggle("oculto", !podeVerLogs);
  secoes.equipe?.classList.toggle(
    "oculto",
    id !== window.ANA_ID
  );

  // =====================================
  // INFORMAÇÕES DE ACESSO
  // =====================================

  const informacoes =
    document.getElementById("informacoesAcesso");

  if (informacoes) {
    const usuario = estado.usuarioAtual || {};

    informacoes.innerHTML = `
      <p>
        <strong>Usuário:</strong>
        ${window.escapar(
          usuario.global_name ||
          usuario.username ||
          usuario.nome ||
          "Não identificado"
        )}
      </p>

      <p style="margin-top:8px">
        <strong>Cargo:</strong>
        ${window.escapar(dados.cargo || "Membro")}
      </p>

      <p style="margin-top:8px">
        <strong>Permissões:</strong>
        ${window.escapar(permissoes.join(", ") || "Nenhuma")}
      </p>
    `;
  }

  // =====================================
  // CARREGAR SEÇÕES AUTORIZADAS
  // =====================================

  if (podeConfigurar) {
    window.carregarConfiguracoes?.();
  }

  if (podeVerLogs) {
    window.carregarLogs?.();
  }

  if (id === window.ANA_ID) {
    window.carregarEquipe?.();
  }
};
// =====================================
// YUMI SITE — CONTROLE DE PERMISSÕES
// =====================================

window.ANA_ID = "1393606685024587797";

window.aplicarPermissoes = function (dados) {
  const permissoes = dados.permissoes || [];
  const id = window.YumiState.usuarioAtual?.id;

  const temTudo = permissoes.includes("todas");

  const podeConfigurar =
    temTudo || permissoes.includes("configuracoes");

  const podeVerLogs =
    temTudo || permissoes.includes("logs");

  const elementos = {
    geral: document.getElementById("cardGeral"),
    aparencia: document.getElementById("cardAparencia"),
    logs: document.getElementById("cardLogs"),
    equipe: document.getElementById("cardEquipe")
  };

  elementos.geral?.classList.toggle("oculto", !podeConfigurar);
  elementos.aparencia?.classList.toggle("oculto", !podeConfigurar);
  elementos.logs?.classList.toggle("oculto", !podeVerLogs);
  elementos.equipe?.classList.toggle("oculto", id !== window.ANA_ID);

  // =====================================
  // INFORMAÇÕES DE ACESSO
  // =====================================

  const informacoes =
    document.getElementById("informacoesAcesso");

  if (informacoes) {
    informacoes.innerHTML = `
      <p>
        <strong>Usuário:</strong>
        ${window.escapar(
          window.YumiState.usuarioAtual?.username ||
          window.YumiState.usuarioAtual?.nome ||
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
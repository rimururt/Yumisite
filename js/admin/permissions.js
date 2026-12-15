// =====================================
// YUMISITE — PERMISSÕES E ACESSO
// =====================================

import { escapar } from "./api.js";

export const ANA_ID = "1393606685024587797";
export let usuarioAtual = null;

export function mostrarUsuario(dados) {
  const usuario = dados.usuario || dados.user || dados.discord || dados;
  usuarioAtual = usuario;

  const nome =
    usuario.global_name ||
    usuario.username ||
    usuario.nome ||
    "Usuário";

  const avatar = usuario.avatar
    ? `https://cdn.discordapp.com/avatars/${usuario.id}/${usuario.avatar}.png`
    : "https://cdn.discordapp.com/embed/avatars/0.png";

  document.getElementById("nomeUsuario").textContent = nome;
  document.getElementById("avatarUsuario").src = avatar;
  document.getElementById("cargoUsuario").textContent =
    dados.cargo || "Membro da equipe";

  document.getElementById("usuarioTopo").classList.remove("oculto");
  document.getElementById("telaLogin").classList.add("oculto");
  document.getElementById("painel").classList.remove("oculto");

  aplicarPermissoes(dados);
}

export function aplicarPermissoes(dados) {
  const permissoes = dados.permissoes || [];
  const id = usuarioAtual?.id;

  const temTudo = permissoes.includes("todas");
  const podeConfigurar =
    temTudo || permissoes.includes("configuracoes");
  const podeVerLogs =
    temTudo || permissoes.includes("logs");
  const acessoTecnico = permissoes.includes("tecnico");

  document.getElementById("cardGeral")
    ?.classList.toggle("oculto", !podeConfigurar);

  document.getElementById("cardAparencia")
    ?.classList.toggle("oculto", !podeConfigurar);

  document.getElementById("cardLogs")
    ?.classList.toggle("oculto", !podeVerLogs);

  // Gerenciamento da equipe permanece exclusivo da fundadora.
  document.getElementById("cardEquipe")
    ?.classList.toggle("oculto", id !== ANA_ID);

  const nomes = temTudo
    ? "Todas as permissões"
    : permissoes.length
      ? permissoes.join(", ")
      : "Nenhuma permissão";

  document.getElementById("informacoesAcesso").innerHTML = `
    <p><strong>Usuário:</strong> ${
      escapar(usuarioAtual?.username || usuarioAtual?.nome || "Não identificado")
    }</p>
    <p style="margin-top:8px"><strong>Cargo:</strong> ${
      escapar(dados.cargo || "Membro")
    }</p>
    <p style="margin-top:8px"><strong>Permissões:</strong> ${
      escapar(nomes)
    }</p>
    ${
      acessoTecnico
        ? '<p style="margin-top:8px"><strong>Acesso:</strong> Técnico</p>'
        : ""
    }
  `;

  if (podeConfigurar) {
    import("./settings.js").then(modulo => modulo.carregarConfiguracoes());
  }

  if (podeVerLogs) {
    import("./logs.js").then(modulo => modulo.carregarLogs());
  }

  if (id === ANA_ID) {
    import("./team.js").then(modulo => modulo.carregarEquipe());
  }
}

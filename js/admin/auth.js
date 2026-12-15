// =====================================
// YUMISITE — AUTENTICAÇÃO
// =====================================

import { requisicao } from "./api.js";
import { mostrarUsuario } from "./permissions.js";

export function entrarDiscord() {
  window.location.href = "/auth/discord";
}

export function sair() {
  window.location.href = "/auth/logout";
}

function mostrarTelaLogin(mensagemTexto) {
  const telaLogin = document.getElementById("telaLogin");

  telaLogin?.classList.remove("oculto");
  document.getElementById("painel")?.classList.add("oculto");
  document.getElementById("usuarioTopo")?.classList.add("oculto");

  const mensagem = telaLogin?.querySelector("p");

  if (mensagem) {
    mensagem.textContent = mensagemTexto;
  }
}

export async function verificarSessao() {
  try {
    const dados = await requisicao("/api/me");

    if (!dados.autenticado || !dados.autorizado) {
      mostrarTelaLogin(
        dados.autenticado
          ? "Sua conta Discord não possui autorização para acessar o painel da Yumi."
          : "Entre com sua conta Discord autorizada para acessar o painel administrativo da Yumi."
      );

      return;
    }

    mostrarUsuario(dados);

  } catch (erro) {
    if (erro.status === 401) {
      mostrarTelaLogin(
        "Entre com sua conta Discord autorizada para acessar o painel administrativo da Yumi."
      );

      return;
    }

    console.error("Erro ao verificar sessão:", erro);

    mostrarTelaLogin(
      "Não foi possível verificar sua sessão. Tente novamente."
    );
  }
}

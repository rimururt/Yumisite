// YUMISITE — AUTENTICAÇÃO DO PAINEL ADMINISTRATIVO

document.addEventListener("DOMContentLoaded", () => {
  const botaoLogin = document.getElementById("discordLogin");
  const botaoLogout = document.getElementById("discordLogout");

  const loginStatus = document.getElementById("loginStatus");
  const userPanel = document.getElementById("userPanel");
  const userName = document.getElementById("userName");
  const userRole = document.getElementById("userRole");

  if (
    !botaoLogin ||
    !botaoLogout ||
    !loginStatus ||
    !userPanel ||
    !userName ||
    !userRole
  ) {
    console.error("Elementos do painel administrativo não encontrados.");
    return;
  }

  function mostrarDesconectado(mensagem) {
    loginStatus.textContent = mensagem;

    botaoLogin.hidden = false;
    botaoLogout.hidden = true;
    userPanel.hidden = true;
  }

  function mostrarConectado(usuario) {
    const nome =
      usuario.nome ||
      usuario.username ||
      "Usuário Discord";

    const cargo =
      usuario.cargo ||
      usuario.role ||
      "Sem cargo informado";

    loginStatus.textContent = "Autenticação realizada com sucesso!";

    userName.textContent = nome;
    userRole.textContent = cargo;

    botaoLogin.hidden = true;
    userPanel.hidden = false;
    botaoLogout.hidden = false;
  }

  async function verificarSessao() {
    loginStatus.textContent = "Verificando autenticação...";

    try {
      const resposta = await fetch("/api/auth/me", {
        method: "GET",
        credentials: "same-origin",
        cache: "no-store"
      });

      if (!resposta.ok) {
        throw new Error("Não foi possível verificar a sessão.");
      }

      const dados = await resposta.json();

      if (
        dados.autenticado === true &&
        dados.usuario
      ) {
        mostrarConectado(dados.usuario);
        return;
      }

      mostrarDesconectado(
        "Entre com sua conta Discord para acessar o painel."
      );

    } catch (erro) {
      console.error("Erro ao verificar sessão:", erro);

      mostrarDesconectado(
        "Não foi possível verificar o acesso. Tente novamente."
      );
    }
  }

  botaoLogin.addEventListener("click", () => {
    loginStatus.textContent = "Redirecionando para o Discord...";

    window.location.href = "/api/auth/discord";
  });

  botaoLogout.addEventListener("click", async () => {
    botaoLogout.disabled = true;
    loginStatus.textContent = "Encerrando sessão...";

    try {
      const resposta = await fetch("/api/auth/logout", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store"
      });

      const dados = await resposta.json();

      if (!resposta.ok || dados.sucesso === false) {
        throw new Error("Não foi possível encerrar a sessão.");
      }

      mostrarDesconectado("Você saiu da sua conta Discord.");

    } catch (erro) {
      console.error("Erro ao encerrar sessão:", erro);

      loginStatus.textContent =
        "Não foi possível sair. Tente novamente.";

    } finally {
      botaoLogout.disabled = false;
    }
  });

  verificarSessao();
});
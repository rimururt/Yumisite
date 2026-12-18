
// YUMISITE — AUTENTICAÇÃO DO PAINEL

export function obterMensagemLogin() {
  const parametros = new URLSearchParams(
    window.location.search
  );

  const resultado = parametros.get("login");

  if (!resultado) return null;

  const mensagens = {
    cancelado: "O login com Discord foi cancelado.",
    indisponivel: "O Discord demorou para responder. Tente entrar novamente.",
    erro: "Não foi possível concluir o login. Tente novamente."
  };

  parametros.delete("login");

  const novaQuery = parametros.toString();

  const novaURL =
    window.location.pathname +
    (novaQuery ? `?${novaQuery}` : "") +
    window.location.hash;

  window.history.replaceState({}, "", novaURL);

  return mensagens[resultado] || null;
}

export function configurarAutenticacao({
  botaoLogin,
  botaoLogout,
  loginStatus,
  verificarUsuario,
  desconectarUsuario
}) {
  const mensagemRetorno = obterMensagemLogin();

  async function verificarSessao() {
    loginStatus.textContent = "Verificando autenticação...";

    try {
      const resposta = await fetch("/api/auth/me", {
        method: "GET",
        credentials: "same-origin",
        cache: "no-store"
      });

      const dados = await resposta.json();

      if (
        resposta.ok &&
        dados.autenticado === true &&
        dados.usuario
      ) {
        verificarUsuario(dados.usuario);
        return;
      }

      desconectarUsuario(
        mensagemRetorno ||
        "Entre com sua conta Discord para acessar o painel."
      );

    } catch (erro) {
      console.error("Erro ao verificar sessão:", erro);

      desconectarUsuario(
        mensagemRetorno ||
        "Não foi possível verificar o acesso. Tente novamente."
      );
    }
  }

  botaoLogin.addEventListener("click", () => {
    loginStatus.textContent =
      "Redirecionando para o Discord...";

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

      if (!resposta.ok || dados.sucesso !== true) {
        throw new Error(
          dados.erro || "Não foi possível encerrar a sessão."
        );
      }

      desconectarUsuario(
        "Você saiu da sua conta Discord."
      );

    } catch (erro) {
      console.error("Erro ao encerrar sessão:", erro);

      loginStatus.textContent =
        "Não foi possível sair. Tente novamente.";

    } finally {
      botaoLogout.disabled = false;
    }
  });

  verificarSessao();
}


// YUMISITE — AUTENTICAÇÃO DO PAINEL

const TEMPO_LIMITE = 10000;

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

async function lerJSON(resposta) {
  try {
    return await resposta.json();
  } catch {
    throw new Error("O servidor retornou uma resposta inválida.");
  }
}

function mensagemErroServidor(status) {
  if (status === 401 || status === 403) {
    return "Sua sessão não está autorizada. Entre novamente.";
  }

  if (status === 503) {
    return "O serviço está temporariamente indisponível.";
  }

  if (status >= 500) {
    return "O servidor apresentou um erro. Tente novamente.";
  }

  return "Não foi possível concluir a solicitação.";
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
        cache: "no-store",
        signal: AbortSignal.timeout(TEMPO_LIMITE)
      });

      const dados = await lerJSON(resposta);

      if (
        resposta.ok &&
        dados.autenticado === true &&
        dados.usuario
      ) {
        verificarUsuario(dados.usuario);
        return;
      }

      if (!resposta.ok && resposta.status >= 500) {
        desconectarUsuario(
          mensagemErroServidor(resposta.status)
        );
        return;
      }

      desconectarUsuario(
        mensagemRetorno ||
        "Entre com sua conta Discord para acessar o painel."
      );

    } catch (erro) {
      console.error("Erro ao verificar sessão:", erro);

      const mensagem =
        erro?.name === "TimeoutError" ||
        erro?.name === "AbortError"
          ? "A verificação demorou demais. Tente novamente."
          : "Não foi possível verificar o acesso. Tente novamente.";

      desconectarUsuario(
        mensagemRetorno || mensagem
      );
    }
  }

  botaoLogin.addEventListener("click", () => {
    botaoLogin.disabled = true;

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
        cache: "no-store",
        signal: AbortSignal.timeout(TEMPO_LIMITE)
      });

      const dados = await lerJSON(resposta);

      if (!resposta.ok || dados.sucesso !== true) {
        throw new Error(
          dados.erro || mensagemErroServidor(resposta.status)
        );
      }

      desconectarUsuario(
        "Você saiu da sua conta Discord."
      );

    } catch (erro) {
      console.error("Erro ao encerrar sessão:", erro);

      const mensagem =
        erro?.name === "TimeoutError" ||
        erro?.name === "AbortError"
          ? "O encerramento demorou demais. Tente novamente."
          : erro?.message ||
            "Não foi possível sair. Tente novamente.";

      loginStatus.textContent = mensagem;

    } finally {
      botaoLogout.disabled = false;
    }
  });

  verificarSessao();
}

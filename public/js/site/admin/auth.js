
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
    const dados = await resposta.json();

    if (
      !dados ||
      typeof dados !== "object" ||
      Array.isArray(dados)
    ) {
      return null;
    }

    return dados;
  } catch {
    return null;
  }
}

function mensagemErroServidor(status) {
  if (status === 401) {
    return "Sua sessão expirou. Entre novamente.";
  }

  if (status === 403) {
    return "Você não tem autorização para realizar esta operação.";
  }

  if (status === 503) {
    return "O serviço está temporariamente indisponível.";
  }

  if (status >= 500) {
    return "O servidor apresentou um erro. Tente novamente.";
  }

  return "Não foi possível concluir a solicitação.";
}

function mensagemDeErro(erro, alternativa) {
  if (erro?.name === "TimeoutError") {
    return "A solicitação demorou demais. Tente novamente.";
  }

  if (erro?.name === "AbortError") {
    return "A solicitação foi interrompida. Tente novamente.";
  }

  return alternativa;
}

export function configurarAutenticacao({
  botaoLogin,
  botaoLogout,
  loginStatus,
  verificarUsuario,
  desconectarUsuario
}) {
  const mensagemRetorno = obterMensagemLogin();

  let verificacaoEmAndamento = false;
  let logoutEmAndamento = false;

  async function verificarSessao() {
    if (verificacaoEmAndamento) return;

    verificacaoEmAndamento = true;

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
        dados?.autenticado === true &&
        dados.usuario &&
        typeof dados.usuario === "object" &&
        !Array.isArray(dados.usuario)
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
        (
          resposta.ok && !dados
            ? "O servidor retornou dados inválidos. Tente entrar novamente."
            : "Entre com sua conta Discord para acessar o painel."
        )
      );

    } catch (erro) {
      console.error("Erro ao verificar sessão:", erro);

      desconectarUsuario(
        mensagemRetorno ||
        mensagemDeErro(
          erro,
          "Não foi possível verificar o acesso. Verifique sua conexão e tente novamente."
        )
      );

    } finally {
      verificacaoEmAndamento = false;
    }
  }

  botaoLogin.addEventListener("click", () => {
    if (botaoLogin.disabled) return;

    botaoLogin.disabled = true;

    loginStatus.textContent =
      "Redirecionando para o Discord...";

    window.location.assign("/api/auth/discord");
  });

  botaoLogout.addEventListener("click", async () => {
    if (logoutEmAndamento || botaoLogout.disabled) {
      return;
    }

    logoutEmAndamento = true;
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

      if (!resposta.ok) {
        throw new Error(
          dados?.erro ||
          mensagemErroServidor(resposta.status)
        );
      }

      if (dados?.sucesso !== true) {
        throw new Error(
          "O servidor não confirmou o encerramento da sessão."
        );
      }

      desconectarUsuario(
        "Você saiu da sua conta Discord."
      );

    } catch (erro) {
      console.error("Erro ao encerrar sessão:", erro);

      desconectarUsuario(
        "Não foi possível confirmar o encerramento da sessão. O painel foi ocultado neste navegador. Tente entrar novamente."
      );

    } finally {
      logoutEmAndamento = false;
      botaoLogout.disabled = false;
    }
  });

  verificarSessao();
}

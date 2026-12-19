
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
  if (
    erro?.name === "TimeoutError" ||
    erro?.name === "AbortError"
  ) {
    return "A solicitação demorou demais ou foi interrompida. Tente novamente.";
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

  let versaoAutenticacao = 0;
  let controladorVerificacao = null;

  function invalidarVerificacao() {
    versaoAutenticacao++;

    if (controladorVerificacao) {
      controladorVerificacao.abort();
      controladorVerificacao = null;
    }

    verificacaoEmAndamento = false;
  }

  async function verificarSessao() {
    if (verificacaoEmAndamento) return;

    verificacaoEmAndamento = true;

    const consultaAtual = ++versaoAutenticacao;
    const controlador = new AbortController();

    controladorVerificacao = controlador;

    const temporizador = setTimeout(
      () => controlador.abort(),
      TEMPO_LIMITE
    );

    loginStatus.textContent = "Verificando autenticação...";

    if (botaoLogin) {
      botaoLogin.disabled = true;
    }

    try {
      const resposta = await fetch("/api/auth/me", {
        method: "GET",
        credentials: "same-origin",
        cache: "no-store",
        signal: controlador.signal
      });

      if (consultaAtual !== versaoAutenticacao) {
        return;
      }

      const dados = await lerJSON(resposta);

      if (consultaAtual !== versaoAutenticacao) {
        return;
      }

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
        loginStatus.textContent =
          mensagemErroServidor(resposta.status);

        return;
      }

      desconectarUsuario(
        mensagemRetorno ||
        (
          resposta.ok && !dados
            ? "O servidor retornou dados inválidos. Tente novamente."
            : "Entre com sua conta Discord para acessar o painel."
        )
      );

    } catch (erro) {
      if (consultaAtual !== versaoAutenticacao) {
        return;
      }

      console.error("Erro ao verificar sessão:", erro);

      loginStatus.textContent =
        mensagemRetorno ||
        mensagemDeErro(
          erro,
          "Não foi possível verificar o acesso. Verifique sua conexão e tente novamente."
        );

    } finally {
      clearTimeout(temporizador);

      if (consultaAtual === versaoAutenticacao) {
        verificacaoEmAndamento = false;
        controladorVerificacao = null;

        if (botaoLogin) {
          botaoLogin.disabled = false;
        }
      }
    }
  }

  if (botaoLogin) {
    botaoLogin.addEventListener("click", () => {
      if (
        botaoLogin.disabled ||
        verificacaoEmAndamento ||
        logoutEmAndamento
      ) {
        return;
      }

      invalidarVerificacao();

      botaoLogin.disabled = true;

      loginStatus.textContent =
        "Redirecionando para o Discord...";

      window.location.assign("/api/auth/discord");
    });
  }

  if (botaoLogout) {
    botaoLogout.addEventListener("click", async () => {
      if (
        logoutEmAndamento ||
        botaoLogout.disabled
      ) {
        return;
      }

      invalidarVerificacao();

      logoutEmAndamento = true;
      botaoLogout.disabled = true;

      const operacaoLogout = ++versaoAutenticacao;

      loginStatus.textContent = "Encerrando sessão...";

      try {
        const resposta = await fetch("/api/auth/logout", {
          method: "POST",
          credentials: "same-origin",
          cache: "no-store",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({}),
          signal: AbortSignal.timeout(TEMPO_LIMITE)
        });

        const dados = await lerJSON(resposta);

        if (operacaoLogout !== versaoAutenticacao) {
          return;
        }

        if (!resposta.ok || dados?.sucesso !== true) {
          throw new Error(
            dados?.erro ||
            mensagemErroServidor(resposta.status)
          );
        }

        desconectarUsuario(
          "Você saiu da sua conta Discord."
        );

      } catch (erro) {
        if (operacaoLogout !== versaoAutenticacao) {
          return;
        }

        console.error("Erro ao encerrar sessão:", erro);

        desconectarUsuario(
          "Não foi possível confirmar o encerramento da sessão no servidor. O painel foi ocultado neste navegador. Entre novamente para verificar o acesso."
        );

      } finally {
        logoutEmAndamento = false;

        if (botaoLogout) {
          botaoLogout.disabled = false;
        }
      }
    });
  }

  // BOTÃO DE RECUPERAÇÃO DA VERIFICAÇÃO

  if (botaoLogin) {
    botaoLogin.addEventListener("contextmenu", evento => {
      evento.preventDefault();
    });
  }

  verificarSessao();
}

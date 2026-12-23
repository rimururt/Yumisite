// YUMISITE — AUTENTICAÇÃO DO PAINEL

const TEMPO_LIMITE = 10000;

// VISUAL DO AVISO DE ACESSO

function instalarEstiloAviso() {
  if (document.getElementById("yumi-login-error-style")) {
    return;
  }

  const estilo = document.createElement("style");

  estilo.id = "yumi-login-error-style";

  estilo.textContent = `
    .admin-login #loginStatus.login-error {
      margin: 16px 0;
      padding: 17px;
      border: 1px solid #efbfd0;
      border-radius: 15px;
      background: linear-gradient(135deg, #fff1f5, #fff8fb);
      color: #a33f65;
      font-size: 14px;
      font-weight: 600;
      line-height: 1.7;
      text-align: left;
      box-shadow: 0 5px 18px rgba(163, 63, 101, .08);
    }

    .admin-login #loginStatus.login-error::before {
      content: "🔒 Acesso não autorizado";
      display: block;
      margin-bottom: 7px;
      color: #a33f65;
      font-size: 15px;
      font-weight: 800;
    }
  `;

  document.head.appendChild(estilo);
}

export function obterMensagemLogin() {
  const parametros = new URLSearchParams(
    window.location.search
  );

  const resultado = parametros.get("login");

  if (!resultado) return null;

  const mensagens = {
    cancelado: "O login com Discord foi cancelado.",

    indisponivel:
      "O Discord demorou para responder. Tente entrar novamente.",

    erro:
      "Não foi possível concluir o login. Tente novamente.",

    sem_acesso:
      "Sua conta Discord foi identificada, mas ainda não tem autorização para acessar o painel. Solicite à administração que libere seu acesso.",

    sem_cargo:
      "Sua conta está cadastrada, mas ainda não possui um cargo válido no painel. Solicite à administração que atribua seu cargo."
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
  instalarEstiloAviso();

  const mensagemRetorno = obterMensagemLogin();

  let verificacaoEmAndamento = false;
  let logoutEmAndamento = false;

  let versaoAutenticacao = 0;
  let controladorVerificacao = null;

  function exibirMensagem(texto, erro = false) {
    desconectarUsuario(texto);

    if (erro && loginStatus) {
      loginStatus.classList.add("login-error");
    } else if (loginStatus) {
      loginStatus.classList.remove("login-error");
    }
  }

  if (mensagemRetorno) {
    exibirMensagem(mensagemRetorno, true);
  }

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

    loginStatus.textContent =
      "Verificando autenticação...";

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
        exibirMensagem(
          mensagemRetorno ||
          mensagemErroServidor(resposta.status),
          Boolean(mensagemRetorno)
        );

        return;
      }

      exibirMensagem(
        mensagemRetorno ||
        (
          resposta.ok && !dados
            ? "O servidor retornou dados inválidos. Tente novamente."
            : "Entre com sua conta Discord para acessar o painel."
        ),
        Boolean(mensagemRetorno)
      );

    } catch (erro) {
      if (consultaAtual !== versaoAutenticacao) {
        return;
      }

      console.error("Erro ao verificar sessão:", erro);

      exibirMensagem(
        mensagemRetorno ||
        mensagemDeErro(
          erro,
          "Não foi possível verificar o acesso. Verifique sua conexão e tente novamente."
        ),
        Boolean(mensagemRetorno)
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

        exibirMensagem(
          "Você saiu da sua conta Discord."
        );

      } catch (erro) {
        if (operacaoLogout !== versaoAutenticacao) {
          return;
        }

        console.error("Erro ao encerrar sessão:", erro);

        exibirMensagem(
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

  verificarSessao();
}

// YUMISITE — AUTENTICAÇÃO DO PAINEL

const TEMPO_LIMITE = 10000;

// VISUAL DOS AVISOS DE ACESSO

function instalarEstiloAviso() {
  if (document.getElementById("yumi-login-error-style")) {
    return;
  }

  const estilo = document.createElement("style");
  estilo.id = "yumi-login-error-style";

  estilo.textContent = `
    .admin-login #loginStatus[class*="login-"] {
      margin: 16px 0;
      padding: 17px;
      border: 1px solid transparent;
      border-radius: 15px;
      font-size: 14px;
      font-weight: 600;
      line-height: 1.7;
      text-align: left;
      box-shadow: 0 5px 18px rgba(80, 50, 65, .06);
    }

    .admin-login #loginStatus[class*="login-"]::before {
      display: block;
      margin-bottom: 7px;
      font-size: 15px;
      font-weight: 800;
    }

    .login-error {
      background: #fff1f5;
      border-color: #efbfd0 !important;
      color: #a33f65;
    }

    .login-error::before {
      content: "⚠️ Não foi possível concluir";
    }

    .login-denied {
      background: #fff0f4;
      border-color: #efbfd0 !important;
      color: #a33f65;
    }

    .login-denied::before {
      content: "🔒 Acesso não autorizado";
    }

    .login-role {
      background: #fff9e9;
      border-color: #f0d9a8 !important;
      color: #8b681e;
    }

    .login-role::before {
      content: "👤 Cargo não configurado";
    }

    .login-info {
      background: #eff7ff;
      border-color: #c8dff5 !important;
      color: #37658e;
    }

    .login-info::before {
      content: "ℹ️ Informação sobre o acesso";
    }

    .login-connection {
      background: #fff5e9;
      border-color: #f2d2ae !important;
      color: #98602a;
    }

    .login-connection::before {
      content: "📡 Problema de conexão";
    }

    .login-success {
      background: #effaf3;
      border-color: #bfe4ce !important;
      color: #32734b;
    }

    .login-success::before {
      content: "✓ Acesso confirmado";
    }
  `;

  document.head.appendChild(estilo);
}

// MENSAGENS DE RETORNO DO DISCORD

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

// LEITURA SEGURA DO JSON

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

// MENSAGENS DE ERRO DO SERVIDOR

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

// AUTENTICAÇÃO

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

  // EXIBIÇÃO DOS AVISOS

  function exibirMensagem(texto, erro = false) {
    desconectarUsuario(texto);

    if (!loginStatus) return;

    loginStatus.classList.remove(
      "login-error",
      "login-denied",
      "login-role",
      "login-info",
      "login-connection",
      "login-success"
    );

    if (!erro) return;

    const mensagem = String(texto || "").toLowerCase();

    if (
      mensagem.includes("não tem autorização") ||
      mensagem.includes("não possui autorização") ||
      mensagem.includes("não está autorizada")
    ) {
      loginStatus.classList.add("login-denied");

    } else if (
      mensagem.includes("cargo válido") ||
      mensagem.includes("sem cargo")
    ) {
      loginStatus.classList.add("login-role");

    } else if (mensagem.includes("cancelado")) {
      loginStatus.classList.add("login-info");

    } else if (
      mensagem.includes("conexão") ||
      mensagem.includes("discord demorou") ||
      mensagem.includes("verificar o acesso")
    ) {
      loginStatus.classList.add("login-connection");

    } else {
      loginStatus.classList.add("login-error");
    }
  }

  if (mensagemRetorno) {
    exibirMensagem(mensagemRetorno, true);
  }

  // CANCELAMENTO DE VERIFICAÇÕES ANTERIORES

  function invalidarVerificacao() {
    versaoAutenticacao++;

    if (controladorVerificacao) {
      controladorVerificacao.abort();
      controladorVerificacao = null;
    }

    verificacaoEmAndamento = false;
  }

  // VERIFICAÇÃO DA SESSÃO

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

    loginStatus.classList.remove(
      "login-error",
      "login-denied",
      "login-role",
      "login-info",
      "login-connection",
      "login-success"
    );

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

        loginStatus.classList.remove(
          "login-error",
          "login-denied",
          "login-role",
          "login-info",
          "login-connection"
        );

        loginStatus.classList.add("login-success");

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

  // LOGIN COM DISCORD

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

  // ENCERRAMENTO DA SESSÃO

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

  // INICIAR VERIFICAÇÃO

  verificarSessao();
}

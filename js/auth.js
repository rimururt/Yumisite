// =====================================
// YUMI SITE — AUTENTICAÇÃO DISCORD
// =====================================

// =====================================
// ENTRAR COM DISCORD
// =====================================

window.entrarDiscord = function () {
  window.location.href = "/auth/discord";
};

// =====================================
// SAIR DA CONTA
// =====================================

window.sair = async function () {
  try {
    await window.requisicao("/auth/logout", {
      method: "POST"
    });

  } catch (erro) {
    console.error("Erro ao encerrar sessão:", erro);

  } finally {
    window.YumiState.usuarioAtual = null;
    window.location.href = "/admin.html";
  }
};

// =====================================
// MOSTRAR USUÁRIO
// =====================================

window.mostrarUsuario = function (dados = {}) {
  const usuario =
    dados.usuario ||
    dados.user ||
    dados.discord ||
    {};

  if (!usuario.id) {
    console.error("Yumi: dados do usuário inválidos.");
    return;
  }

  window.YumiState.usuarioAtual = usuario;

  const nome =
    usuario.global_name ||
    usuario.username ||
    usuario.nome ||
    "Usuário";

  const avatar = usuario.avatar
    ? `https://cdn.discordapp.com/avatars/${encodeURIComponent(usuario.id)}/${encodeURIComponent(usuario.avatar)}.png`
    : "";

  const nomeElemento =
    document.getElementById("nomeUsuario");

  const avatarElemento =
    document.getElementById("avatarUsuario");

  const login =
    document.getElementById("login");

  const painel =
    document.getElementById("painel");

  const topo =
    document.getElementById("usuarioTopo");

  if (nomeElemento) {
    nomeElemento.textContent = nome;
  }

  if (avatarElemento) {
    if (avatar) {
      avatarElemento.src = avatar;
      avatarElemento.classList.remove("oculto");
    } else {
      avatarElemento.removeAttribute("src");
      avatarElemento.classList.add("oculto");
    }
  }

  if (login) {
    login.classList.add("oculto");
  }

  if (painel) {
    painel.classList.remove("oculto");
  }

  if (topo) {
    topo.classList.remove("oculto");
  }

  if (typeof window.aplicarPermissoes === "function") {
    window.aplicarPermissoes(dados);
  } else {
    console.error("Yumi: módulo de permissões não carregado.");
  }
};

// =====================================
// MOSTRAR TELA DE LOGIN
// =====================================

window.mostrarTelaLogin = function () {
  window.YumiState.usuarioAtual = null;

  document.getElementById("login")
    ?.classList.remove("oculto");

  document.getElementById("painel")
    ?.classList.add("oculto");

  document.getElementById("usuarioTopo")
    ?.classList.add("oculto");

  const avatar = document.getElementById("avatarUsuario");

  if (avatar) {
    avatar.removeAttribute("src");
    avatar.classList.add("oculto");
  }
};

// =====================================
// VERIFICAR SESSÃO
// =====================================

window.verificarSessao = async function () {
  try {
    const dados = await window.requisicao("/api/me");

    if (!dados.autenticado) {
      window.mostrarTelaLogin();
      return;
    }

    window.mostrarUsuario(dados);

  } catch (erro) {
    console.error("Erro ao verificar sessão:", erro);
    window.mostrarTelaLogin();
  }
};
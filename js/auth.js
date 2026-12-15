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
  }

  window.location.href = "/admin.html";
};

// =====================================
// MOSTRAR USUÁRIO
// =====================================

window.mostrarUsuario = function (dados) {
  const usuario =
    dados.usuario ||
    dados.user ||
    dados.discord ||
    dados;

  window.YumiState.usuarioAtual = usuario;

  const nome =
    usuario.global_name ||
    usuario.username ||
    usuario.nome ||
    "Usuário";

  const avatar = usuario.avatar
    ? `https://cdn.discordapp.com/avatars/${usuario.id}/${usuario.avatar}.png`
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

  if (avatarElemento && avatar) {
    avatarElemento.src = avatar;
    avatarElemento.classList.remove("oculto");
  }

  if (login) login.classList.add("oculto");
  if (painel) painel.classList.remove("oculto");
  if (topo) topo.classList.remove("oculto");

  window.aplicarPermissoes(dados);
};

// =====================================
// VERIFICAR SESSÃO
// =====================================

window.verificarSessao = async function () {
  try {
    const dados = await window.requisicao("/api/me");

    if (!dados.autenticado) {
      document.getElementById("login")?.classList.remove("oculto");
      document.getElementById("painel")?.classList.add("oculto");
      return;
    }

    window.mostrarUsuario(dados);

  } catch (erro) {
    console.error("Erro ao verificar sessão:", erro);

    document.getElementById("login")?.classList.remove("oculto");
    document.getElementById("painel")?.classList.add("oculto");
  }
};
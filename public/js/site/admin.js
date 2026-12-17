// YUMISITE — PAINEL ADMINISTRATIVO

document.addEventListener("DOMContentLoaded", () => {
  // AUTENTICAÇÃO
  const botaoLogin = document.getElementById("discordLogin");
  const botaoLogout = document.getElementById("discordLogout");

  const loginStatus = document.getElementById("loginStatus");
  const userPanel = document.getElementById("userPanel");
  const userName = document.getElementById("userName");
  const userRole = document.getElementById("userRole");

  // EQUIPE
  const teamPanel = document.getElementById("teamPanel");
  const teamStatus = document.getElementById("teamStatus");
  const teamListPanel = document.getElementById("teamListPanel");
  const teamMembers = document.getElementById("teamMembers");
  const teamFormPanel = document.getElementById("teamFormPanel");
  const teamForm = document.getElementById("teamForm");
  const teamFormStatus = document.getElementById("teamFormStatus");
  const refreshTeam = document.getElementById("refreshTeam");

  const teamDiscordId = document.getElementById("teamDiscordId");
  const teamUsername = document.getElementById("teamUsername");
  const teamRole = document.getElementById("teamRole");
  const addTeamMember = document.getElementById("addTeamMember");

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

  let usuarioAtual = null;

  // UTILITÁRIOS

  function possuiPermissao(permissao) {
    return Array.isArray(usuarioAtual?.permissoes) &&
      usuarioAtual.permissoes.includes(permissao);
  }

  function mostrarDesconectado(mensagem) {
    usuarioAtual = null;

    loginStatus.textContent = mensagem;

    botaoLogin.hidden = false;
    botaoLogout.hidden = true;
    userPanel.hidden = true;

    if (teamPanel) teamPanel.hidden = true;
  }

  function mostrarConectado(usuario) {
    usuarioAtual = usuario;

    const nome =
      usuario.nome ||
      usuario.username ||
      "Usuário Discord";

    const cargos = Array.isArray(usuario.cargos)
      ? usuario.cargos.map(cargo =>
          typeof cargo === "string"
            ? cargo
            : cargo.nome || cargo.display_name || cargo.role_key
        )
      : [];

    const cargo =
      cargos.length > 0
        ? cargos.join(", ")
        : usuario.cargo || usuario.role || "Sem cargo informado";

    loginStatus.textContent =
      "Autenticação realizada com sucesso!";

    userName.textContent = nome;
    userRole.textContent = cargo;

    botaoLogin.hidden = true;
    userPanel.hidden = false;
    botaoLogout.hidden = false;

    configurarEquipe();
  }

  // EQUIPE

  function configurarEquipe() {
    if (!teamPanel) return;

    const podeListar = possuiPermissao("team.manage");
    const podeAtribuir = possuiPermissao("roles.assign");

    if (!podeListar && !podeAtribuir) {
      teamPanel.hidden = true;
      return;
    }

    teamPanel.hidden = false;

    teamListPanel.hidden = !podeListar;
    teamFormPanel.hidden = !podeAtribuir;

    if (podeListar) {
      carregarEquipe();
    }

    if (podeAtribuir) {
      teamStatus.textContent =
        "Você possui autorização para gerenciar cargos.";
    } else {
      teamStatus.textContent =
        "Você possui acesso de consulta à equipe.";
    }
  }

  async function carregarEquipe() {
    if (!possuiPermissao("team.manage")) return;

    teamStatus.textContent = "Carregando equipe...";

    try {
      const resposta = await fetch("/api/team", {
        method: "GET",
        credentials: "same-origin",
        cache: "no-store"
      });

      const dados = await resposta.json();

      if (!resposta.ok || dados.sucesso !== true) {
        throw new Error(
          dados.erro || "Não foi possível consultar a equipe."
        );
      }

      renderizarEquipe(dados.equipe || []);

      teamStatus.textContent =
        `${dados.equipe?.length || 0} integrante(s) cadastrado(s).`;

    } catch (erro) {
      console.error("Erro ao carregar equipe:", erro);

      teamStatus.textContent =
        erro.message || "Erro ao carregar a equipe.";

      teamMembers.replaceChildren();
    }
  }

  function renderizarEquipe(integrantes) {
    teamMembers.replaceChildren();

    if (!integrantes.length) {
      const mensagem = document.createElement("p");
      mensagem.textContent = "Nenhum integrante cadastrado.";
      teamMembers.appendChild(mensagem);
      return;
    }

    integrantes.forEach(integrante => {
      const card = document.createElement("article");
      card.className = "admin-member-card";

      const nome = document.createElement("h4");
      nome.textContent = integrante.nome || "Usuário Discord";

      const id = document.createElement("p");
      id.textContent = `ID Discord: ${integrante.id}`;

      const cargos = document.createElement("p");
      const nomesCargos = Array.isArray(integrante.cargos)
        ? integrante.cargos.map(cargo => cargo.nome)
        : [];

      cargos.textContent = nomesCargos.length
        ? `Cargos: ${nomesCargos.join(", ")}`
        : "Cargos: nenhum";

      const status = document.createElement("span");
      status.className = "admin-status";
      status.textContent = integrante.ativo
        ? "Ativo"
        : "Inativo";

      card.append(nome, id, cargos, status);
      teamMembers.appendChild(card);
    });
  }

  // CADASTRAR INTEGRANTE OU ATRIBUIR CARGO

  if (teamForm) {
    teamForm.addEventListener("submit", async evento => {
      evento.preventDefault();

      if (!possuiPermissao("roles.assign")) {
        teamFormStatus.textContent =
          "Você não possui permissão para atribuir cargos.";
        return;
      }

      const discordId = teamDiscordId.value.trim();
      const username = teamUsername.value.trim();
      const roleKey = teamRole.value;

      if (!/^\d{17,20}$/.test(discordId)) {
        teamFormStatus.textContent =
          "Informe um ID Discord válido.";
        return;
      }

      if (!roleKey) {
        teamFormStatus.textContent =
          "Selecione um cargo.";
        return;
      }

      addTeamMember.disabled = true;
      teamFormStatus.textContent = "Salvando integrante...";

      try {
        const resposta = await fetch("/api/team", {
          method: "POST",
          credentials: "same-origin",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            discord_id: discordId,
            username,
            role_key: roleKey
          })
        });

        const dados = await resposta.json();

        if (!resposta.ok || dados.sucesso !== true) {
          throw new Error(
            dados.erro || "Não foi possível salvar."
          );
        }

        teamFormStatus.textContent =
          dados.mensagem || "Operação concluída!";

        teamForm.reset();

        if (possuiPermissao("team.manage")) {
          await carregarEquipe();
        }

      } catch (erro) {
        console.error("Erro ao cadastrar integrante:", erro);

        teamFormStatus.textContent =
          erro.message || "Erro ao salvar integrante.";
      } finally {
        addTeamMember.disabled = false;
      }
    });
  }

  if (refreshTeam) {
    refreshTeam.addEventListener("click", carregarEquipe);
  }

  // VERIFICAR SESSÃO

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

  // LOGIN

  botaoLogin.addEventListener("click", () => {
    loginStatus.textContent =
      "Redirecionando para o Discord...";

    window.location.href = "/api/auth/discord";
  });

  // LOGOUT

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
        throw new Error(
          dados.erro || "Não foi possível encerrar a sessão."
        );
      }

      mostrarDesconectado(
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
});
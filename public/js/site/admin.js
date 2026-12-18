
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

  // LOGS

  const logsPanel = document.getElementById("logsPanel");
  const logsStatus = document.getElementById("logsStatus");
  const logsContent = document.getElementById("logsContent");
  const logsList = document.getElementById("logsList");
  const refreshLogs = document.getElementById("refreshLogs");
  const previousLogs = document.getElementById("previousLogs");
  const nextLogs = document.getElementById("nextLogs");
  const logsPageInfo = document.getElementById("logsPageInfo");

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

  // ESTADO

  let usuarioAtual = null;
  let versaoSessao = 0;

  const LIMITE_LOGS = 25;

  let paginaLogs = 1;
  let totalLogs = 0;
  let carregandoLogs = false;
  let versaoConsultaLogs = 0;

  let carregandoEquipe = false;
  let versaoConsultaEquipe = 0;

  // MENSAGENS DE RETORNO DO LOGIN

  function obterMensagemLogin() {
    const parametros = new URLSearchParams(
      window.location.search
    );

    const resultado = parametros.get("login");

    if (!resultado) return null;

    const mensagens = {
      cancelado: "O login com Discord foi cancelado.",
      indisponivel: "O Discord demorou para responder. Tente entrar novamente."
    };

    // Remove o parâmetro da URL sem recarregar a página.
    parametros.delete("login");

    const novaQuery = parametros.toString();

    const novaURL =
      window.location.pathname +
      (novaQuery ? `?${novaQuery}` : "") +
      window.location.hash;

    window.history.replaceState({}, "", novaURL);

    return mensagens[resultado] || null;
  }

  const mensagemRetornoLogin = obterMensagemLogin();

  // UTILITÁRIOS

  function possuiPermissao(permissao) {
    return (
      Array.isArray(usuarioAtual?.permissoes) &&
      usuarioAtual.permissoes.includes(permissao)
    );
  }

  function possuiCargo(chave) {
    if (!Array.isArray(usuarioAtual?.cargos)) {
      return false;
    }

    return usuarioAtual.cargos.some(cargo => {
      if (typeof cargo === "string") {
        return cargo === chave;
      }

      return (
        cargo.role_key === chave ||
        cargo.chave === chave
      );
    });
  }

  function podeGerenciarCargos() {
    return (
      possuiPermissao("roles.assign") &&
      possuiCargo("fundador")
    );
  }

  function criarElemento(tag, classe, texto) {
    const elemento = document.createElement(tag);

    if (classe) {
      elemento.className = classe;
    }

    if (texto !== undefined && texto !== null) {
      elemento.textContent = String(texto);
    }

    return elemento;
  }

  function atualizarStatus(elemento, mensagem) {
    if (elemento) {
      elemento.textContent = mensagem;
    }
  }

  function atualizarBotoesLogs(carregando = false) {
    const totalPaginas = Math.max(
      1,
      Math.ceil(totalLogs / LIMITE_LOGS)
    );

    if (refreshLogs) {
      refreshLogs.disabled = carregando;
    }

    if (previousLogs) {
      previousLogs.disabled =
        carregando || paginaLogs <= 1;
    }

    if (nextLogs) {
      nextLogs.disabled =
        carregando || paginaLogs >= totalPaginas;
    }
  }

  function mostrarDesconectado(mensagem) {
    usuarioAtual = null;
    versaoSessao++;

    versaoConsultaLogs++;
    versaoConsultaEquipe++;

    carregandoLogs = false;
    carregandoEquipe = false;

    paginaLogs = 1;
    totalLogs = 0;

    atualizarStatus(loginStatus, mensagem);

    botaoLogin.hidden = false;
    botaoLogout.hidden = true;
    botaoLogout.disabled = false;

    userPanel.hidden = true;

    if (teamPanel) teamPanel.hidden = true;
    if (logsPanel) logsPanel.hidden = true;

    if (teamMembers) {
      teamMembers.replaceChildren();
    }

    if (logsList) {
      logsList.replaceChildren();
    }

    if (logsContent) {
      logsContent.hidden = true;
    }

    if (refreshTeam) {
      refreshTeam.disabled = false;
    }

    if (addTeamMember) {
      addTeamMember.disabled = false;
    }

    atualizarBotoesLogs(false);
  }

  function mostrarConectado(usuario) {
    if (!usuario || typeof usuario !== "object") {
      mostrarDesconectado("Dados da conta inválidos.");
      return;
    }

    usuarioAtual = usuario;
    versaoSessao++;

    const nome =
      usuario.nome ||
      usuario.username ||
      "Usuário Discord";

    const cargos = Array.isArray(usuario.cargos)
      ? usuario.cargos.map(cargo => {
          if (typeof cargo === "string") {
            return cargo;
          }

          return (
            cargo.nome ||
            cargo.display_name ||
            cargo.role_key ||
            cargo.chave ||
            ""
          );
        }).filter(Boolean)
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
    botaoLogout.disabled = false;

    configurarEquipe();
    configurarLogs();
  }

  // EQUIPE

  function configurarEquipe() {
    if (!teamPanel) return;

    const podeListar = possuiPermissao("team.manage");
    const podeAtribuir = podeGerenciarCargos();

    if (!podeListar && !podeAtribuir) {
      teamPanel.hidden = true;
      return;
    }

    teamPanel.hidden = false;

    if (teamListPanel) {
      teamListPanel.hidden = !podeListar;
    }

    if (teamFormPanel) {
      teamFormPanel.hidden = !podeAtribuir;
    }

    if (podeListar) {
      carregarEquipe();
    }

    if (podeAtribuir) {
      atualizarStatus(
        teamStatus,
        "Você possui autorização para gerenciar cargos."
      );
    } else if (possuiPermissao("roles.assign")) {
      atualizarStatus(
        teamStatus,
        "A atribuição de cargos é exclusiva da Fundadora."
      );
    } else {
      atualizarStatus(
        teamStatus,
        "Você possui acesso de consulta à equipe."
      );
    }
  }

  async function carregarEquipe() {
    if (!possuiPermissao("team.manage")) return;
    if (carregandoEquipe) return;

    carregandoEquipe = true;

    const consultaAtual = ++versaoConsultaEquipe;
    const sessaoAtual = versaoSessao;

    atualizarStatus(teamStatus, "Carregando equipe...");

    if (refreshTeam) {
      refreshTeam.disabled = true;
    }

    try {
      const resposta = await fetch("/api/team", {
        method: "GET",
        credentials: "same-origin",
        cache: "no-store"
      });

      const dados = await resposta.json();

      if (
        consultaAtual !== versaoConsultaEquipe ||
        sessaoAtual !== versaoSessao ||
        !possuiPermissao("team.manage")
      ) {
        return;
      }

      if (!resposta.ok || dados.sucesso !== true) {
        throw new Error(
          dados.erro || "Não foi possível consultar a equipe."
        );
      }

      const integrantes = Array.isArray(dados.equipe)
        ? dados.equipe
        : [];

      renderizarEquipe(integrantes);

      atualizarStatus(
        teamStatus,
        `${integrantes.length} integrante(s) cadastrado(s).`
      );

    } catch (erro) {
      if (
        consultaAtual !== versaoConsultaEquipe ||
        sessaoAtual !== versaoSessao
      ) {
        return;
      }

      console.error("Erro ao carregar equipe:", erro);

      atualizarStatus(
        teamStatus,
        erro.message || "Erro ao carregar a equipe."
      );

      if (teamMembers) {
        teamMembers.replaceChildren();
      }

    } finally {
      if (consultaAtual === versaoConsultaEquipe) {
        carregandoEquipe = false;

        if (refreshTeam) {
          refreshTeam.disabled = false;
        }
      }
    }
  }

  function renderizarEquipe(integrantes) {
    if (!teamMembers) return;

    teamMembers.replaceChildren();

    if (!integrantes.length) {
      teamMembers.appendChild(
        criarElemento(
          "p",
          "",
          "Nenhum integrante cadastrado."
        )
      );

      return;
    }

    integrantes.forEach(integrante => {
      const card = criarElemento(
        "article",
        "admin-member-card"
      );

      const nome = criarElemento(
        "h4",
        "",
        integrante.nome || "Usuário Discord"
      );

      const id = criarElemento(
        "p",
        "",
        `ID Discord: ${integrante.id || "Não informado"}`
      );

      const nomesCargos = Array.isArray(integrante.cargos)
        ? integrante.cargos.map(cargo =>
            typeof cargo === "string"
              ? cargo
              : cargo.nome || cargo.role_key || cargo.chave
          ).filter(Boolean)
        : [];

      const cargos = criarElemento(
        "p",
        "",
        nomesCargos.length
          ? `Cargos: ${nomesCargos.join(", ")}`
          : "Cargos: nenhum"
      );

      const status = criarElemento(
        "span",
        "admin-status",
        integrante.ativo ? "Ativo" : "Inativo"
      );

      card.append(nome, id, cargos, status);

      teamMembers.appendChild(card);
    });
  }

  // CADASTRAR INTEGRANTE OU ATRIBUIR CARGO

  if (teamForm) {
    teamForm.addEventListener("submit", async evento => {
      evento.preventDefault();

      if (!podeGerenciarCargos()) {
        atualizarStatus(
          teamFormStatus,
          "Somente a Fundadora autorizada pode atribuir cargos."
        );

        return;
      }

      if (
        !teamDiscordId ||
        !teamUsername ||
        !teamRole ||
        !addTeamMember ||
        !teamFormStatus
      ) {
        console.error("Elementos do formulário da equipe não encontrados.");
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

      const sessaoAtual = versaoSessao;

      addTeamMember.disabled = true;

      teamFormStatus.textContent =
        "Salvando integrante...";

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

        if (sessaoAtual !== versaoSessao) return;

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
        if (sessaoAtual !== versaoSessao) return;

        console.error("Erro ao cadastrar integrante:", erro);

        teamFormStatus.textContent =
          erro.message || "Erro ao salvar integrante.";

      } finally {
        if (sessaoAtual === versaoSessao && addTeamMember) {
          addTeamMember.disabled = false;
        }
      }
    });
  }

  if (refreshTeam) {
    refreshTeam.addEventListener("click", carregarEquipe);
  }

  // CENTRAL DE LOGS

  function configurarLogs() {
    if (!logsPanel) return;

    const podeConsultar = possuiPermissao("logs.view");

    logsPanel.hidden = !podeConsultar;

    if (!podeConsultar) return;

    paginaLogs = 1;
    totalLogs = 0;

    carregarLogs();
  }

  function formatarData(data) {
    if (!data) return "Data não informada";

    const valor = String(data).includes("T")
      ? String(data)
      : String(data).replace(" ", "T") + "Z";

    const dataFormatada = new Date(valor);

    if (Number.isNaN(dataFormatada.getTime())) {
      return String(data);
    }

    return dataFormatada.toLocaleString("pt-BR", {
      dateStyle: "short",
      timeStyle: "medium"
    });
  }

  function renderizarLogs(registros) {
    if (!logsList) return;

    logsList.replaceChildren();

    if (!registros.length) {
      logsList.appendChild(
        criarElemento(
          "p",
          "",
          "Nenhum registro encontrado."
        )
      );

      return;
    }

    registros.forEach(log => {
      if (!log || typeof log !== "object") return;

      const card = criarElemento(
        "article",
        "admin-log-card"
      );

      const titulo = criarElemento(
        "h4",
        "",
        log.evento || "Evento sem identificação"
      );

      const tipo = criarElemento(
        "p",
        "admin-log-type",
        `Tipo: ${log.tipo || "Não informado"}`
      );

      const origem = criarElemento(
        "p",
        "",
        `Origem: ${log.origem || "Não informada"}`
      );

      const servidor = criarElemento(
        "p",
        "",
        `Servidor: ${log.guild_nome || log.guild_id || "Não informado"}`
      );

      const usuario = criarElemento(
        "p",
        "",
        `Usuário: ${log.usuario_nome || log.usuario_id || "Não informado"}`
      );

      const detalhes = criarElemento(
        "p",
        "admin-log-details",
        `Detalhes: ${log.detalhes || "Nenhum detalhe informado"}`
      );

      const data = criarElemento(
        "small",
        "admin-log-date",
        `Registrado em: ${formatarData(log.criado_em)}`
      );

      card.append(
        titulo,
        tipo,
        origem,
        servidor,
        usuario,
        detalhes,
        data
      );

      logsList.appendChild(card);
    });
  }

  async function carregarLogs() {
    if (!possuiPermissao("logs.view")) return;
    if (carregandoLogs) return;

    carregandoLogs = true;

    const consultaAtual = ++versaoConsultaLogs;
    const sessaoAtual = versaoSessao;
    const paginaSolicitada = paginaLogs;

    atualizarStatus(
      logsStatus,
      "Carregando registros..."
    );

    atualizarBotoesLogs(true);

    try {
      const parametros = new URLSearchParams({
        pagina: String(paginaSolicitada),
        limite: String(LIMITE_LOGS)
      });

      const resposta = await fetch(
        `/api/internal/logs?${parametros.toString()}`,
        {
          method: "GET",
          credentials: "same-origin",
          cache: "no-store"
        }
      );

      const dados = await resposta.json();

      if (
        consultaAtual !== versaoConsultaLogs ||
        sessaoAtual !== versaoSessao ||
        !possuiPermissao("logs.view")
      ) {
        return;
      }

      if (!resposta.ok || dados.sucesso !== true) {
        throw new Error(
          dados.erro || "Não foi possível consultar os registros."
        );
      }

      const registros = Array.isArray(dados.logs)
        ? dados.logs
        : [];

      totalLogs = Math.max(0, Number(dados.total) || 0);

      paginaLogs = Number(dados.pagina) || paginaSolicitada;

      renderizarLogs(registros);

      const totalPaginas = Math.max(
        1,
        Math.ceil(totalLogs / LIMITE_LOGS)
      );

      if (logsPageInfo) {
        logsPageInfo.textContent =
          `Página ${paginaLogs} de ${totalPaginas}`;
      }

      atualizarStatus(
        logsStatus,
        `${totalLogs} registro(s) encontrado(s).`
      );

      if (logsContent) {
        logsContent.hidden = false;
      }

    } catch (erro) {
      if (
        consultaAtual !== versaoConsultaLogs ||
        sessaoAtual !== versaoSessao
      ) {
        return;
      }

      console.error("Erro ao carregar registros:", erro);

      totalLogs = 0;

      atualizarStatus(
        logsStatus,
        erro.message || "Erro ao consultar os registros."
      );

      if (logsList) {
        logsList.replaceChildren(
          criarElemento(
            "p",
            "",
            "Não foi possível carregar os registros."
          )
        );
      }

      if (logsContent) {
        logsContent.hidden = false;
      }

    } finally {
      if (consultaAtual === versaoConsultaLogs) {
        carregandoLogs = false;
        atualizarBotoesLogs(false);
      }
    }
  }

  if (refreshLogs) {
    refreshLogs.addEventListener("click", () => {
      carregarLogs();
    });
  }

  if (previousLogs) {
    previousLogs.addEventListener("click", () => {
      if (carregandoLogs || paginaLogs <= 1) return;

      paginaLogs--;
      carregarLogs();
    });
  }

  if (nextLogs) {
    nextLogs.addEventListener("click", () => {
      const totalPaginas = Math.max(
        1,
        Math.ceil(totalLogs / LIMITE_LOGS)
      );

      if (carregandoLogs || paginaLogs >= totalPaginas) {
        return;
      }

      paginaLogs++;
      carregarLogs();
    });
  }

  // VERIFICAR SESSÃO

  async function verificarSessao() {
    const sessaoAtual = versaoSessao;

    loginStatus.textContent =
      "Verificando autenticação...";

    try {
      const resposta = await fetch("/api/auth/me", {
        method: "GET",
        credentials: "same-origin",
        cache: "no-store"
      });

      const dados = await resposta.json();

      if (sessaoAtual !== versaoSessao) return;

      if (
        resposta.ok &&
        dados.autenticado === true &&
        dados.usuario
      ) {
        mostrarConectado(dados.usuario);
        return;
      }

      mostrarDesconectado(
        mensagemRetornoLogin ||
        "Entre com sua conta Discord para acessar o painel."
      );

    } catch (erro) {
      if (sessaoAtual !== versaoSessao) return;

      console.error("Erro ao verificar sessão:", erro);

      mostrarDesconectado(
        mensagemRetornoLogin ||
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

    loginStatus.textContent =
      "Encerrando sessão...";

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

  // INICIALIZAÇÃO

  verificarSessao();
});

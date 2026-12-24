
// YUMISITE — INICIALIZADOR DO PAINEL ADMINISTRATIVO

import {
  configurarAutenticacao
} from "./admin/auth.js";

import {
  inicializarEquipe
} from "./admin/team.js";

import {
  inicializarLogs
} from "./admin/logs.js";

import {
  inicializarAuditoria
} from "./admin/audit.js";

import {
  inicializarCentralAtendimento
} from "./admin/service-center.js";

import {
  inicializarConfiguracoes
} from "./admin/settings.js";

import {
  inicializarRecursos
} from "./admin/resources.js";

import {
  inicializarImagens
} from "./admin/images.js";

import {
  inicializarCargos
} from "./admin/roles.js";

document.addEventListener("DOMContentLoaded", () => {

  const botaoLogin = document.getElementById("discordLogin");
  const botaoLogout = document.getElementById("discordLogout");

  const loginStatus = document.getElementById("loginStatus");
  const userPanel = document.getElementById("userPanel");
  const userName = document.getElementById("userName");
  const userRole = document.getElementById("userRole");

  // ELEMENTOS PRINCIPAIS DO PAINEL

  const adminHeader = document.getElementById("adminHeader");
  const adminSections = document.getElementById("adminSections");
  const adminNotice = document.getElementById("adminNotice");
  const adminFooter = document.getElementById("adminFooter");

  if (
    !botaoLogin ||
    !botaoLogout ||
    !loginStatus ||
    !userPanel ||
    !userName ||
    !userRole
  ) {
    console.error(
      "Elementos essenciais do painel administrativo não encontrados."
    );
    return;
  }

  const atalhos = {
    equipe: document.getElementById("teamShortcutCard"),
    logs: document.getElementById("logsShortcutCard"),
    auditoria: document.getElementById("auditShortcutCard"),
    atendimento: document.getElementById("serviceCenterCard"),
    aprovacoes: document.getElementById("approvalShortcutCard"),
    imagens: document.getElementById("imagesShortcutCard"),
    manutencao: document.getElementById("maintenanceShortcutCard"),
    roles: document.getElementById("rolesShortcutCard")
  };

  const elementosEquipe = {
    teamPanel: document.getElementById("teamPanel"),
    teamStatus: document.getElementById("teamStatus"),
    teamListPanel: document.getElementById("teamListPanel"),
    teamMembers: document.getElementById("teamMembers"),
    teamFormPanel: document.getElementById("teamFormPanel"),
    teamForm: document.getElementById("teamForm"),
    teamFormStatus: document.getElementById("teamFormStatus"),
    refreshTeam: document.getElementById("refreshTeam"),
    teamDiscordId: document.getElementById("teamDiscordId"),
    teamUsername: document.getElementById("teamUsername"),
    teamRole: document.getElementById("teamRole"),
    addTeamMember: document.getElementById("addTeamMember")
  };

  const elementosLogs = {
    logsPanel: document.getElementById("logsPanel"),
    logsStatus: document.getElementById("logsStatus"),
    logsContent: document.getElementById("logsContent"),
    logsList: document.getElementById("logsList"),
    refreshLogs: document.getElementById("refreshLogs"),
    previousLogs: document.getElementById("previousLogs"),
    nextLogs: document.getElementById("nextLogs"),
    logsPageInfo: document.getElementById("logsPageInfo")
  };

  const elementosAuditoria = {
    auditPanel: document.getElementById("auditPanel"),
    auditStatus: document.getElementById("auditStatus"),
    auditContent: document.getElementById("auditContent"),
    auditList: document.getElementById("auditList"),
    refreshAudit: document.getElementById("refreshAudit"),
    previousAudit: document.getElementById("previousAudit"),
    nextAudit: document.getElementById("nextAudit"),
    auditPageInfo: document.getElementById("auditPageInfo")
  };

  const elementosAtendimento = {
    servicePanel: document.getElementById("servicePanel"),
    serviceStatus: document.getElementById("serviceStatus"),
    serviceContent: document.getElementById("serviceContent"),
    refreshService: document.getElementById("refreshService"),
    serviceCategory: document.getElementById("serviceCategory"),
    serviceStatusFilter: document.getElementById("serviceStatusFilter"),
    applyServiceFilters: document.getElementById("applyServiceFilters"),
    serviceTickets: document.getElementById("serviceTickets"),
    previousService: document.getElementById("previousService"),
    nextService: document.getElementById("nextService"),
    servicePageInfo: document.getElementById("servicePageInfo"),
    serviceDetail: document.getElementById("serviceDetail"),
    backToServiceList: document.getElementById("backToServiceList"),
    serviceDetailContent: document.getElementById("serviceDetailContent"),
    serviceActions: document.getElementById("serviceActions"),
    serviceNewStatus: document.getElementById("serviceNewStatus"),
    servicePriority: document.getElementById("servicePriority"),
    serviceAssignedTo: document.getElementById("serviceAssignedTo"),
    saveServiceChanges: document.getElementById("saveServiceChanges"),
    serviceMessages: document.getElementById("serviceMessages"),
    serviceMessageList: document.getElementById("serviceMessageList"),
    serviceReply: document.getElementById("serviceReply"),
    serviceMessageVisibility: document.getElementById("serviceMessageVisibility"),
    sendServiceReply: document.getElementById("sendServiceReply")
  };

  const elementosConfiguracoes = {
    settingsPanel: document.getElementById("settingsPanel"),
    settingsStatus: document.getElementById("settingsStatus"),
    heroTitle: document.getElementById("heroTitle"),
    heroDescription: document.getElementById("heroDescription"),
    aboutTitle: document.getElementById("aboutTitle"),
    aboutDescription: document.getElementById("aboutDescription"),
    saveSettings: document.getElementById("saveSettings")
  };

  const elementosRecursos = {
    resourcesPanel: document.getElementById("resourcesPanel"),
    resourcesStatus: document.getElementById("resourcesStatus"),
    resourcesList: document.getElementById("resourcesList"),
    addResource: document.getElementById("addResource"),
    saveResources: document.getElementById("saveResources")
  };

  const elementosImagens = {
    imagesPanel: document.getElementById("imagesPanel"),
    imagesStatus: document.getElementById("imagesStatus"),
    imagesList: document.getElementById("imagesList"),
    addImage: document.getElementById("addImage"),
    saveImages: document.getElementById("saveImages")
  };

  const elementosCargos = {
    rolesPanel: document.getElementById("rolesPanel"),
    rolesStatus: document.getElementById("rolesStatus"),
    rolesContent: document.getElementById("rolesContent")
  };

  let usuarioAtual = null;
  let versaoSessao = 0;

  let equipe = null;
  let logs = null;
  let auditoria = null;
  let atendimento = null;
  let configuracoes = null;
  let recursos = null;
  let imagens = null;
  let cargos = null;

  // CONTROLE DE VISIBILIDADE

  function ocultarPainelAdministrativo() {
    if (adminHeader) adminHeader.hidden = true;
    if (adminSections) adminSections.hidden = true;
    if (adminNotice) adminNotice.hidden = true;
    if (adminFooter) adminFooter.hidden = true;
  }

  function mostrarPainelAdministrativo() {
    if (adminHeader) adminHeader.hidden = false;
    if (adminSections) adminSections.hidden = false;
    if (adminNotice) adminNotice.hidden = false;
    if (adminFooter) adminFooter.hidden = false;
  }

  function possuiPermissao(permissao) {
    return (
      Array.isArray(usuarioAtual?.permissoes) &&
      usuarioAtual.permissoes.includes(permissao)
    );
  }

  function possuiCargo(chave) {
    if (!Array.isArray(usuarioAtual?.cargos)) return false;

    return usuarioAtual.cargos.some(cargo => {
      if (typeof cargo === "string") return cargo === chave;

      return cargo.role_key === chave || cargo.chave === chave;
    });
  }

  function ehFundador() {
    return possuiCargo("fundador");
  }

  function podeGerenciarCargos() {
    return possuiPermissao("roles.assign") && possuiCargo("fundador");
  }

  function atualizarAtalhos() {
    if (atalhos.equipe) {
      atalhos.equipe.hidden = !possuiPermissao("team.manage");
    }

    if (atalhos.logs) {
      atalhos.logs.hidden = !possuiPermissao("logs.view");
    }

    if (atalhos.auditoria) {
      atalhos.auditoria.hidden = !possuiPermissao("audit.view");
    }

    const podeAtender =
      possuiPermissao("panel.access") &&
      (
        possuiPermissao("feedback.manage") ||
        possuiPermissao("reports.view") ||
        possuiPermissao("reports.manage") ||
        possuiPermissao("suggestions.manage")
      );

    if (atalhos.atendimento) {
      atalhos.atendimento.hidden = !podeAtender;
    }

    if (atalhos.aprovacoes) {
      atalhos.aprovacoes.hidden = !ehFundador();
    }

    if (atalhos.imagens) {
      atalhos.imagens.hidden = !possuiPermissao("site.settings");
    }

    if (atalhos.roles) {
      atalhos.roles.hidden =
        !possuiPermissao("roles.request") &&
        !ehFundador();
    }

    const cargosAutorizadosManutencao = [
      "admin_site",
      "desenvolvedor",
      "fundador",
      "moderador",
      "suporte"
    ];

    if (atalhos.manutencao) {
      atalhos.manutencao.hidden =
        !cargosAutorizadosManutencao.some(cargo =>
          possuiCargo(cargo)
        );
    }
  }

  function ocultarAtalhos() {
    Object.values(atalhos).forEach(elemento => {
      if (elemento) elemento.hidden = true;
    });
  }

  // USUÁRIO DESCONECTADO

  function mostrarDesconectado(mensagem) {
    usuarioAtual = null;
    versaoSessao++;

    ocultarPainelAdministrativo();
    ocultarAtalhos();

    equipe?.invalidar();
    logs?.invalidar();
    auditoria?.invalidar();
    atendimento?.invalidar();
    configuracoes?.invalidar();
    recursos?.invalidar();
    imagens?.invalidar();
    cargos?.invalidar();

    loginStatus.textContent = mensagem;

    botaoLogin.hidden = false;
    botaoLogout.hidden = true;
    botaoLogout.disabled = false;

    userPanel.hidden = true;

    userName.textContent = "";
    userRole.textContent = "";
  }

  function tratarSessaoExpirada() {
    if (!usuarioAtual) return;

    mostrarDesconectado(
      "Sua sessão expirou ou não está mais autorizada. Entre novamente."
    );
  }

  // INICIALIZAÇÃO DOS MÓDULOS

  equipe = inicializarEquipe({
    elementos: elementosEquipe,
    possuiPermissao,
    podeGerenciarCargos,
    obterVersaoSessao: () => versaoSessao,
    aoExpirarSessao: tratarSessaoExpirada
  });

  logs = inicializarLogs({
    elementos: elementosLogs,
    possuiPermissao,
    obterVersaoSessao: () => versaoSessao,
    aoExpirarSessao: tratarSessaoExpirada
  });

  auditoria = inicializarAuditoria({
    elementos: elementosAuditoria,
    possuiPermissao,
    obterVersaoSessao: () => versaoSessao,
    aoExpirarSessao: tratarSessaoExpirada
  });

  atendimento = inicializarCentralAtendimento({
    elementos: elementosAtendimento,
    possuiPermissao,
    obterVersaoSessao: () => versaoSessao,
    aoExpirarSessao: tratarSessaoExpirada
  });

  if (elementosConfiguracoes.settingsPanel) {
    configuracoes = inicializarConfiguracoes({
      elementos: elementosConfiguracoes,
      possuiPermissao,
      aoExpirarSessao: tratarSessaoExpirada
    });
  }

  if (elementosRecursos.resourcesPanel) {
    recursos = inicializarRecursos({
      elementos: elementosRecursos,
      possuiPermissao,
      aoExpirarSessao: tratarSessaoExpirada
    });
  }

  if (elementosImagens.imagesPanel) {
    imagens = inicializarImagens({
      elementos: elementosImagens,
      aoExpirarSessao: tratarSessaoExpirada
    });
  }

  if (elementosCargos.rolesPanel) {
    cargos = inicializarCargos({
      elementos: elementosCargos,
      possuiPermissao,
      ehFundador,
      obterVersaoSessao: () => versaoSessao,
      aoExpirarSessao: tratarSessaoExpirada
    });
  }

  // USUÁRIO AUTENTICADO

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

    // Lista de cargos da conta.
    // Não utiliza o nome "cargos", pois essa variável
    // já identifica o módulo de gerenciamento.

    const cargosUsuario = Array.isArray(usuario.cargos)
      ? usuario.cargos.map(cargo => {
          if (typeof cargo === "string") return cargo;

          return (
            cargo.nome ||
            cargo.display_name ||
            cargo.role_key ||
            cargo.chave ||
            ""
          );
        }).filter(Boolean)
      : [];

    const cargoExibido = cargosUsuario.length
      ? cargosUsuario.join(", ")
      : usuario.cargo || usuario.role || "Sem cargo informado";

    loginStatus.textContent = "Autenticação realizada com sucesso!";

    userName.textContent = nome;
    userRole.textContent = cargoExibido;

    botaoLogin.hidden = true;
    userPanel.hidden = false;

    botaoLogout.hidden = false;
    botaoLogout.disabled = false;

    mostrarPainelAdministrativo();
    atualizarAtalhos();

    equipe.configurar();
    logs.configurar();
    auditoria.configurar();
    atendimento.configurar();
    configuracoes?.configurar();
    recursos?.configurar();
    imagens?.configurar();
    cargos?.configurar();
  }

  // ESTADO INICIAL: SOMENTE LOGIN

  ocultarPainelAdministrativo();
  ocultarAtalhos();

  loginStatus.textContent = "Verificando autenticação...";

  // AUTENTICAÇÃO DISCORD

  configurarAutenticacao({
    botaoLogin,
    botaoLogout,
    loginStatus,
    verificarUsuario: mostrarConectado,
    desconectarUsuario: mostrarDesconectado
  });

});

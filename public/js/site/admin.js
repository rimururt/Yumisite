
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

document.addEventListener("DOMContentLoaded", () => {

  // ELEMENTOS DE AUTENTICAÇÃO

  const botaoLogin = document.getElementById("discordLogin");
  const botaoLogout = document.getElementById("discordLogout");

  const loginStatus = document.getElementById("loginStatus");
  const userPanel = document.getElementById("userPanel");
  const userName = document.getElementById("userName");
  const userRole = document.getElementById("userRole");

  // ATALHOS ADMINISTRATIVOS

  const atalhos = {
    equipe: document.getElementById("teamShortcutCard"),
    logs: document.getElementById("logsShortcutCard"),
    auditoria: document.getElementById("auditShortcutCard")
  };

  // ELEMENTOS DA EQUIPE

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

  // ELEMENTOS DOS LOGS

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

  // ELEMENTOS DA AUDITORIA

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

  // VALIDAR ELEMENTOS ESSENCIAIS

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

  // ESTADO DA SESSÃO

  let usuarioAtual = null;
  let versaoSessao = 0;

  // REFERÊNCIAS DOS MÓDULOS

  let equipe = null;
  let logs = null;
  let auditoria = null;

  // PERMISSÕES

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

  // ATUALIZAR VISIBILIDADE DOS ATALHOS

  function atualizarAtalhos() {
    if (atalhos.equipe) {
      atalhos.equipe.hidden =
        !possuiPermissao("team.manage");
    }

    if (atalhos.logs) {
      atalhos.logs.hidden =
        !possuiPermissao("logs.view");
    }

    if (atalhos.auditoria) {
      atalhos.auditoria.hidden =
        !possuiPermissao("audit.view");
    }
  }

  // OCULTAR ATALHOS E PAINÉIS AO DESCONECTAR

  function ocultarAtalhos() {
    Object.values(atalhos).forEach(elemento => {
      if (elemento) {
        elemento.hidden = true;
      }
    });
  }

  // OCULTAR PAINÉIS AO DESCONECTAR

  function mostrarDesconectado(mensagem) {
    usuarioAtual = null;
    versaoSessao++;

    ocultarAtalhos();

    if (equipe) {
      equipe.invalidar();
    }

    if (logs) {
      logs.invalidar();
    }

    if (auditoria) {
      auditoria.invalidar();
    }

    loginStatus.textContent = mensagem;

    botaoLogin.hidden = false;

    botaoLogout.hidden = true;
    botaoLogout.disabled = false;

    userPanel.hidden = true;

    userName.textContent = "";
    userRole.textContent = "";
  }

  // TRATAR SESSÃO EXPIRADA

  function tratarSessaoExpirada() {
    if (!usuarioAtual) {
      return;
    }

    mostrarDesconectado(
      "Sua sessão expirou ou não está mais autorizada. Entre novamente."
    );
  }

  // INICIALIZAR MÓDULO DA EQUIPE

  equipe = inicializarEquipe({
    elementos: elementosEquipe,
    possuiPermissao,
    podeGerenciarCargos,
    obterVersaoSessao: () => versaoSessao,
    aoExpirarSessao: tratarSessaoExpirada
  });

  // INICIALIZAR MÓDULO DE LOGS

  logs = inicializarLogs({
    elementos: elementosLogs,
    possuiPermissao,
    obterVersaoSessao: () => versaoSessao,
    aoExpirarSessao: tratarSessaoExpirada
  });

  // INICIALIZAR AUDITORIA

  auditoria = inicializarAuditoria({
    elementos: elementosAuditoria,
    possuiPermissao,
    obterVersaoSessao: () => versaoSessao,
    aoExpirarSessao: tratarSessaoExpirada
  });

  // MOSTRAR DADOS DO USUÁRIO AUTENTICADO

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

    const cargoExibido = cargos.length
      ? cargos.join(", ")
      : usuario.cargo || usuario.role || "Sem cargo informado";

    loginStatus.textContent =
      "Autenticação realizada com sucesso!";

    userName.textContent = nome;
    userRole.textContent = cargoExibido;

    botaoLogin.hidden = true;

    userPanel.hidden = false;

    botaoLogout.hidden = false;
    botaoLogout.disabled = false;

    // MOSTRAR SOMENTE OS ATALHOS AUTORIZADOS

    atualizarAtalhos();

    // CONFIGURAR MÓDULOS

    equipe.configurar();
    logs.configurar();
    auditoria.configurar();
  }

  // CONECTAR AUTENTICAÇÃO

  configurarAutenticacao({
    botaoLogin,
    botaoLogout,
    loginStatus,
    verificarUsuario: mostrarConectado,
    desconectarUsuario: mostrarDesconectado
  });

});

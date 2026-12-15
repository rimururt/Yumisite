// =====================================
// YUMISITE — INICIALIZADOR DO PAINEL
// =====================================

import {
  entrarDiscord,
  sair,
  verificarSessao
} from "./admin/auth.js";

import {
  mostrarUsuario,
  aplicarPermissoes
} from "./admin/permissions.js";

import {
  carregarLogs,
  renderizarLogs
} from "./admin/logs.js";

import {
  carregarEquipe,
  cancelarEdicao,
  inicializarEquipe
} from "./admin/team.js";

import {
  carregarConfiguracoes,
  salvarConfiguracoes,
  atualizarPrevia,
  inicializarConfiguracoes
} from "./admin/settings.js";

// Compatibilidade com os onclick e oninput do HTML atual.
Object.assign(window, {
  entrarDiscord,
  sair,
  verificarSessao,
  mostrarUsuario,
  aplicarPermissoes,
  carregarLogs,
  renderizarLogs,
  carregarEquipe,
  cancelarEdicao,
  carregarConfiguracoes,
  salvarConfiguracoes,
  atualizarPrevia
});

// Inicialização do painel.
document.addEventListener("DOMContentLoaded", () => {
  inicializarConfiguracoes();
  inicializarEquipe();

  verificarSessao();
});

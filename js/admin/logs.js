// =====================================
// YUMISITE — CENTRAL DE LOGS
// =====================================

import { requisicao, mostrarAviso } from "./api.js";

export let logsCarregados = [];

export async function carregarLogs() {
  const status = document.getElementById("statusLogs");

  if (!status) return;

  status.textContent = "Carregando registros...";

  try {
    const dados = await requisicao("/api/admin/logs");

    logsCarregados = dados.logs || dados.registros || [];
    renderizarLogs();

    status.textContent =
      `${logsCarregados.length} registro(s) encontrado(s).`;
  } catch (erro) {
    logsCarregados = [];
    renderizarLogs();

    status.textContent = "Não foi possível carregar os registros.";
    mostrarAviso("Erro ao carregar logs: " + erro.message, "erro");
  }
}

export function renderizarLogs() {
  const lista = document.getElementById("listaLogs");
  const status = document.getElementById("statusLogs");
  const campoPesquisa = document.getElementById("filtroLogs");
  const campoTipo = document.getElementById("tipoLogs");

  if (!lista || !campoPesquisa || !campoTipo) return;

  const pesquisa = campoPesquisa.value.toLowerCase();
  const tipo = campoTipo.value.toLowerCase();

  lista.replaceChildren();

  const filtrados = logsCarregados.filter(log => {
    const conteudo = [
      log.tipo,
      log.evento,
      log.origem,
      log.usuario_nome,
      log.usuario_id,
      log.guild_nome,
      log.guild_id,
      log.detalhes
    ].join(" ").toLowerCase();

    const correspondePesquisa = conteudo.includes(pesquisa);
    const correspondeTipo =
      !tipo || String(log.tipo || "").toLowerCase().includes(tipo);

    return correspondePesquisa && correspondeTipo;
  });

  if (!filtrados.length) {
    lista.textContent = "Nenhum registro encontrado.";

    if (status) {
      status.textContent = "0 registro(s) exibido(s).";
    }

    return;
  }

  filtrados.forEach(log => {
    const card = document.createElement("article");

    card.style.cssText =
      "padding:15px;border:1px solid #f3dce8;border-radius:13px;margin-bottom:12px;background:#fffafd";

    const titulo = document.createElement("strong");
    titulo.textContent =
      `${log.evento || "Evento"} · ${log.tipo || "Geral"}`;

    const usuario = document.createElement("p");
    usuario.style.marginTop = "7px";
    usuario.textContent =
      `Usuário: ${log.usuario_nome || "Não informado"} (${log.usuario_id || "ID indisponível"})`;

    const servidor = document.createElement("p");
    servidor.textContent =
      `Servidor: ${log.guild_nome || "Não informado"}`;

    const origem = document.createElement("p");
    origem.textContent =
      `Origem: ${log.origem || "Não informada"}`;

    const detalhes = document.createElement("p");
    detalhes.style.marginTop = "7px";
    detalhes.textContent =
      `Detalhes: ${typeof log.detalhes === "string"
        ? log.detalhes
        : JSON.stringify(log.detalhes || {})}`;

    const data = document.createElement("small");
    data.style.cssText = "display:block;margin-top:9px;color:#927d8c";

    const valorData =
      log.timestamp || log.data || log.criado_em || log.created_at;

    const dataConvertida = valorData ? new Date(valorData) : null;

    data.textContent =
      dataConvertida && !Number.isNaN(dataConvertida.getTime())
        ? dataConvertida.toLocaleString("pt-BR")
        : "Data não informada";

    card.append(titulo, usuario, servidor, origem, detalhes, data);
    lista.appendChild(card);
  });

  if (status) {
    status.textContent =
      `${filtrados.length} registro(s) exibido(s).`;
  }
}

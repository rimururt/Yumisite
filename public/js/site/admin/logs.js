// YUMISITE — CENTRAL DE LOGS

import {
  criarElemento,
  atualizarStatus
} from "./utils.js";

export function inicializarLogs({
  elementos,
  possuiPermissao,
  obterVersaoSessao,
  aoExpirarSessao = () => {}
}) {
  const {
    logsPanel,
    logsStatus,
    logsContent,
    logsList,
    refreshLogs,
    previousLogs,
    nextLogs,
    logsPageInfo
  } = elementos;

  const LIMITE_LOGS = 25;

  let paginaLogs = 1;
  let totalLogs = 0;
  let carregandoLogs = false;
  let versaoConsultaLogs = 0;

  function atualizarBotoes(carregando = false) {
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
    const sessaoAtual = obterVersaoSessao();
    const paginaSolicitada = paginaLogs;

    atualizarStatus(logsStatus, "Carregando registros...");
    atualizarBotoes(true);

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
          cache: "no-store",
          signal: AbortSignal.timeout(10000)
        }
      );

      if (resposta.status === 401) {
        if (
          consultaAtual === versaoConsultaLogs &&
          sessaoAtual === obterVersaoSessao()
        ) {
          aoExpirarSessao();
        }

        return;
      }

      const dados = await resposta.json();

      if (
        consultaAtual !== versaoConsultaLogs ||
        sessaoAtual !== obterVersaoSessao() ||
        !possuiPermissao("logs.view")
      ) {
        return;
      }

      if (!resposta.ok || dados.sucesso !== true) {
        throw new Error(
          dados.erro ||
          "Não foi possível consultar os registros."
        );
      }

      const registros = Array.isArray(dados.logs)
        ? dados.logs
        : [];

      totalLogs = Math.max(
        0,
        Number(dados.total) || 0
      );

      paginaLogs =
        Number(dados.pagina) || paginaSolicitada;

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
        sessaoAtual !== obterVersaoSessao()
      ) {
        return;
      }

      console.error("Erro ao carregar registros:", erro);

      totalLogs = 0;

      const mensagem =
        erro.name === "TimeoutError" ||
        erro.name === "AbortError"
          ? "A consulta demorou demais. Tente novamente."
          : erro.message || "Erro ao consultar os registros.";

      atualizarStatus(logsStatus, mensagem);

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
        atualizarBotoes(false);
      }
    }
  }

  function configurarLogs() {
    if (!logsPanel) return;

    const podeConsultar = possuiPermissao("logs.view");

    logsPanel.hidden = !podeConsultar;

    if (!podeConsultar) return;

    paginaLogs = 1;
    totalLogs = 0;

    carregarLogs();
  }

  if (refreshLogs) {
    refreshLogs.addEventListener("click", carregarLogs);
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

      if (
        carregandoLogs ||
        paginaLogs >= totalPaginas
      ) {
        return;
      }

      paginaLogs++;
      carregarLogs();
    });
  }

  function invalidarLogs() {
    versaoConsultaLogs++;
    carregandoLogs = false;

    paginaLogs = 1;
    totalLogs = 0;

    if (logsPanel) {
      logsPanel.hidden = true;
    }

    if (logsContent) {
      logsContent.hidden = true;
    }

    if (logsList) {
      logsList.replaceChildren();
    }

    atualizarBotoes(false);
  }

  return {
    configurar: configurarLogs,
    invalidar: invalidarLogs,
    carregar: carregarLogs
  };
}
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
  const TEMPO_LIMITE = 10000;

  let paginaLogs = 1;
  let totalLogs = 0;
  let carregandoLogs = false;
  let versaoConsultaLogs = 0;
  let controladorConsulta = null;

  function totalPaginas() {
    return Math.max(
      1,
      Math.ceil(totalLogs / LIMITE_LOGS)
    );
  }

  function atualizarBotoes(carregando = false) {
    if (refreshLogs) {
      refreshLogs.disabled = carregando;
    }

    if (previousLogs) {
      previousLogs.disabled =
        carregando || paginaLogs <= 1;
    }

    if (nextLogs) {
      nextLogs.disabled =
        carregando || paginaLogs >= totalPaginas();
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

  function validarRegistro(log) {
    if (
      !log ||
      typeof log !== "object" ||
      Array.isArray(log)
    ) {
      return false;
    }

    const camposObrigatorios = [
      "tipo",
      "evento",
      "origem",
      "detalhes"
    ];

    for (const campo of camposObrigatorios) {
      if (
        typeof log[campo] !== "string" ||
        !log[campo].trim()
      ) {
        return false;
      }
    }

    const camposOpcionais = [
      "guild_id",
      "guild_nome",
      "usuario_id",
      "usuario_nome",
      "criado_em"
    ];

    for (const campo of camposOpcionais) {
      if (
        log[campo] !== null &&
        log[campo] !== undefined &&
        typeof log[campo] !== "string"
      ) {
        return false;
      }
    }

    return true;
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
      const card = criarElemento(
        "article",
        "admin-log-card"
      );

      const titulo = criarElemento(
        "h4",
        "",
        log.evento
      );

      const tipo = criarElemento(
        "p",
        "admin-log-type",
        `Tipo: ${log.tipo}`
      );

      const origem = criarElemento(
        "p",
        "",
        `Origem: ${log.origem}`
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
        `Detalhes: ${log.detalhes}`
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

  function validarResposta(dados) {
    if (
      !dados ||
      dados.sucesso !== true ||
      !Number.isSafeInteger(dados.total) ||
      dados.total < 0 ||
      !Number.isSafeInteger(dados.pagina) ||
      dados.pagina < 1 ||
      dados.limite !== LIMITE_LOGS ||
      !Array.isArray(dados.logs)
    ) {
      return false;
    }

    return dados.logs.every(validarRegistro);
  }

  async function carregarLogs(forcar = false) {
    if (!possuiPermissao("logs.view")) return;

    if (carregandoLogs && !forcar) return;

    if (controladorConsulta) {
      controladorConsulta.abort();
    }

    const controlador = new AbortController();
    controladorConsulta = controlador;

    carregandoLogs = true;

    const consultaAtual = ++versaoConsultaLogs;
    const sessaoAtual = obterVersaoSessao();
    const paginaSolicitada = paginaLogs;

    const temporizador = setTimeout(
      () => controlador.abort(),
      TEMPO_LIMITE
    );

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
          signal: controlador.signal
        }
      );

      if (
        consultaAtual !== versaoConsultaLogs ||
        sessaoAtual !== obterVersaoSessao()
      ) {
        return;
      }

      if (resposta.status === 401) {
        aoExpirarSessao();
        return;
      }

      const dados = await lerJSON(resposta);

      if (
        consultaAtual !== versaoConsultaLogs ||
        sessaoAtual !== obterVersaoSessao() ||
        !possuiPermissao("logs.view")
      ) {
        return;
      }

      if (!dados) {
        throw new Error(
          "O servidor retornou uma resposta inválida."
        );
      }

      if (!resposta.ok || dados.sucesso !== true) {
        throw new Error(
          dados.erro ||
          "Não foi possível consultar os registros."
        );
      }

      if (!validarResposta(dados)) {
        throw new Error(
          "Os dados recebidos do servidor estão incompletos ou inválidos."
        );
      }

      totalLogs = dados.total;

      const paginas = totalPaginas();

      if (paginaSolicitada > paginas) {
        paginaLogs = paginas;
        controladorConsulta = null;
        clearTimeout(temporizador);
        carregandoLogs = false;
        atualizarBotoes(false);
        carregarLogs();
        return;
      }

      if (dados.pagina !== paginaSolicitada) {
        throw new Error(
          "O servidor retornou uma página inesperada."
        );
      }

      paginaLogs = paginaSolicitada;

      renderizarLogs(dados.logs);

      if (logsPageInfo) {
        logsPageInfo.textContent =
          `Página ${paginaLogs} de ${paginas}`;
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

      const mensagem =
        erro.name === "AbortError"
          ? "A consulta foi cancelada ou demorou demais. Tente novamente."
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
      clearTimeout(temporizador);

      if (consultaAtual === versaoConsultaLogs) {
        carregandoLogs = false;
        controladorConsulta = null;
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
    refreshLogs.addEventListener("click", () => {
      carregarLogs(true);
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
      if (
        carregandoLogs ||
        paginaLogs >= totalPaginas()
      ) {
        return;
      }

      paginaLogs++;
      carregarLogs();
    });
  }

  function invalidarLogs() {
    versaoConsultaLogs++;

    if (controladorConsulta) {
      controladorConsulta.abort();
      controladorConsulta = null;
    }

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

    atualizarStatus(logsStatus, "");
    atualizarStatus(logsPageInfo, "");

    atualizarBotoes(false);
  }

  return {
    configurar: configurarLogs,
    invalidar: invalidarLogs,
    carregar: carregarLogs
  };
}
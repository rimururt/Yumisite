
// YUMISITE — CENTRAL DE AUDITORIA ADMINISTRATIVA

import {
  criarElemento,
  atualizarStatus
} from "./utils.js";

export function inicializarAuditoria({
  elementos,
  possuiPermissao,
  obterVersaoSessao,
  aoExpirarSessao = () => {}
}) {
  const {
    auditPanel,
    auditStatus,
    auditContent,
    auditList,
    refreshAudit,
    previousAudit,
    nextAudit,
    auditPageInfo
  } = elementos;

  const LIMITE_AUDITORIA = 25;
  const TEMPO_LIMITE = 10000;

  let pagina = 1;
  let totalRegistros = 0;
  let carregando = false;
  let versaoConsulta = 0;
  let controlador = null;

  function totalPaginas() {
    return Math.max(
      1,
      Math.ceil(totalRegistros / LIMITE_AUDITORIA)
    );
  }

  function atualizarBotoes(bloqueado = false) {
    if (refreshAudit) {
      refreshAudit.disabled = bloqueado;
    }

    if (previousAudit) {
      previousAudit.disabled =
        bloqueado || pagina <= 1;
    }

    if (nextAudit) {
      nextAudit.disabled =
        bloqueado || pagina >= totalPaginas();
    }
  }

  function formatarData(data) {
    if (!data) return "Data não informada";

    const valor = String(data).includes("T")
      ? String(data)
      : String(data).replace(" ", "T") + "Z";

    const formatada = new Date(valor);

    if (Number.isNaN(formatada.getTime())) {
      return String(data);
    }

    return formatada.toLocaleString("pt-BR", {
      dateStyle: "short",
      timeStyle: "medium"
    });
  }

  function formatarDetalhes(valor) {
    if (typeof valor !== "string" || !valor.trim()) {
      return "Nenhum detalhe informado.";
    }

    try {
      const dados = JSON.parse(valor);

      return JSON.stringify(dados, null, 2);
    } catch {
      return valor;
    }
  }

  function validarRegistro(registro) {
    if (
      !registro ||
      typeof registro !== "object" ||
      Array.isArray(registro)
    ) {
      return false;
    }

    if (
      !Number.isSafeInteger(registro.id) ||
      registro.id < 1
    ) {
      return false;
    }

    const obrigatorios = [
      "ator_id",
      "acao",
      "criado_em"
    ];

    for (const campo of obrigatorios) {
      if (
        typeof registro[campo] !== "string" ||
        !registro[campo].trim()
      ) {
        return false;
      }
    }

    const opcionais = [
      "alvo_id",
      "detalhes"
    ];

    for (const campo of opcionais) {
      if (
        registro[campo] !== null &&
        registro[campo] !== undefined &&
        typeof registro[campo] !== "string"
      ) {
        return false;
      }
    }

    return true;
  }

  function validarResposta(dados) {
    return Boolean(
      dados &&
      dados.sucesso === true &&
      Number.isSafeInteger(dados.total) &&
      dados.total >= 0 &&
      Number.isSafeInteger(dados.pagina) &&
      dados.pagina >= 1 &&
      dados.limite === LIMITE_AUDITORIA &&
      Number.isSafeInteger(dados.total_paginas) &&
      dados.total_paginas >= 1 &&
      Array.isArray(dados.registros) &&
      dados.registros.every(validarRegistro)
    );
  }

  function renderizarRegistros(registros) {
    if (!auditList) return;

    auditList.replaceChildren();

    if (!registros.length) {
      auditList.appendChild(
        criarElemento(
          "p",
          "",
          "Nenhuma atividade administrativa encontrada."
        )
      );

      return;
    }

    registros.forEach(registro => {
      const card = criarElemento(
        "article",
        "admin-log-card"
      );

      const titulo = criarElemento(
        "h4",
        "",
        registro.acao
      );

      const ator = criarElemento(
        "p",
        "",
        `Responsável: ${registro.ator_id}`
      );

      const alvo = criarElemento(
        "p",
        "",
        `Alvo: ${registro.alvo_id || "Não informado"}`
      );

      const detalhes = criarElemento(
        "p",
        "admin-log-details",
        `Detalhes:\n${formatarDetalhes(registro.detalhes)}`
      );

      const identificador = criarElemento(
        "small",
        "admin-log-date",
        `Registro #${registro.id}`
      );

      const data = criarElemento(
        "small",
        "admin-log-date",
        `Data: ${formatarData(registro.criado_em)}`
      );

      card.append(
        titulo,
        ator,
        alvo,
        detalhes,
        identificador,
        data
      );

      auditList.appendChild(card);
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

  async function carregarAuditoria(forcar = false) {
    if (!possuiPermissao("audit.view")) return;

    if (carregando && !forcar) return;

    if (controlador) {
      controlador.abort();
    }

    const novoControlador = new AbortController();

    controlador = novoControlador;
    carregando = true;

    const consultaAtual = ++versaoConsulta;
    const sessaoAtual = obterVersaoSessao();
    const paginaSolicitada = pagina;

    const temporizador = setTimeout(
      () => novoControlador.abort(),
      TEMPO_LIMITE
    );

    atualizarStatus(
      auditStatus,
      "Carregando histórico administrativo..."
    );

    atualizarBotoes(true);

    try {
      const parametros = new URLSearchParams({
        pagina: String(paginaSolicitada),
        limite: String(LIMITE_AUDITORIA)
      });

      const resposta = await fetch(
        `/api/admin/audit?${parametros.toString()}`,
        {
          method: "GET",
          credentials: "same-origin",
          cache: "no-store",
          signal: novoControlador.signal
        }
      );

      if (
        consultaAtual !== versaoConsulta ||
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
        consultaAtual !== versaoConsulta ||
        sessaoAtual !== obterVersaoSessao() ||
        !possuiPermissao("audit.view")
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
          "Não foi possível consultar a auditoria."
        );
      }

      if (!validarResposta(dados)) {
        throw new Error(
          "Os dados da auditoria estão incompletos ou inválidos."
        );
      }

      totalRegistros = dados.total;

      const paginas = totalPaginas();

      if (paginaSolicitada > paginas) {
        pagina = paginas;
        controlador = null;
        clearTimeout(temporizador);
        carregando = false;
        atualizarBotoes(false);
        carregarAuditoria();
        return;
      }

      if (dados.pagina !== paginaSolicitada) {
        throw new Error(
          "O servidor retornou uma página inesperada."
        );
      }

      pagina = paginaSolicitada;

      renderizarRegistros(dados.registros);

      if (auditPageInfo) {
        auditPageInfo.textContent =
          `Página ${pagina} de ${paginas}`;
      }

      atualizarStatus(
        auditStatus,
        `${totalRegistros} atividade(s) administrativa(s) encontrada(s).`
      );

      if (auditContent) {
        auditContent.hidden = false;
      }

    } catch (erro) {
      if (
        consultaAtual !== versaoConsulta ||
        sessaoAtual !== obterVersaoSessao()
      ) {
        return;
      }

      console.error(
        "Erro ao carregar auditoria:",
        erro
      );

      const mensagem =
        erro.name === "AbortError"
          ? "A consulta foi cancelada ou demorou demais. Tente novamente."
          : erro.message ||
            "Erro ao consultar a auditoria.";

      atualizarStatus(auditStatus, mensagem);

      if (auditList) {
        auditList.replaceChildren(
          criarElemento(
            "p",
            "",
            "Não foi possível carregar o histórico administrativo."
          )
        );
      }

      if (auditContent) {
        auditContent.hidden = false;
      }

    } finally {
      clearTimeout(temporizador);

      if (consultaAtual === versaoConsulta) {
        carregando = false;
        controlador = null;
        atualizarBotoes(false);
      }
    }
  }

  function configurarAuditoria() {
    if (!auditPanel) return;

    const autorizado = possuiPermissao("audit.view");

    auditPanel.hidden = !autorizado;

    if (!autorizado) return;

    pagina = 1;
    totalRegistros = 0;

    carregarAuditoria();
  }

  if (refreshAudit) {
    refreshAudit.addEventListener("click", () => {
      carregarAuditoria(true);
    });
  }

  if (previousAudit) {
    previousAudit.addEventListener("click", () => {
      if (carregando || pagina <= 1) return;

      pagina--;
      carregarAuditoria();
    });
  }

  if (nextAudit) {
    nextAudit.addEventListener("click", () => {
      if (
        carregando ||
        pagina >= totalPaginas()
      ) {
        return;
      }

      pagina++;
      carregarAuditoria();
    });
  }

  function invalidarAuditoria() {
    versaoConsulta++;

    if (controlador) {
      controlador.abort();
      controlador = null;
    }

    carregando = false;
    pagina = 1;
    totalRegistros = 0;

    if (auditPanel) {
      auditPanel.hidden = true;
    }

    if (auditContent) {
      auditContent.hidden = true;
    }

    if (auditList) {
      auditList.replaceChildren();
    }

    atualizarStatus(auditStatus, "");
    atualizarStatus(auditPageInfo, "");

    atualizarBotoes(false);
  }

  return {
    configurar: configurarAuditoria,
    invalidar: invalidarAuditoria,
    carregar: carregarAuditoria
  };
}

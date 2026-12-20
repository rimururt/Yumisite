
 // YUMISITE — CENTRAL DE ATENDIMENTO

import {
  criarElemento,
  atualizarStatus
} from "./utils.js";

const API = "/api/admin/service-center";
const LIMITE = 25;

const CATEGORIAS = {
  feedback: {
    nome: "Feedback",
    permissao: "feedback.manage"
  },
  denuncia: {
    nome: "Denúncia",
    permissao: "reports.manage"
  },
  suporte: {
    nome: "Suporte",
    permissao: "feedback.manage"
  },
  sugestao: {
    nome: "Sugestão",
    permissao: "suggestions.manage"
  }
};

const STATUS = {
  aberto: "Aberto",
  em_analise: "Em análise",
  aguardando_usuario: "Aguardando usuário",
  resolvido: "Resolvido",
  arquivado: "Arquivado"
};

const PRIORIDADES = {
  baixa: "Baixa",
  normal: "Normal",
  alta: "Alta",
  urgente: "Urgente"
};

export function inicializarCentralAtendimento({
  elementos,
  possuiPermissao,
  obterVersaoSessao,
  aoExpirarSessao = () => {}
}) {
  const {
    servicePanel,
    serviceStatus,
    serviceContent,
    refreshService,
    serviceCategory,
    serviceStatusFilter,
    applyServiceFilters,
    serviceTickets,
    previousService,
    nextService,
    servicePageInfo,
    serviceDetail,
    backToServiceList,
    serviceDetailContent,
    serviceActions,
    serviceNewStatus,
    servicePriority,
    serviceAssignedTo,
    saveServiceChanges,
    serviceMessages,
    serviceMessageList,
    serviceReply,
    serviceMessageVisibility,
    sendServiceReply
  } = elementos;

  let pagina = 1;
  let total = 0;
  let carregando = false;
  let enviando = false;
  let atendimentoAtual = null;
  let versaoConsulta = 0;
  let controlador = null;

  function categoriasPermitidas() {
    return Object.keys(CATEGORIAS).filter(categoria => {
      if (categoria === "denuncia") {
        return (
          possuiPermissao("reports.view") ||
          possuiPermissao("reports.manage")
        );
      }

      return possuiPermissao(
        CATEGORIAS[categoria].permissao
      );
    });
  }

  function podeGerenciar(categoria) {
    const permissao = CATEGORIAS[categoria]?.permissao;

    return Boolean(
      permissao && possuiPermissao(permissao)
    );
  }

  function totalPaginas() {
    return Math.max(1, Math.ceil(total / LIMITE));
  }

  function formatarData(valor) {
    if (!valor) return "Data não informada";

    const texto = String(valor);
    const data = new Date(
      texto.includes("T")
        ? texto
        : texto.replace(" ", "T") + "Z"
    );

    if (Number.isNaN(data.getTime())) {
      return texto;
    }

    return data.toLocaleString("pt-BR", {
      dateStyle: "short",
      timeStyle: "short"
    });
  }

  async function lerJSON(response) {
    try {
      const dados = await response.json();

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

  async function requisicao(url, opcoes = {}) {
    const sessao = obterVersaoSessao();

    const response = await fetch(url, {
      credentials: "same-origin",
      cache: "no-store",
      ...opcoes,
      signal: opcoes.signal || AbortSignal.timeout(10000)
    });

    if (sessao !== obterVersaoSessao()) {
      return null;
    }

    if (response.status === 401) {
      aoExpirarSessao();
      return null;
    }

    const dados = await lerJSON(response);

    if (sessao !== obterVersaoSessao()) {
      return null;
    }

    if (!dados) {
      throw new Error("Resposta inválida do servidor.");
    }

    if (!response.ok || dados.sucesso !== true) {
      throw new Error(
        dados.erro || "Não foi possível concluir a operação."
      );
    }

    return dados;
  }

  function atualizarPaginacao(bloqueado = false) {
    if (previousService) {
      previousService.disabled =
        bloqueado || pagina <= 1;
    }

    if (nextService) {
      nextService.disabled =
        bloqueado || pagina >= totalPaginas();
    }

    if (refreshService) {
      refreshService.disabled = bloqueado;
    }

    if (servicePageInfo) {
      servicePageInfo.textContent =
        `Página ${pagina} de ${totalPaginas()}`;
    }
  }

  function criarCampo(titulo, valor) {
    const bloco = criarElemento("div", "admin-log-card");

    bloco.append(
      criarElemento("h4", "", titulo),
      criarElemento("p", "", valor || "Não informado")
    );

    return bloco;
  }

  function renderizarLista(atendimentos) {
    if (!serviceTickets) return;

    serviceTickets.replaceChildren();

    if (!atendimentos.length) {
      serviceTickets.appendChild(
        criarElemento(
          "p",
          "",
          "Nenhum atendimento encontrado nesta consulta."
        )
      );
      return;
    }

    for (const item of atendimentos) {
      const card = criarElemento(
        "article",
        "admin-member-card"
      );

      const categoria =
        CATEGORIAS[item.category]?.nome || item.category;

      card.append(
        criarElemento(
          "h4",
          "",
          `${item.protocol || `Chamado #${item.id}`} — ${item.title}`
        ),
        criarElemento(
          "p",
          "",
          `Categoria: ${categoria}`
        ),
        criarElemento(
          "p",
          "",
          `Solicitante: ${item.author_name || "Não informado"}`
        ),
        criarElemento(
          "p",
          "",
          `Situação: ${STATUS[item.status] || item.status}`
        ),
        criarElemento(
          "p",
          "",
          `Prioridade: ${PRIORIDADES[item.priority] || item.priority}`
        ),
        criarElemento(
          "small",
          "admin-log-date",
          `Criado em: ${formatarData(item.created_at)}`
        )
      );

      const botao = criarElemento(
        "button",
        "botao botao-principal",
        "Abrir atendimento"
      );

      botao.type = "button";
      botao.addEventListener("click", () => {
        abrirDetalhes(item.id);
      });

      card.appendChild(botao);
      serviceTickets.appendChild(card);
    }
  }

  async function carregarAtendimentos(forcar = false) {
    if (!categoriasPermitidas().length) return;
    if (carregando && !forcar) return;

    if (controlador) {
      controlador.abort();
    }

    controlador = new AbortController();

    const consulta = ++versaoConsulta;
    const sessao = obterVersaoSessao();

    carregando = true;

    atualizarStatus(
      serviceStatus,
      "Carregando atendimentos..."
    );

    atualizarPaginacao(true);

    try {
      const parametros = new URLSearchParams({
        pagina: String(pagina),
        limite: String(LIMITE)
      });

      if (serviceCategory?.value) {
        parametros.set("categoria", serviceCategory.value);
      }

      if (serviceStatusFilter?.value) {
        parametros.set("status", serviceStatusFilter.value);
      }

      const dados = await requisicao(
        `${API}?${parametros.toString()}`,
        { signal: controlador.signal }
      );

      if (
        !dados ||
        consulta !== versaoConsulta ||
        sessao !== obterVersaoSessao()
      ) {
        return;
      }

      if (
        !Array.isArray(dados.atendimentos) ||
        !Number.isSafeInteger(dados.total) ||
        !Number.isSafeInteger(dados.pagina) ||
        !Number.isSafeInteger(dados.total_paginas)
      ) {
        throw new Error("Lista de atendimentos inválida.");
      }

      total = dados.total;
      pagina = dados.pagina;

      renderizarLista(dados.atendimentos);

      atualizarStatus(
        serviceStatus,
        `${total} atendimento(s) encontrado(s).`
      );

      atualizarPaginacao(false);

    } catch (erro) {
      if (
        consulta !== versaoConsulta ||
        sessao !== obterVersaoSessao()
      ) {
        return;
      }

      if (erro.name === "AbortError") return;

      console.error("Erro na Central de Atendimento:", erro);

      atualizarStatus(
        serviceStatus,
        erro.message || "Erro ao carregar atendimentos."
      );

      serviceTickets?.replaceChildren(
        criarElemento(
          "p",
          "",
          "Não foi possível carregar os atendimentos."
        )
      );

    } finally {
      if (consulta === versaoConsulta) {
        carregando = false;
        controlador = null;
        atualizarPaginacao(false);
      }
    }
  }

  function renderizarDetalhes(dados) {
    if (!serviceDetailContent) return;

    const item = dados.atendimento;

    serviceDetailContent.replaceChildren();

    const campos = [
      ["Protocolo", item.protocol],
      ["Título", item.title],
      ["Categoria", CATEGORIAS[item.category]?.nome || item.category],
      ["Descrição", item.description],
      ["Solicitante", item.author_name],
      ["ID Discord", item.author_discord_id],
      ["Situação", STATUS[item.status] || item.status],
      ["Prioridade", PRIORIDADES[item.priority] || item.priority],
      ["Responsável", item.assigned_to],
      ["Criado em", formatarData(item.created_at)],
      ["Atualizado em", formatarData(item.updated_at)]
    ];

    for (const [titulo, valor] of campos) {
      serviceDetailContent.appendChild(
        criarCampo(titulo, valor)
      );
    }

    if (serviceMessageList) {
      serviceMessageList.replaceChildren();

      if (!dados.mensagens.length) {
        serviceMessageList.appendChild(
          criarElemento("p", "", "Nenhuma mensagem registrada.")
        );
      }

      for (const mensagem of dados.mensagens) {
        const card = criarElemento(
          "article",
          "admin-log-card"
        );

        card.append(
          criarElemento(
            "h4",
            "",
            mensagem.author_name || "Equipe Yumi"
          ),
          criarElemento(
            "p",
            "",
            mensagem.message
          ),
          criarElemento(
            "small",
            "admin-log-date",
            `${mensagem.visibility === "interna" ? "Mensagem interna" : "Mensagem pública"} • ${formatarData(mensagem.created_at)}`
          )
        );

        serviceMessageList.appendChild(card);
      }
    }

    const autorizado = podeGerenciar(item.category);

    if (serviceActions) {
      serviceActions.hidden = !autorizado;
    }

    if (serviceMessages) {
      serviceMessages.hidden = !autorizado;
    }

    if (autorizado) {
      serviceNewStatus.value = item.status;
      servicePriority.value = item.priority;
      serviceAssignedTo.value = item.assigned_to || "";
      serviceMessageVisibility.value = "publica";
      serviceReply.value = "";
    }
  }

  async function abrirDetalhes(id) {
    atualizarStatus(serviceStatus, "Carregando detalhes...");

    try {
      const dados = await requisicao(`${API}/${id}`);

      if (!dados) return;

      if (
        !dados.atendimento ||
        !Array.isArray(dados.mensagens) ||
        !Array.isArray(dados.historico)
      ) {
        throw new Error("Detalhes do atendimento inválidos.");
      }

      atendimentoAtual = dados.atendimento;

      renderizarDetalhes(dados);

      if (serviceContent) {
        serviceContent.hidden = true;
      }

      if (serviceDetail) {
        serviceDetail.hidden = false;
      }

      atualizarStatus(
        serviceStatus,
        `Atendimento ${dados.atendimento.protocol || `#${id}`}`
      );

    } catch (erro) {
      console.error("Erro ao abrir atendimento:", erro);

      atualizarStatus(
        serviceStatus,
        erro.message || "Não foi possível abrir o atendimento."
      );
    }
  }

  async function salvarAlteracoes() {
    if (!atendimentoAtual || enviando) return;

    if (!podeGerenciar(atendimentoAtual.category)) {
      atualizarStatus(
        serviceStatus,
        "Você não tem permissão para alterar este atendimento."
      );
      return;
    }

    const responsavel = serviceAssignedTo.value.trim();

    if (responsavel && !/^\d{17,20}$/.test(responsavel)) {
      atualizarStatus(
        serviceStatus,
        "O ID Discord do responsável é inválido."
      );
      return;
    }

    const dados = {
      status: serviceNewStatus.value,
      priority: servicePriority.value,
      assigned_to: responsavel || null
    };

    enviando = true;
    saveServiceChanges.disabled = true;

    try {
      const resultado = await requisicao(
        `${API}/${atendimentoAtual.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify(dados)
        }
      );

      if (!resultado) return;

      atualizarStatus(
        serviceStatus,
        resultado.mensagem || "Atendimento atualizado."
      );

      await abrirDetalhes(atendimentoAtual.id);
      await carregarAtendimentos(true);

    } catch (erro) {
      atualizarStatus(
        serviceStatus,
        erro.message || "Erro ao salvar alterações."
      );
    } finally {
      enviando = false;
      saveServiceChanges.disabled = false;
    }
  }

  async function enviarMensagem() {
    if (!atendimentoAtual || enviando) return;

    if (!podeGerenciar(atendimentoAtual.category)) {
      atualizarStatus(
        serviceStatus,
        "Você não tem permissão para responder."
      );
      return;
    }

    const mensagem = serviceReply.value.trim();

    if (!mensagem || mensagem.length > 5000) {
      atualizarStatus(
        serviceStatus,
        "Escreva uma mensagem de até 5000 caracteres."
      );
      return;
    }

    enviando = true;
    sendServiceReply.disabled = true;

    try {
      const resultado = await requisicao(
        `${API}/${atendimentoAtual.id}/messages`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            message: mensagem,
            visibility: serviceMessageVisibility.value
          })
        }
      );

      if (!resultado) return;

      serviceReply.value = "";

      atualizarStatus(
        serviceStatus,
        resultado.mensagem || "Mensagem enviada."
      );

      await abrirDetalhes(atendimentoAtual.id);

    } catch (erro) {
      atualizarStatus(
        serviceStatus,
        erro.message || "Erro ao enviar mensagem."
      );
    } finally {
      enviando = false;
      sendServiceReply.disabled = false;
    }
  }

  function voltarLista() {
    atendimentoAtual = null;

    if (serviceDetail) {
      serviceDetail.hidden = true;
    }

    if (serviceContent) {
      serviceContent.hidden = false;
    }
  }

  function configurar() {
    if (!servicePanel) return;

    const categorias = categoriasPermitidas();
    const autorizado =
      possuiPermissao("panel.access") &&
      categorias.length > 0;

    servicePanel.hidden = !autorizado;

    if (!autorizado) return;

    if (serviceContent) {
      serviceContent.hidden = false;
    }

    if (serviceDetail) {
      serviceDetail.hidden = true;
    }

    if (serviceCategory) {
      Array.from(serviceCategory.options).forEach(option => {
        if (!option.value) return;

        option.hidden = !categorias.includes(option.value);
        option.disabled = option.hidden;
      });
    }

    pagina = 1;
    total = 0;

    carregarAtendimentos();
  }

  function invalidar() {
    versaoConsulta++;

    if (controlador) {
      controlador.abort();
      controlador = null;
    }

    carregando = false;
    enviando = false;
    pagina = 1;
    total = 0;
    atendimentoAtual = null;

    if (servicePanel) servicePanel.hidden = true;
    if (serviceContent) serviceContent.hidden = true;
    if (serviceDetail) serviceDetail.hidden = true;

    serviceTickets?.replaceChildren();
    serviceDetailContent?.replaceChildren();
    serviceMessageList?.replaceChildren();

    atualizarStatus(serviceStatus, "");
    atualizarPaginacao(false);
  }

  refreshService?.addEventListener("click", () => {
    carregarAtendimentos(true);
  });

  applyServiceFilters?.addEventListener("click", () => {
    pagina = 1;
    voltarLista();
    carregarAtendimentos(true);
  });

  previousService?.addEventListener("click", () => {
    if (carregando || pagina <= 1) return;

    pagina--;
    carregarAtendimentos();
  });

  nextService?.addEventListener("click", () => {
    if (carregando || pagina >= totalPaginas()) return;

    pagina++;
    carregarAtendimentos();
  });

  backToServiceList?.addEventListener("click", voltarLista);

  saveServiceChanges?.addEventListener(
    "click",
    salvarAlteracoes
  );

  sendServiceReply?.addEventListener(
    "click",
    enviarMensagem
  );

  return {
    configurar,
    invalidar,
    carregar: carregarAtendimentos
  };
}

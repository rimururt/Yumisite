
// YUMISITE — GERENCIAMENTO E SOLICITAÇÃO DE CARGOS

const API = "/api/admin/roles";

const PERMISSOES = [
  ["panel.access", "Acessar o painel administrativo"],
  ["logs.view", "Visualizar registros de atividades"],
  ["audit.view", "Visualizar auditoria"],
  ["feedback.manage", "Gerenciar feedbacks"],
  ["reports.view", "Visualizar denúncias e relatórios"],
  ["reports.manage", "Gerenciar denúncias e relatórios"],
  ["suggestions.manage", "Gerenciar sugestões"],
  ["site.monitor", "Monitorar o site"],
  ["site.settings", "Gerenciar configurações do site"],
  ["technical.manage", "Gerenciar recursos técnicos"],
  ["roles.request", "Solicitar alterações de cargos"]
];

const STATUS = {
  pendente: "Aguardando análise dos Fundadores",
  aprovada: "Aprovada",
  rejeitada: "Rejeitada"
};

function criar(tag, classe, texto) {
  const elemento = document.createElement(tag);

  if (classe) elemento.className = classe;
  if (texto !== undefined) elemento.textContent = texto;

  return elemento;
}

function criarCampo(rotulo, tipo, valor = "") {
  const grupo = criar("label", "roles-field");
  grupo.append(criar("span", "", rotulo));

  const campo = document.createElement(
    tipo === "textarea" ? "textarea" : "input"
  );

  if (tipo !== "textarea") campo.type = tipo;

  campo.value = valor;
  grupo.append(campo);

  return { grupo, campo };
}

function criarPermissoes(selecionadas = []) {
  const grupo = criar("fieldset", "roles-permissions");
  grupo.append(criar("legend", "", "Permissões do cargo"));

  const controles = [];

  for (const [chave, nome] of PERMISSOES) {
    const label = criar("label", "roles-permission");
    const checkbox = document.createElement("input");

    checkbox.type = "checkbox";
    checkbox.value = chave;
    checkbox.checked = selecionadas.includes(chave);

    label.append(checkbox, criar("span", "", nome));
    grupo.append(label);

    controles.push(checkbox);
  }

  return {
    grupo,
    obter: () => controles
      .filter(campo => campo.checked)
      .map(campo => campo.value)
  };
}

function criarBotao(texto, classe, acao) {
  const botao = criar("button", classe, texto);

  botao.type = "button";
  botao.addEventListener("click", acao);

  return botao;
}

export function inicializarCargos({
  elementos,
  possuiPermissao,
  ehFundador,
  obterVersaoSessao,
  aoExpirarSessao
}) {
  const painel = elementos?.rolesPanel;
  const status = elementos?.rolesStatus;
  const conteudo = elementos?.rolesContent;

  if (!painel || !status || !conteudo) {
    console.error("Elementos da tela de cargos não encontrados.");

    return {
      configurar() {},
      invalidar() {}
    };
  }

  let carregando = false;
  let controlador = null;
  let versaoAtual = 0;
  let formularioMontado = false;

  let fundadorAutorizadoAPI = false;

  function sessaoValida(versao) {
    return versao === obterVersaoSessao();
  }

  async function requisicao(url, opcoes = {}) {
    const versao = obterVersaoSessao();

    controlador?.abort();
    controlador = new AbortController();

    const controladorAtual = controlador;

    const temporizador = setTimeout(
      () => controladorAtual.abort(),
      15000
    );

    try {
      const resposta = await fetch(url, {
        ...opcoes,
        credentials: "same-origin",
        cache: "no-store",
        signal: controladorAtual.signal,
        headers: {
          "Accept": "application/json",
          ...(opcoes.body
            ? { "Content-Type": "application/json" }
            : {}),
          ...opcoes.headers
        }
      });

      if (!sessaoValida(versao)) return null;

      let dados;

      try {
        dados = await resposta.json();
      } catch {
        throw new Error("O servidor retornou uma resposta inválida.");
      }

      if (resposta.status === 401) {
        aoExpirarSessao?.();
        return null;
      }

      if (!resposta.ok || dados.sucesso !== true) {
        throw new Error(
          dados.erro || "Não foi possível concluir a operação."
        );
      }

      return dados;

    } finally {
      clearTimeout(temporizador);
    }
  }

  function mostrarMensagem(texto, erro = false) {
    status.textContent = texto;
    status.className = erro
      ? "admin-status roles-error"
      : "admin-status";
  }

  function criarFormulario() {
    if (formularioMontado) return;

    formularioMontado = true;
    conteudo.replaceChildren();

    const secao = criar("section", "admin-card roles-form-card");

    secao.append(
      criar("h2", "", "Solicitar alteração de cargo"),
      criar(
        "p",
        "",
        "As alterações só entram em vigor depois da aprovação de um Fundador."
      )
    );

    const formulario = document.createElement("form");
    formulario.className = "roles-form";

    const tipoGrupo = criar("label", "roles-field");
    tipoGrupo.append(criar("span", "", "Tipo de solicitação"));

    const tipo = document.createElement("select");

    for (const [valor, nome] of [
      ["create", "Criar cargo"],
      ["update", "Editar cargo"],
      ["delete", "Excluir cargo"]
    ]) {
      const opcao = document.createElement("option");
      opcao.value = valor;
      opcao.textContent = nome;
      tipo.append(opcao);
    }

    tipoGrupo.append(tipo);

    const chave = criarCampo(
      "Identificação do cargo (ex.: atendimento)",
      "text"
    );

    chave.campo.maxLength = 40;
    chave.campo.pattern = "[a-z][a-z0-9_]{2,39}";
    chave.campo.required = true;
    chave.campo.autocomplete = "off";

    const nome = criarCampo("Nome exibido", "text");
    nome.campo.maxLength = 60;

    const descricao = criarCampo("Descrição", "textarea");
    descricao.campo.maxLength = 300;
    descricao.campo.rows = 3;

    const permissoes = criarPermissoes();

    const aviso = criar(
      "p",
      "roles-form-hint",
      "Para editar ou excluir, informe a identificação exata do cargo existente."
    );

    const enviar = criar("button", "botao botao-principal", "Enviar solicitação");
    enviar.type = "submit";

    formulario.append(
      tipoGrupo,
      chave.grupo,
      nome.grupo,
      descricao.grupo,
      permissoes.grupo,
      aviso,
      enviar
    );

    tipo.addEventListener("change", () => {
      const excluir = tipo.value === "delete";

      nome.grupo.hidden = excluir;
      descricao.grupo.hidden = excluir;
      permissoes.grupo.hidden = excluir;

      nome.campo.required = !excluir;
      aviso.textContent = excluir
        ? "A exclusão só será aprovada se não houver integrantes usando esse cargo."
        : "A solicitação será analisada pelos Fundadores.";
    });

    formulario.addEventListener("submit", async evento => {
      evento.preventDefault();

      const acao = tipo.value;
      const roleKey = chave.campo.value.trim();

      if (!/^[a-z][a-z0-9_]{2,39}$/.test(roleKey)) {
        mostrarMensagem(
          "Use uma identificação iniciada por letra minúscula, com letras, números ou underline.",
          true
        );
        return;
      }

      if (["fundador", "desenvolvedor"].includes(roleKey)) {
        mostrarMensagem("Esse cargo é protegido.", true);
        return;
      }

      const pedido = {
        acao: "solicitar",
        tipo: acao,
        role_key: roleKey
      };

      if (acao !== "delete") {
        pedido.display_name = nome.campo.value.trim();
        pedido.description = descricao.campo.value.trim();
        pedido.permissions = permissoes.obter();

        if (!pedido.display_name) {
          mostrarMensagem("Informe o nome do cargo.", true);
          return;
        }
      }

      enviar.disabled = true;
      enviar.textContent = "Enviando...";

      try {
        const resultado = await requisicao(API, {
          method: "POST",
          body: JSON.stringify(pedido)
        });

        if (!resultado) return;

        formulario.reset();
        tipo.dispatchEvent(new Event("change"));

        mostrarMensagem(
          resultado.mensagem || "Solicitação enviada."
        );

        await carregarSolicitacoes();

      } catch (erro) {
        mostrarMensagem(erro.message, true);

      } finally {
        enviar.disabled = false;
        enviar.textContent = "Enviar solicitação";
      }
    });

    secao.append(formulario);
    conteudo.append(secao);
  }

  function criarCartaoSolicitacao(item, fundador) {
    const cartao = criar("article", "admin-card roles-request-card");

    const titulo = criar(
      "h3",
      "",
      `${item.dados?.display_name || item.role_key} (${item.role_key})`
    );

    cartao.append(titulo);

    cartao.append(
      criar("p", "", `Tipo: ${item.tipo}`),
      criar("p", "", `Solicitante: ${item.solicitante}`),
      criar("p", "", `Status: ${STATUS[item.status] || item.status}`),
      criar("p", "", `Criada em: ${item.criado_em || "Não informado"}`)
    );

    if (item.dados?.description) {
      cartao.append(
        criar("p", "", `Descrição: ${item.dados.description}`)
      );
    }

    if (item.dados?.permissions?.length) {
      cartao.append(
        criar(
          "p",
          "",
          `Permissões: ${item.dados.permissions.join(", ")}`
        )
      );
    }

    if (item.nota) {
      cartao.append(criar("p", "", `Observação: ${item.nota}`));
    }

    if (
      !fundador ||
      item.status !== "pendente" ||
      ["fundador", "desenvolvedor"].includes(item.role_key)
    ) {
      return cartao;
    }

    const revisao = criar("div", "roles-review");

    revisao.append(criar("h4", "", "Revisar solicitação"));

    const nota = criarCampo("Observação da decisão", "textarea");
    nota.campo.maxLength = 500;
    nota.campo.rows = 2;

    revisao.append(nota.grupo);

    let proposta = null;

    if (item.tipo !== "delete") {
      const dados = item.dados || {};

      const nome = criarCampo(
        "Nome do cargo",
        "text",
        dados.display_name || ""
      );

      nome.campo.maxLength = 60;
      nome.campo.required = true;

      const descricao = criarCampo(
        "Descrição",
        "textarea",
        dados.description || ""
      );

      descricao.campo.maxLength = 300;

      const permissoes = criarPermissoes(
        dados.permissions || []
      );

      revisao.append(
        nome.grupo,
        descricao.grupo,
        permissoes.grupo
      );

      proposta = () => ({
        tipo: item.tipo,
        role_key: item.role_key,
        display_name: nome.campo.value.trim(),
        description: descricao.campo.value.trim(),
        permissions: permissoes.obter()
      });
    }

    const aprovar = criarBotao(
      "Aprovar",
      "botao botao-principal",
      () => revisar(item, "aprovada", nota.campo.value, proposta)
    );

    const rejeitar = criarBotao(
      "Rejeitar",
      "botao",
      () => revisar(item, "rejeitada", nota.campo.value, null)
    );

    revisao.append(aprovar, rejeitar);
    cartao.append(revisao);

    return cartao;
  }

  async function revisar(item, decisao, nota, obterProposta) {
    if (!fundadorAutorizadoAPI) {
      mostrarMensagem(
        "Somente Fundadores autorizados podem revisar solicitações.",
        true
      );
      return;
    }

    const pedido = {
      acao: "revisar",
      id: item.id,
      decisao,
      nota: nota.trim()
    };

    if (decisao === "aprovada" && obterProposta) {
      pedido.proposta_revisada = obterProposta();

      if (!pedido.proposta_revisada.display_name) {
        mostrarMensagem("Informe o nome do cargo.", true);
        return;
      }
    }

    try {
      const resultado = await requisicao(API, {
        method: "POST",
        body: JSON.stringify(pedido)
      });

      if (!resultado) return;

      mostrarMensagem(resultado.mensagem);
      await carregarSolicitacoes();

    } catch (erro) {
      mostrarMensagem(erro.message, true);
    }
  }

  async function carregarSolicitacoes() {
    const versao = obterVersaoSessao();

    try {
      const resultado = await requisicao(API);

      if (!resultado || !sessaoValida(versao)) return;

      fundadorAutorizadoAPI = resultado.fundador === true;

      const fundador = fundadorAutorizadoAPI;
      const solicitacoes = resultado.solicitacoes || [];

      let lista = document.getElementById("rolesRequestsList");

      if (!lista) {
        lista = criar("section", "roles-requests");
        lista.id = "rolesRequestsList";
        conteudo.append(lista);
      }

      lista.replaceChildren(
        criar(
          "h2",
          "",
          fundador ? "Solicitações recebidas" : "Minhas solicitações"
        )
      );

      if (!solicitacoes.length) {
        lista.append(
          criar("p", "", "Nenhuma solicitação encontrada.")
        );
        return;
      }

      for (const item of solicitacoes) {
        lista.append(criarCartaoSolicitacao(item, fundador));
      }

    } catch (erro) {
      if (erro.name !== "AbortError") {
        mostrarMensagem(erro.message, true);
      }
    }
  }

  async function configurar() {
    if (carregando) return;

    const autorizado =
      possuiPermissao?.("roles.request") ||
      ehFundador?.();

    painel.hidden = false;

    if (!autorizado) {
      controlador?.abort();
      conteudo.replaceChildren();
      formularioMontado = false;

      mostrarMensagem(
        "Você não tem permissão para enviar solicitações de alterações de cargos.",
        true
      );

      return;
    }

    carregando = true;
    fundadorAutorizadoAPI = false;
    versaoAtual = obterVersaoSessao();

    criarFormulario();
    mostrarMensagem("Carregando solicitações...");

    await carregarSolicitacoes();

    if (sessaoValida(versaoAtual)) {
      carregando = false;
    }
  }

  function invalidar() {
    controlador?.abort();
    controlador = null;
    carregando = false;
    versaoAtual++;
    formularioMontado = false;
    fundadorAutorizadoAPI = false;

    conteudo.replaceChildren();
    painel.hidden = true;
  }

  return {
    configurar,
    invalidar
  };
}

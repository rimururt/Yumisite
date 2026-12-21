
// YUMISITE — EDITOR DE RECURSOS COM APROVAÇÃO

const ROTA = "/api/admin/site-resources";
const LIMITE_RECURSOS = 30;

const RECURSOS_PADRAO = [
  {
    id: "moderacao",
    title: "Moderação",
    description: "Ferramentas para manter sua comunidade organizada."
  },
  {
    id: "economia",
    title: "Economia",
    description: "Um sistema econômico divertido para os membros."
  },
  {
    id: "xp",
    title: "Sistema de XP",
    description: "Experiência, níveis e recompensas para os membros."
  },
  {
    id: "jogos",
    title: "Jogos",
    description: "Comandos divertidos para movimentar o servidor."
  },
  {
    id: "tickets",
    title: "Tickets",
    description: "Atendimento organizado para sua comunidade."
  },
  {
    id: "personalidade",
    title: "Personalidade",
    description: "Uma Yumi interativa e cheia de personalidade."
  }
];

export function inicializarRecursos({
  elementos,
  possuiPermissao,
  aoExpirarSessao
}) {
  const {
    resourcesPanel,
    resourcesStatus,
    resourcesList,
    addResource,
    saveResources
  } = elementos;

  let autorizado = false;
  let carregando = false;
  let salvando = false;
  let contador = 0;

  function informar(mensagem) {
    if (resourcesStatus) {
      resourcesStatus.textContent = mensagem;
    }
  }

  function bloquear(bloqueado) {
    if (addResource) addResource.disabled = bloqueado;
    if (saveResources) saveResources.disabled = bloqueado;

    resourcesList?.querySelectorAll("input, textarea, button")
      .forEach(elemento => {
        elemento.disabled = bloqueado;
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

  function tratarAutorizacao(status) {
    if (status === 401) {
      informar("Sua sessão expirou. Entre novamente.");
      autorizado = false;
      bloquear(true);
      aoExpirarSessao?.();
      return true;
    }

    if (status === 403) {
      informar("Você não possui permissão para editar os recursos.");
      autorizado = false;
      bloquear(true);
      return true;
    }

    return false;
  }

  function criarElemento(tag, classe, texto) {
    const elemento = document.createElement(tag);

    if (classe) elemento.className = classe;
    if (texto !== undefined) elemento.textContent = texto;

    return elemento;
  }

  function obterRecursos() {
    return Array.from(
      resourcesList.querySelectorAll("[data-resource-id]")
    ).map(card => ({
      id: card.dataset.resourceId,
      title: card.querySelector(".resource-title").value.trim(),
      description: card.querySelector(".resource-description").value.trim()
    }));
  }

  function renderizar(recursos) {
    resourcesList.replaceChildren();

    recursos.forEach((recurso, indice) => {
      const card = criarElemento("article", "admin-card resource-item");
      card.dataset.resourceId = recurso.id;

      const titulo = criarElemento("h3", "", `Recurso ${indice + 1}`);

      const labelTitulo = criarElemento("label", "", "Nome do recurso");
      const inputTitulo = criarElemento("input", "resource-title");
      inputTitulo.type = "text";
      inputTitulo.maxLength = 80;
      inputTitulo.value = recurso.title;

      const labelDescricao = criarElemento("label", "", "Descrição");
      const descricao = criarElemento("textarea", "resource-description");
      descricao.rows = 3;
      descricao.maxLength = 300;
      descricao.value = recurso.description;

      const acoes = criarElemento("div", "resource-actions");

      const subir = criarElemento("button", "botao", "↑ Subir");
      subir.type = "button";
      subir.addEventListener("click", () => mover(indice, -1));

      const descer = criarElemento("button", "botao", "↓ Descer");
      descer.type = "button";
      descer.addEventListener("click", () => mover(indice, 1));

      const remover = criarElemento("button", "botao", "Remover");
      remover.type = "button";
      remover.addEventListener("click", () => {
        card.remove();
        atualizarNumeracao();
        informar("Recurso removido da edição. Envie para aprovação quando terminar.");
      });

      acoes.append(subir, descer, remover);

      card.append(
        titulo,
        labelTitulo,
        inputTitulo,
        labelDescricao,
        descricao,
        acoes
      );

      resourcesList.appendChild(card);
    });

    bloquear(!autorizado);
  }

  function atualizarNumeracao() {
    resourcesList
      .querySelectorAll("[data-resource-id]")
      .forEach((card, indice) => {
        card.querySelector("h3").textContent = `Recurso ${indice + 1}`;
      });
  }

  function mover(indice, direcao) {
    const recursos = obterRecursos();
    const destino = indice + direcao;

    if (destino < 0 || destino >= recursos.length) return;

    [recursos[indice], recursos[destino]] =
      [recursos[destino], recursos[indice]];

    renderizar(recursos);
    informar("Ordem alterada. Envie as alterações para aprovação quando terminar.");
  }

  function adicionar() {
    if (!autorizado || salvando || carregando) return;

    const recursos = obterRecursos();

    if (recursos.length >= LIMITE_RECURSOS) {
      informar(`O limite é de ${LIMITE_RECURSOS} recursos.`);
      return;
    }

    contador++;

    recursos.push({
      id: `recurso-${Date.now()}-${contador}`,
      title: "Novo recurso",
      description: "Escreva uma descrição para este recurso."
    });

    renderizar(recursos);
    informar("Novo recurso adicionado. Edite os campos antes de enviar para aprovação.");
  }

  async function carregar() {
    if (carregando || !autorizado) return;

    carregando = true;
    bloquear(true);
    informar("Carregando recursos...");

    try {
      const resposta = await fetch(ROTA, {
        method: "GET",
        credentials: "same-origin",
        cache: "no-store",
        signal: AbortSignal.timeout(10000)
      });

      const dados = await lerJSON(resposta);

      if (tratarAutorizacao(resposta.status)) return;

      if (!resposta.ok || dados?.sucesso !== true) {
        throw new Error(
          dados?.erro || "Não foi possível carregar os recursos."
        );
      }

      const recursos = Array.isArray(dados.recursos)
        ? dados.recursos
        : [];

      renderizar(recursos.length ? recursos : RECURSOS_PADRAO);

      informar(
        recursos.length
          ? "Conteúdo público carregado. Suas próximas alterações precisarão de aprovação."
          : "Recursos padrão carregados. Envie uma solicitação para que os fundadores avaliem a publicação."
      );

    } catch (erro) {
      console.error("Erro ao carregar recursos:", erro);
      informar(erro.message || "Erro ao carregar os recursos.");

    } finally {
      carregando = false;
      bloquear(!autorizado);
    }
  }

  async function salvar() {
    if (!autorizado || salvando || carregando) return;

    const recursos = obterRecursos();

    if (recursos.length > LIMITE_RECURSOS) {
      informar(`O limite é de ${LIMITE_RECURSOS} recursos.`);
      return;
    }

    const ids = new Set();

    for (const recurso of recursos) {
      if (!recurso.id || ids.has(recurso.id)) {
        informar("Existem identificadores inválidos ou repetidos.");
        return;
      }

      ids.add(recurso.id);

      if (!recurso.title || !recurso.description) {
        informar("Preencha o nome e a descrição de todos os recursos.");
        return;
      }

      if (
        recurso.title.length > 80 ||
        recurso.description.length > 300
      ) {
        informar("Um dos campos ultrapassou o limite permitido.");
        return;
      }
    }

    salvando = true;
    bloquear(true);
    informar("Enviando alterações para aprovação dos fundadores...");

    try {
      const resposta = await fetch(ROTA, {
        method: "PUT",
        credentials: "same-origin",
        cache: "no-store",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ recursos }),
        signal: AbortSignal.timeout(10000)
      });

      const dados = await lerJSON(resposta);

      if (tratarAutorizacao(resposta.status)) return;

      if (!resposta.ok || dados?.sucesso !== true) {
        throw new Error(
          dados?.erro || "Não foi possível enviar a solicitação."
        );
      }

      informar(
        "Solicitação enviada com sucesso! Os fundadores precisam aprovar as alterações antes de elas aparecerem no site público."
      );

    } catch (erro) {
      console.error("Erro ao enviar solicitação de recursos:", erro);
      informar(erro.message || "Erro ao enviar a solicitação.");

    } finally {
      salvando = false;
      bloquear(!autorizado);
    }
  }

  addResource?.addEventListener("click", adicionar);
  saveResources?.addEventListener("click", salvar);

  function configurar() {
    autorizado = possuiPermissao("site.settings");

    if (resourcesPanel) {
      resourcesPanel.hidden = !autorizado;
    }

    if (!autorizado) {
      bloquear(true);
      informar("Você não possui permissão para acessar esta área.");
      return;
    }

    carregar();
  }

  function invalidar() {
    autorizado = false;
    bloquear(true);

    if (resourcesPanel) {
      resourcesPanel.hidden = true;
    }
  }

  return {
    configurar,
    invalidar,
    carregar
  };
}

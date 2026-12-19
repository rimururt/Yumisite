
// YUMISITE — GERENCIAMENTO DA EQUIPE

import {
  criarElemento,
  atualizarStatus
} from "./utils.js";

const CARGOS_PROTEGIDOS = new Set([
  "fundador",
  "desenvolvedor"
]);

export function inicializarEquipe({
  elementos,
  possuiPermissao,
  podeGerenciarCargos,
  obterVersaoSessao,
  aoExpirarSessao = () => {}
}) {
  const {
    teamPanel,
    teamStatus,
    teamListPanel,
    teamMembers,
    teamFormPanel,
    teamForm,
    teamFormStatus,
    refreshTeam,
    teamDiscordId,
    teamUsername,
    teamRole,
    addTeamMember
  } = elementos;

  let carregandoEquipe = false;
  let enviandoFormulario = false;
  let executandoAcao = false;

  let versaoConsultaEquipe = 0;
  let versaoFormulario = 0;
  let controladorConsulta = null;

  async function lerRespostaJson(response) {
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

  function validarIntegrante(integrante) {
    return (
      integrante &&
      typeof integrante === "object" &&
      !Array.isArray(integrante) &&
      typeof integrante.id === "string" &&
      typeof integrante.nome === "string" &&
      typeof integrante.ativo === "boolean" &&
      Array.isArray(integrante.cargos)
    );
  }

  function obterChaveCargo(cargo) {
    if (typeof cargo === "string") {
      return cargo;
    }

    if (
      cargo &&
      typeof cargo === "object" &&
      !Array.isArray(cargo)
    ) {
      return cargo.chave || cargo.role_key || "";
    }

    return "";
  }

  function obterNomeCargo(cargo) {
    if (typeof cargo === "string") {
      return cargo;
    }

    if (
      cargo &&
      typeof cargo === "object" &&
      !Array.isArray(cargo)
    ) {
      return cargo.nome ||
        cargo.display_name ||
        cargo.role_key ||
        cargo.chave ||
        "";
    }

    return "";
  }

  function possuiCargoProtegido(integrante) {
    return integrante.cargos.some(cargo =>
      CARGOS_PROTEGIDOS.has(obterChaveCargo(cargo))
    );
  }

  // REQUISIÇÕES ADMINISTRATIVAS

  async function executarRequisicao(metodo, dados) {
    const sessaoAtual = obterVersaoSessao();

    const response = await fetch("/api/team", {
      method: metodo,
      credentials: "same-origin",
      cache: "no-store",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify(dados),
      signal: AbortSignal.timeout(10000)
    });

    if (sessaoAtual !== obterVersaoSessao()) {
      return null;
    }

    if (response.status === 401) {
      aoExpirarSessao();
      return null;
    }

    const resultado = await lerRespostaJson(response);

    if (sessaoAtual !== obterVersaoSessao()) {
      return null;
    }

    if (!resultado) {
      throw new Error(
        "O servidor retornou uma resposta inválida."
      );
    }

    if (!response.ok || resultado.sucesso !== true) {
      throw new Error(
        resultado.erro || "Não foi possível concluir a operação."
      );
    }

    return resultado;
  }

  // EXECUTAR AÇÃO E ATUALIZAR LISTA

  async function executarAcaoEquipe(
    metodo,
    dados,
    mensagemCarregamento
  ) {
    if (executandoAcao || !podeGerenciarCargos()) {
      return;
    }

    executandoAcao = true;

    atualizarStatus(
      teamStatus,
      mensagemCarregamento
    );

    if (refreshTeam) {
      refreshTeam.disabled = true;
    }

    try {
      const resultado = await executarRequisicao(
        metodo,
        dados
      );

      if (!resultado) return;

      atualizarStatus(
        teamStatus,
        resultado.mensagem || "Operação concluída."
      );

      await carregarEquipe(true);

    } catch (erro) {
      console.error(
        "Erro na administração da equipe:",
        erro
      );

      atualizarStatus(
        teamStatus,
        erro.name === "TimeoutError" ||
        erro.name === "AbortError"
          ? "A operação demorou demais. Atualize a lista antes de tentar novamente."
          : erro.message || "Erro ao executar operação."
      );

    } finally {
      executandoAcao = false;

      if (refreshTeam) {
        refreshTeam.disabled = false;
      }
    }
  }

  // CRIAR BOTÃO DE AÇÃO

  function criarBotaoAcao(texto, aoClicar) {
    const botao = criarElemento(
      "button",
      "botao",
      texto
    );

    botao.type = "button";
    botao.addEventListener("click", aoClicar);

    return botao;
  }

async function carregarEquipe() {
  if (carregandoEquipe) return;

  carregandoEquipe = true;

  try {
    const resposta = await executarRequisicao(
      "/api/team",
      {
        method: "GET"
      }
    );

    if (!resposta.ok || !resposta.dados?.sucesso) {
      throw new Error(
        resposta.dados?.erro || "Não foi possível carregar a equipe."
      );
    }

    const integrantes = Array.isArray(resposta.dados.integrantes)
      ? resposta.dados.integrantes
      : [];

    renderizarEquipe(integrantes);

  } catch (erro) {
    console.error("Erro ao carregar equipe:", erro);

    if (containerEquipe) {
      containerEquipe.innerHTML = `
        <p class="mensagem-erro">
          Não foi possível carregar os integrantes da equipe.
        </p>
      `;
    }

  } finally {
    carregandoEquipe = false;
  }
}

function renderizarEquipe(integrantes) {
  if (!containerEquipe) return;

  containerEquipe.innerHTML = "";

  if (!integrantes.length) {
    containerEquipe.innerHTML = `
      <p class="mensagem-vazia">
        Nenhum integrante cadastrado.
      </p>
    `;
    return;
  }

  integrantes.forEach(integrante => {
    if (!validarIntegrante(integrante)) return;

    const card = document.createElement("div");
    card.className = "equipe-card";

    const nome = document.createElement("h3");
    nome.textContent = integrante.nome || "Integrante";

    const id = document.createElement("p");
    id.textContent = `ID Discord: ${integrante.id}`;

    const cargos = document.createElement("p");
    cargos.textContent = `Cargos: ${
      integrante.cargos
        .map(obterNomeCargo)
        .join(", ") || "Nenhum"
    }`;

    const status = document.createElement("p");
    status.textContent = integrante.ativo ? "Ativo" : "Inativo";

    const acoes = document.createElement("div");
    acoes.className = "equipe-acoes";

    // REMOVER CARGO
    // Não permitir remover o último cargo do integrante.

    if (integrante.cargos.length > 1) {
      integrante.cargos.forEach(cargo => {
        const roleKey = obterChaveCargo(cargo);
        const nomeCargo = obterNomeCargo(cargo);

        if (
          !roleKey ||
          CARGOS_PROTEGIDOS.has(roleKey)
        ) {
          return;
        }

        const botaoCargo = criarBotaoAcao(
          `Remover ${nomeCargo}`,
          async () => {
            const confirmado = confirm(
              `Deseja remover o cargo "${nomeCargo}" de ${integrante.nome}?`
            );

            if (!confirmado) return;

            await executarAcaoEquipe(
              "DELETE",
              {
                discord_id: integrante.id,
                role_key: roleKey
              },
              "Removendo cargo..."
            );
          }
        );

        acoes.appendChild(botaoCargo);
      });
    }

    // ATIVAR / DESATIVAR INTEGRANTE

    const possuiProtegido = possuiCargoProtegido(integrante);

    if (!possuiProtegido || !integrante.ativo) {
      const botaoStatus = criarBotaoAcao(
        integrante.ativo
          ? "Desativar integrante"
          : "Ativar integrante",
        async () => {
          const novoStatus = !integrante.ativo;

          const confirmado = confirm(
            `Deseja ${novoStatus ? "ativar" : "desativar"} ${integrante.nome}?`
          );

          if (!confirmado) return;

          await executarAcaoEquipe(
            "PATCH",
            {
              discord_id: integrante.id,
              ativo: novoStatus
            },
            novoStatus
              ? "Ativando integrante..."
              : "Desativando integrante..."
          );
        }
      );

      acoes.appendChild(botaoStatus);
    }

    // REMOVER INTEGRANTE

    if (!possuiProtegido) {
      const botaoRemover = criarBotaoAcao(
        "Remover da equipe",
        async () => {
          const confirmado = confirm(
            `Deseja remover ${integrante.nome} da equipe?`
          );

          if (!confirmado) return;

          await executarAcaoEquipe(
            "DELETE",
            {
              discord_id: integrante.id
            },
            "Removendo integrante..."
          );
        }
      );

      acoes.appendChild(botaoRemover);
    }

    card.appendChild(nome);
    card.appendChild(id);
    card.appendChild(cargos);
    card.appendChild(status);
    card.appendChild(acoes);

    containerEquipe.appendChild(card);
  });
}

// CONFIGURAR VISIBILIDADE

function configurarVisibilidadeEquipe() {
  if (!secaoEquipe) return;

  secaoEquipe.hidden = false;
}

// FORMULÁRIO DE EQUIPE

function configurarFormularioEquipe() {
  if (!formularioEquipe) return;

  formularioEquipe.addEventListener("submit", async evento => {
    evento.preventDefault();

    if (enviandoFormulario) return;

    const discordId = campoDiscordId?.value.trim() || "";
    const username = campoUsername?.value.trim() || "";
    const roleKey = campoCargo?.value || "";

    if (!/^\d{17,20}$/.test(discordId)) {
      alert("Informe um ID Discord válido.");
      return;
    }

    if (username.length > 100) {
      alert("O nome de usuário deve ter no máximo 100 caracteres.");
      return;
    }

    if (!roleKey) {
      alert("Selecione um cargo.");
      return;
    }

    enviandoFormulario = true;

    const botaoEnviar = formularioEquipe.querySelector(
      'button[type="submit"]'
    );

    if (botaoEnviar) {
      botaoEnviar.disabled = true;
      botaoEnviar.textContent = "Adicionando...";
    }

    try {
      await executarAcaoEquipe(
        "POST",
        {
          discord_id: discordId,
          username: username || null,
          role_key: roleKey
        },
        "Adicionando integrante..."
      );

      formularioEquipe.reset();

    } catch (erro) {
      console.error("Erro ao adicionar integrante:", erro);

    } finally {
      enviandoFormulario = false;

      if (botaoEnviar) {
        botaoEnviar.disabled = false;
        botaoEnviar.textContent = "Adicionar integrante";
      }
    }
  });
}

// ATUALIZAR LISTA

function configurarAtualizacaoEquipe() {
  if (!botaoAtualizarEquipe) return;

  botaoAtualizarEquipe.addEventListener("click", carregarEquipe);
}

// INVALIDAR DADOS DA EQUIPE

function invalidarEquipe() {
  if (containerEquipe) {
    containerEquipe.innerHTML = "";
  }

  if (formularioEquipe) {
    formularioEquipe.reset();
  }
}

// INICIALIZAÇÃO

configurarVisibilidadeEquipe();
configurarFormularioEquipe();
configurarAtualizacaoEquipe();
carregarEquipe();


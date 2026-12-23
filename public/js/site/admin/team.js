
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

  // CONSULTAR EQUIPE

  async function carregarEquipe(forcar = false) {
    if (!possuiPermissao("team.manage")) return;

    if (carregandoEquipe && !forcar) return;

    if (controladorConsulta) {
      controladorConsulta.abort();
      controladorConsulta = null;
    }

    carregandoEquipe = true;

    const consultaAtual = ++versaoConsultaEquipe;
    const sessaoAtual = obterVersaoSessao();

    const controlador = new AbortController();
    controladorConsulta = controlador;

    const timeoutId = setTimeout(() => {
      controlador.abort();
    }, 10000);

    atualizarStatus(teamStatus, "Carregando equipe...");

    if (refreshTeam) {
      refreshTeam.disabled = true;
    }

    try {
      const response = await fetch("/api/team", {
        method: "GET",
        credentials: "same-origin",
        cache: "no-store",
        signal: controlador.signal
      });

      if (
        consultaAtual !== versaoConsultaEquipe ||
        sessaoAtual !== obterVersaoSessao()
      ) {
        return;
      }

      if (response.status === 401) {
        aoExpirarSessao();
        return;
      }

      const dados = await lerRespostaJson(response);

      if (
        consultaAtual !== versaoConsultaEquipe ||
        sessaoAtual !== obterVersaoSessao() ||
        !possuiPermissao("team.manage")
      ) {
        return;
      }

      if (!dados) {
        throw new Error(
          "O servidor retornou uma resposta inválida."
        );
      }

      if (!response.ok || dados.sucesso !== true) {
        throw new Error(
          dados.erro || "Não foi possível consultar a equipe."
        );
      }

      if (
        !Array.isArray(dados.equipe) ||
        !dados.equipe.every(validarIntegrante)
      ) {
        throw new Error(
          "Os dados da equipe estão em formato inválido."
        );
      }

      renderizarEquipe(dados.equipe);

      atualizarStatus(
        teamStatus,
        `${dados.equipe.length} integrante(s) cadastrado(s).`
      );

    } catch (erro) {
      if (
        consultaAtual !== versaoConsultaEquipe ||
        sessaoAtual !== obterVersaoSessao()
      ) {
        return;
      }

      console.error("Erro ao carregar equipe:", erro);

      const mensagem = erro.name === "AbortError"
        ? "A consulta demorou demais ou foi cancelada. Tente novamente."
        : erro.message || "Erro ao carregar a equipe.";

      atualizarStatus(teamStatus, mensagem);

      if (teamMembers) {
        teamMembers.replaceChildren();
      }

    } finally {
      clearTimeout(timeoutId);

      if (consultaAtual === versaoConsultaEquipe) {
        carregandoEquipe = false;
        controladorConsulta = null;

        if (refreshTeam) {
          refreshTeam.disabled = false;
        }
      }
    }
  }

  // RENDERIZAR EQUIPE

  function renderizarEquipe(integrantes) {
    if (!teamMembers) return;

    teamMembers.replaceChildren();

    if (!integrantes.length) {
      teamMembers.appendChild(
        criarElemento(
          "p",
          "",
          "Nenhum integrante cadastrado."
        )
      );
      return;
    }

    const podeAdministrar = podeGerenciarCargos();

    integrantes.forEach(integrante => {
      const card = criarElemento(
        "article",
        "admin-member-card"
      );

      const nome = criarElemento(
        "h4",
        "",
        integrante.nome || "Usuário Discord"
      );

      const id = criarElemento(
        "p",
        "",
        `ID Discord: ${integrante.id}`
      );

      const nomesCargos = integrante.cargos
        .map(obterNomeCargo)
        .filter(Boolean);

      const cargos = criarElemento(
        "p",
        "",
        nomesCargos.length
          ? `Cargos: ${nomesCargos.join(", ")}`
          : "Cargos: nenhum"
      );

      const status = criarElemento(
        "span",
        "admin-status",
        integrante.ativo ? "Ativo" : "Inativo"
      );

      card.append(nome, id, cargos, status);

      // AÇÕES EXCLUSIVAS DA FUNDAÇÃO

      if (podeAdministrar) {
        const protegido = possuiCargoProtegido(integrante);

        const acoes = criarElemento(
          "div",
          "admin-member-actions"
        );

        // REMOVER CARGO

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

        // ATIVAR OU DESATIVAR

        const botaoStatus = criarBotaoAcao(
          integrante.ativo
            ? "Desativar integrante"
            : "Ativar integrante",
          async () => {
            const novoStatus = !integrante.ativo;

            const confirmado = confirm(
              novoStatus
                ? `Deseja reativar ${integrante.nome}?`
                : `Deseja desativar ${integrante.nome}?`
            );

            if (!confirmado) return;

            await executarAcaoEquipe(
              "PATCH",
              {
                discord_id: integrante.id,
                active: novoStatus
              },
              novoStatus
                ? "Ativando integrante..."
                : "Desativando integrante..."
            );
          }
        );

        botaoStatus.disabled =
          protegido && integrante.ativo;

        if (protegido && integrante.ativo) {
          botaoStatus.title =
            "Integrantes com cargos protegidos não podem ser desativados.";
        } else if (protegido && !integrante.ativo) {
          botaoStatus.title =
            "Você pode reativar este integrante.";
        }

        acoes.appendChild(botaoStatus);

        // REMOVER DA EQUIPE
        // Desativa a conta e preserva os cargos.

        const botaoRemover = criarBotaoAcao(
          "Remover da equipe",
          async () => {
            const confirmado = confirm(
              `Deseja realmente remover ${integrante.nome} da equipe?\n\nA conta será desativada e os cargos serão preservados.`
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

        botaoRemover.disabled =
          protegido || !integrante.ativo;

        if (protegido) {
          botaoRemover.title =
            "Integrantes com cargos protegidos não podem ser removidos.";
        }

        acoes.appendChild(botaoRemover);

        // EXCLUIR DEFINITIVAMENTE
        // Apaga cadastro, cargos e sessões.

        const botaoExcluir = criarBotaoAcao(
          "Excluir definitivamente",
          async () => {
            const primeiraConfirmacao = confirm(
              `ATENÇÃO!\n\nDeseja excluir definitivamente ${integrante.nome}?\n\nO cadastro, todos os cargos e as sessões de acesso serão apagados. Essa ação não poderá ser desfeita.`
            );

            if (!primeiraConfirmacao) return;

            const segundaConfirmacao = confirm(
              `Confirme novamente: excluir permanentemente ${integrante.nome}?`
            );

            if (!segundaConfirmacao) return;

            await executarAcaoEquipe(
              "DELETE",
              {
                discord_id: integrante.id,
                permanent: true
              },
              "Excluindo integrante definitivamente..."
            );
          }
        );

        botaoExcluir.disabled = protegido;

        if (protegido) {
          botaoExcluir.title =
            "Integrantes com cargos protegidos não podem ser excluídos.";
        }

        acoes.appendChild(botaoExcluir);

        card.appendChild(acoes);
      }

      teamMembers.appendChild(card);
    });
  }

  // CONFIGURAR VISIBILIDADE

  function configurarEquipe() {
    if (!teamPanel) return;

    const podeListar = possuiPermissao("team.manage");

    const possuiPermissaoAtribuir =
      possuiPermissao("roles.assign");

    const podeAtribuir = podeGerenciarCargos();

    if (teamListPanel) {
      teamListPanel.hidden = !podeListar;
    }

    if (teamFormPanel) {
      teamFormPanel.hidden = !podeAtribuir;
    }

    teamPanel.hidden =
      !podeListar && !possuiPermissaoAtribuir;

    if (podeListar) {
      carregarEquipe();
      return;
    }

    if (podeAtribuir) {
      atualizarStatus(
        teamStatus,
        "Você possui autorização para gerenciar cargos."
      );
      return;
    }

    if (possuiPermissaoAtribuir) {
      atualizarStatus(
        teamStatus,
        "A atribuição de cargos é exclusiva da Fundadora."
      );
    }
  }

  // ENVIAR FORMULÁRIO

  if (teamForm) {
    teamForm.addEventListener("submit", async evento => {
      evento.preventDefault();

      if (enviandoFormulario) return;

      if (!podeGerenciarCargos()) {
        atualizarStatus(
          teamFormStatus,
          "Somente a Fundadora autorizada pode atribuir cargos."
        );
        return;
      }

      if (
        !teamDiscordId ||
        !teamUsername ||
        !teamRole ||
        !addTeamMember ||
        !teamFormStatus
      ) {
        console.error(
          "Elementos do formulário da equipe não encontrados."
        );
        return;
      }

      const discordId = teamDiscordId.value.trim();
      const username = teamUsername.value.trim();
      const roleKey = teamRole.value;

      if (!/^\d{17,20}$/.test(discordId)) {
        teamFormStatus.textContent =
          "Informe um ID Discord válido.";
        return;
      }

      if (username.length > 100) {
        teamFormStatus.textContent =
          "O nome de usuário deve ter no máximo 100 caracteres.";
        return;
      }

      if (!roleKey) {
        teamFormStatus.textContent =
          "Selecione um cargo.";
        return;
      }

      const sessaoAtual = obterVersaoSessao();
      const operacaoAtual = ++versaoFormulario;

      enviandoFormulario = true;
      addTeamMember.disabled = true;

      teamFormStatus.textContent = "Salvando integrante...";

      try {
        const response = await fetch("/api/team", {
          method: "POST",
          credentials: "same-origin",
          cache: "no-store",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            discord_id: discordId,
            username,
            role_key: roleKey
          }),
          signal: AbortSignal.timeout(10000)
        });

        if (
          sessaoAtual !== obterVersaoSessao() ||
          operacaoAtual !== versaoFormulario
        ) {
          return;
        }

        if (response.status === 401) {
          aoExpirarSessao();
          return;
        }

        const dados = await lerRespostaJson(response);

        if (
          sessaoAtual !== obterVersaoSessao() ||
          operacaoAtual !== versaoFormulario
        ) {
          return;
        }

        if (!dados) {
          throw new Error(
            "O servidor retornou uma resposta inválida."
          );
        }

        if (!response.ok || dados.sucesso !== true) {
          throw new Error(
            dados.erro || "Não foi possível salvar."
          );
        }

        teamFormStatus.textContent =
          dados.mensagem || "Operação concluída!";

        teamForm.reset();

        if (possuiPermissao("team.manage")) {
          await carregarEquipe(true);
        }

      } catch (erro) {
        if (
          sessaoAtual !== obterVersaoSessao() ||
          operacaoAtual !== versaoFormulario
        ) {
          return;
        }

        console.error(
          "Erro ao cadastrar integrante:",
          erro
        );

        teamFormStatus.textContent =
          erro.name === "TimeoutError" ||
          erro.name === "AbortError"
            ? "A operação demorou demais. Verifique se foi concluída antes de tentar novamente."
            : erro.message || "Erro ao salvar integrante.";

      } finally {
        if (operacaoAtual === versaoFormulario) {
          enviandoFormulario = false;

          if (addTeamMember) {
            addTeamMember.disabled = false;
          }
        }
      }
    });
  }

  // ATUALIZAR LISTA MANUALMENTE

  if (refreshTeam) {
    refreshTeam.addEventListener("click", () => {
      carregarEquipe(true);
    });
  }

  // INVALIDAR DADOS DA SESSÃO

  function invalidarEquipe() {
    versaoConsultaEquipe++;
    versaoFormulario++;

    if (controladorConsulta) {
      controladorConsulta.abort();
      controladorConsulta = null;
    }

    carregandoEquipe = false;
    enviandoFormulario = false;
    executandoAcao = false;

    if (teamMembers) {
      teamMembers.replaceChildren();
    }

    if (teamPanel) {
      teamPanel.hidden = true;
    }

    if (teamForm) {
      teamForm.reset();
    }

    if (teamFormStatus) {
      teamFormStatus.textContent = "";
    }

    if (teamStatus) {
      teamStatus.textContent = "";
    }

    if (refreshTeam) {
      refreshTeam.disabled = false;
    }

    if (addTeamMember) {
      addTeamMember.disabled = false;
    }
  }

  return {
    configurar: configurarEquipe,
    invalidar: invalidarEquipe,
    carregar: carregarEquipe
  };
}


// YUMISITE — GERENCIAMENTO DAS CONFIGURAÇÕES DO SITE

const ROTA = "/api/admin/site-settings";

export function inicializarConfiguracoes({
  elementos,
  possuiPermissao,
  aoExpirarSessao
}) {
  let autorizado = false;
  let carregando = false;
  let salvando = false;

  const {
    settingsPanel,
    settingsStatus,
    heroTitle,
    heroDescription,
    aboutTitle,
    aboutDescription,
    saveSettings
  } = elementos;

  function informar(mensagem) {
    if (settingsStatus) {
      settingsStatus.textContent = mensagem;
    }
  }

  function bloquearFormulario(bloqueado) {
    [
      heroTitle,
      heroDescription,
      aboutTitle,
      aboutDescription,
      saveSettings
    ].forEach(elemento => {
      if (elemento) {
        elemento.disabled = bloqueado;
      }
    });
  }

  function obterCampos() {
    return {
      hero_title: heroTitle?.value || "",
      hero_description: heroDescription?.value || "",
      about_title: aboutTitle?.value || "",
      about_description: aboutDescription?.value || ""
    };
  }

  function preencherCampos(configuracoes) {
    heroTitle.value = configuracoes.hero_title || "";
    heroDescription.value = configuracoes.hero_description || "";
    aboutTitle.value = configuracoes.about_title || "";
    aboutDescription.value = configuracoes.about_description || "";
  }

  async function lerResposta(resposta) {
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

  function tratarErroAutorizacao(status) {
    if (status === 401) {
      informar("Sua sessão expirou. Entre novamente.");
      bloquearFormulario(true);
      autorizado = false;

      aoExpirarSessao?.();
      return true;
    }

    if (status === 403) {
      informar("Você não possui permissão para editar as configurações.");
      bloquearFormulario(true);
      autorizado = false;
      return true;
    }

    return false;
  }

  async function carregar() {
    if (
      carregando ||
      !autorizado ||
      !possuiPermissao("site.settings")
    ) {
      return;
    }

    carregando = true;
    bloquearFormulario(true);
    informar("Carregando configurações...");

    try {
      const resposta = await fetch(ROTA, {
        method: "GET",
        credentials: "same-origin",
        cache: "no-store",
        signal: AbortSignal.timeout(10000)
      });

      const dados = await lerResposta(resposta);

      if (tratarErroAutorizacao(resposta.status)) {
        return;
      }

      if (!resposta.ok || dados?.sucesso !== true) {
        throw new Error(
          dados?.erro || "Não foi possível carregar as configurações."
        );
      }

      preencherCampos(dados.configuracoes || {});
      informar("Configurações carregadas.");

    } catch (erro) {
      console.error("Erro ao carregar configurações:", erro);

      informar(
        erro?.name === "TimeoutError" ||
        erro?.name === "AbortError"
          ? "A solicitação demorou demais. Tente novamente."
          : erro.message || "Erro ao carregar as configurações."
      );

    } finally {
      carregando = false;

      if (
        autorizado &&
        possuiPermissao("site.settings")
      ) {
        bloquearFormulario(false);
      }
    }
  }

  async function salvar() {
    if (
      salvando ||
      !autorizado ||
      !possuiPermissao("site.settings")
    ) {
      return;
    }

    salvando = true;
    bloquearFormulario(true);
    informar("Salvando configurações...");

    try {
      const resposta = await fetch(ROTA, {
        method: "PUT",
        credentials: "same-origin",
        cache: "no-store",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          configuracoes: obterCampos()
        }),
        signal: AbortSignal.timeout(10000)
      });

      const dados = await lerResposta(resposta);

      if (tratarErroAutorizacao(resposta.status)) {
        return;
      }

      if (!resposta.ok || dados?.sucesso !== true) {
        throw new Error(
          dados?.erro || "Não foi possível salvar as configurações."
        );
      }

      informar("Configurações salvas com sucesso.");

    } catch (erro) {
      console.error("Erro ao salvar configurações:", erro);

      informar(
        erro?.name === "TimeoutError" ||
        erro?.name === "AbortError"
          ? "A solicitação demorou demais. Verifique se as alterações foram salvas."
          : erro.message || "Erro ao salvar as configurações."
      );

    } finally {
      salvando = false;

      if (
        autorizado &&
        possuiPermissao("site.settings")
      ) {
        bloquearFormulario(false);
      }
    }
  }

  if (saveSettings) {
    saveSettings.addEventListener("click", salvar);
  }

  function configurar() {
    autorizado = possuiPermissao("site.settings");

    if (settingsPanel) {
      settingsPanel.hidden = !autorizado;
    }

    if (!autorizado) {
      bloquearFormulario(true);
      informar("Você não possui permissão para acessar esta área.");
      return;
    }

    carregar();
  }

  function invalidar() {
    autorizado = false;
    bloquearFormulario(true);

    if (settingsPanel) {
      settingsPanel.hidden = true;
    }
  }

  return {
    configurar,
    invalidar,
    carregar
  };
}

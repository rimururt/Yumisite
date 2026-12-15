// =====================================
// YUMI SITE — CONFIGURAÇÕES E APARÊNCIA
// =====================================

// =====================================
// FUNÇÕES AUXILIARES
// =====================================

window.valorCampo = function (id, padrao = "") {
  return document.getElementById(id)?.value ?? padrao;
};

window.validarCor = function (cor, padrao) {
  return /^#[0-9a-fA-F]{6}$/.test(cor)
    ? cor
    : padrao;
};

// =====================================
// CARREGAR CONFIGURAÇÕES
// =====================================

window.carregarConfiguracoes = async function () {
  try {
    const dados = await window.requisicao(
      "/api/admin/configuracoes"
    );

    const aparencia = dados.aparencia || {};

    const preencher = (id, valor) => {
      const campo = document.getElementById(id);
      if (campo) campo.value = valor;
    };

    const marcar = (id, valor) => {
      const campo = document.getElementById(id);
      if (campo) campo.checked = Boolean(valor);
    };

    preencher("nomeProjeto", dados.nome || "");
    preencher("descricao", dados.descricao || "");
    preencher("convite", dados.discord || "");

    marcar("manutencao", dados.manutencao);

    preencher("tema", aparencia.tema || "rosa");

    preencher(
      "primaryColor",
      window.validarCor(
        aparencia.corPrincipal || "",
        "#f2a7c6"
      )
    );

    preencher(
      "secondaryColor",
      window.validarCor(
        aparencia.corSecundaria || "",
        "#c9a7eb"
      )
    );

    preencher("logo", aparencia.logo || "");
    preencher("favicon", aparencia.favicon || "");
    preencher("banner", aparencia.banner || "");

    marcar(
      "animacoes",
      aparencia.animacoes !== false
    );

    window.atualizarPrevia();

  } catch (erro) {
    console.error("Erro ao carregar configurações:", erro);

    window.mostrarAviso(
      "Não foi possível carregar as configurações: " + erro.message,
      "erro"
    );
  }
};

// =====================================
// SALVAR CONFIGURAÇÕES
// =====================================

window.salvarConfiguracoes = async function () {
  const botao = document.getElementById(
    "botaoSalvarConfiguracoes"
  );

  if (botao?.disabled) return;

  if (botao) {
    botao.disabled = true;
    botao.textContent = "Salvando...";
  }

  try {
    const dados = {
      nome: window.valorCampo("nomeProjeto").trim(),

      descricao: window.valorCampo("descricao").trim(),

      discord: window.valorCampo("convite").trim(),

      manutencao:
        document.getElementById("manutencao")?.checked || false,

      aparencia: {
        tema: window.valorCampo("tema", "rosa"),

        corPrincipal: window.validarCor(
          window.valorCampo("primaryColor"),
          "#f2a7c6"
        ),

        corSecundaria: window.validarCor(
          window.valorCampo("secondaryColor"),
          "#c9a7eb"
        ),

        logo: window.valorCampo("logo").trim(),

        favicon: window.valorCampo("favicon").trim(),

        banner: window.valorCampo("banner").trim(),

        animacoes:
          document.getElementById("animacoes")?.checked !== false
      }
    };

    await window.requisicao(
      "/api/admin/configuracoes",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify(dados)
      }
    );

    window.mostrarAviso(
      "Configurações salvas com sucesso! 🌸"
    );

    window.atualizarPrevia();

  } catch (erro) {
    console.error("Erro ao salvar configurações:", erro);

    window.mostrarAviso(
      "Erro ao salvar: " + erro.message,
      "erro"
    );

  } finally {
    if (botao) {
      botao.disabled = false;
      botao.textContent = "Salvar configurações";
    }
  }
};

// =====================================
// ATUALIZAR PRÉVIA
// =====================================

window.atualizarPrevia = function () {
  const nome =
    window.valorCampo("nomeProjeto") || "Yumi";

  const descricao =
    window.valorCampo("descricao") ||
    "Sua assistente para Discord.";

  const corPrincipal = window.validarCor(
    window.valorCampo("primaryColor"),
    "#f2a7c6"
  );

  const corSecundaria = window.validarCor(
    window.valorCampo("secondaryColor"),
    "#c9a7eb"
  );

  const logo = window.valorCampo("logo").trim();
  const banner = window.valorCampo("banner").trim();

  const animacoes =
    document.getElementById("animacoes")?.checked !== false;

  const site = document.getElementById("previewSite");

  const nomeTopo = document.getElementById("previewNomeTopo");
  const nomePreview = document.getElementById("previewNome");

  const descricaoPreview =
    document.getElementById("previewDescricao");

  const imagemLogo = document.getElementById("previewLogo");

  const logoFallback =
    document.getElementById("previewLogoFallback");

  const imagemBanner =
    document.getElementById("previewBanner");

  if (site) {
    site.style.setProperty("--rosa", corPrincipal);
    site.style.setProperty("--lilas", corSecundaria);

    site.style.setProperty(
      "--preview-primary",
      corPrincipal
    );

    site.style.setProperty(
      "--preview-secondary",
      corSecundaria
    );

    site.style.animation = animacoes ? "" : "none";
  }

  if (nomeTopo) nomeTopo.textContent = nome;
  if (nomePreview) nomePreview.textContent = nome;

  if (descricaoPreview) {
    descricaoPreview.textContent = descricao;
  }

  // LOGO
  if (imagemLogo) {
    imagemLogo.onerror = () => {
      imagemLogo.classList.add("oculto");
      logoFallback?.classList.remove("oculto");
    };

    if (logo) {
      imagemLogo.src = logo;
      imagemLogo.classList.remove("oculto");
      logoFallback?.classList.add("oculto");
    } else {
      imagemLogo.removeAttribute("src");
      imagemLogo.classList.add("oculto");
      logoFallback?.classList.remove("oculto");
    }
  }

  // BANNER
  if (imagemBanner) {
    imagemBanner.onerror = () => {
      imagemBanner.classList.add("oculto");
    };

    if (banner) {
      imagemBanner.src = banner;
      imagemBanner.classList.remove("oculto");
    } else {
      imagemBanner.removeAttribute("src");
      imagemBanner.classList.add("oculto");
    }
  }
};

// =====================================
// EVENTOS DA PRÉVIA
// =====================================

[
  "nomeProjeto",
  "descricao",
  "primaryColor",
  "secondaryColor",
  "logo",
  "banner",
  "animacoes"
].forEach(id => {
  const campo = document.getElementById(id);

  if (campo) {
    campo.addEventListener(
      "input",
      window.atualizarPrevia
    );

    campo.addEventListener(
      "change",
      window.atualizarPrevia
    );
  }
});
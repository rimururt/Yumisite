// =====================================
// YUMI SITE — CONFIGURAÇÕES E APARÊNCIA
// =====================================

// =====================================
// CARREGAR CONFIGURAÇÕES
// =====================================

window.carregarConfiguracoes = async function () {
  try {
    const dados = await window.requisicao(
      "/api/admin/configuracoes"
    );

    const aparencia = dados.aparencia || {};

    document.getElementById("nomeProjeto").value =
      dados.nome || "";

    document.getElementById("descricao").value =
      dados.descricao || "";

    document.getElementById("convite").value =
      dados.discord || "";

    document.getElementById("manutencao").checked =
      Boolean(dados.manutencao);

    document.getElementById("tema").value =
      aparencia.tema || "rosa";

    document.getElementById("primaryColor").value =
      aparencia.corPrincipal || "#f2a7c6";

    document.getElementById("secondaryColor").value =
      aparencia.corSecundaria || "#c9a7eb";

    document.getElementById("logo").value =
      aparencia.logo || "";

    document.getElementById("favicon").value =
      aparencia.favicon || "";

    document.getElementById("banner").value =
      aparencia.banner || "";

    document.getElementById("animacoes").checked =
      aparencia.animacoes !== false;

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
  const botao = document.getElementById("botaoSalvarConfiguracoes");

  if (botao) {
    botao.disabled = true;
    botao.textContent = "Salvando...";
  }

  const dados = {
    nome: document.getElementById("nomeProjeto").value.trim(),

    descricao: document.getElementById("descricao").value.trim(),

    discord: document.getElementById("convite").value.trim(),

    manutencao: document.getElementById("manutencao").checked,

    aparencia: {
      tema: document.getElementById("tema").value,

      corPrincipal:
        document.getElementById("primaryColor").value,

      corSecundaria:
        document.getElementById("secondaryColor").value,

      logo: document.getElementById("logo").value.trim(),

      favicon: document.getElementById("favicon").value.trim(),

      banner: document.getElementById("banner").value.trim(),

      animacoes:
        document.getElementById("animacoes").checked
    }
  };

  try {
    await window.requisicao("/api/admin/configuracoes", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify(dados)
    });

    window.mostrarAviso("Configurações salvas com sucesso! 🌸");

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
    document.getElementById("nomeProjeto")?.value || "Yumi";

  const descricao =
    document.getElementById("descricao")?.value ||
    "Sua assistente para Discord.";

  const corPrincipal =
    document.getElementById("primaryColor")?.value || "#f2a7c6";

  const corSecundaria =
    document.getElementById("secondaryColor")?.value || "#c9a7eb";

  const logo =
    document.getElementById("logo")?.value.trim() || "";

  const banner =
    document.getElementById("banner")?.value.trim() || "";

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

    site.style.setProperty("--preview-primary", corPrincipal);
    site.style.setProperty("--preview-secondary", corSecundaria);

    site.style.animation = animacoes
      ? ""
      : "none";
  }

  if (nomeTopo) nomeTopo.textContent = nome;
  if (nomePreview) nomePreview.textContent = nome;

  if (descricaoPreview) {
    descricaoPreview.textContent = descricao;
  }

  if (imagemLogo) {
    if (logo) {
      imagemLogo.src = logo;
      imagemLogo.classList.remove("oculto");

      if (logoFallback) {
        logoFallback.classList.add("oculto");
      }

      imagemLogo.onerror = () => {
        imagemLogo.classList.add("oculto");

        if (logoFallback) {
          logoFallback.classList.remove("oculto");
        }
      };
    } else {
      imagemLogo.removeAttribute("src");
      imagemLogo.classList.add("oculto");

      if (logoFallback) {
        logoFallback.classList.remove("oculto");
      }
    }
  }

  if (imagemBanner) {
    if (banner) {
      imagemBanner.src = banner;
      imagemBanner.classList.remove("oculto");

      imagemBanner.onerror = () => {
        imagemBanner.classList.add("oculto");
      };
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
    campo.addEventListener("input", window.atualizarPrevia);
    campo.addEventListener("change", window.atualizarPrevia);
  }
});
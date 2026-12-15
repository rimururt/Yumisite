// =====================================
// YUMISITE — CONFIGURAÇÕES E APARÊNCIA
// =====================================

import { requisicao, mostrarAviso } from "./api.js";

export async function carregarConfiguracoes() {
  try {
    const dados = await requisicao("/api/admin/configuracoes");
    const config = dados.configuracoes || {};

    document.getElementById("nomeProjeto").value = config.nome || "";
    document.getElementById("descricao").value = config.descricao || "";
    document.getElementById("convite").value = config.discord || "";
    document.getElementById("manutencao").checked = !!config.manutencao;

    const aparencia = config.aparencia || {};

    document.getElementById("tema").value = aparencia.tema || "sakura";

    document.getElementById("primaryColor").value =
      aparencia.corPrincipal || "#d66b9e";

    document.getElementById("secondaryColor").value =
      aparencia.corSecundaria || "#a98bd4";

    document.getElementById("logo").value = aparencia.logo || "";
    document.getElementById("favicon").value = aparencia.favicon || "";
    document.getElementById("banner").value = aparencia.banner || "";
    document.getElementById("animacoes").checked =
      aparencia.animacoes !== false;

    atualizarPrevia();

  } catch (erro) {
    mostrarAviso(
      "Erro ao carregar configurações: " + erro.message,
      "erro"
    );
  }
}

export async function salvarConfiguracoes() {
  const botao = document.getElementById("botaoSalvarConfiguracoes");

  if (botao?.disabled) return;

  const textoOriginal = botao?.textContent || "Salvar configurações";

  if (botao) {
    botao.disabled = true;
    botao.textContent = "Salvando...";
  }

  try {
    const configuracoes = {
      nome: document.getElementById("nomeProjeto").value.trim(),
      descricao: document.getElementById("descricao").value.trim(),
      discord: document.getElementById("convite").value.trim(),
      manutencao: document.getElementById("manutencao").checked,

      aparencia: {
        tema: document.getElementById("tema").value,
        corPrincipal: document.getElementById("primaryColor").value,
        corSecundaria: document.getElementById("secondaryColor").value,
        logo: document.getElementById("logo").value.trim(),
        favicon: document.getElementById("favicon").value.trim(),
        banner: document.getElementById("banner").value.trim(),
        animacoes: document.getElementById("animacoes").checked
      }
    };

    const resposta = await requisicao("/api/admin/configuracoes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(configuracoes)
    });

    mostrarAviso(
      resposta.mensagem || "Configurações salvas com sucesso! 🌸"
    );

  } catch (erro) {
    mostrarAviso("Erro ao salvar: " + erro.message, "erro");

  } finally {
    if (botao) {
      botao.disabled = false;
      botao.textContent = textoOriginal;
    }
  }
}

export function atualizarPrevia() {
  const nome =
    document.getElementById("nomeProjeto").value.trim() || "Yumi";

  const descricao =
    document.getElementById("descricao").value.trim() ||
    "Sua companheira multifuncional para Discord. Jogos, economia, diversão e muito mais!";

  const corPrincipal = document.getElementById("primaryColor").value;
  const corSecundaria = document.getElementById("secondaryColor").value;
  const logo = document.getElementById("logo").value.trim();
  const banner = document.getElementById("banner").value.trim();
  const animacoes = document.getElementById("animacoes").checked;

  const preview = document.getElementById("previewSite");
  if (!preview) return;

  preview.style.setProperty("--preview-principal", corPrincipal);
  preview.style.setProperty("--preview-secundaria", corSecundaria);

  document.getElementById("previewNomeTopo").textContent = nome;
  document.getElementById("previewNome").textContent =
    "Conheça a " + nome + "!";
  document.getElementById("previewDescricao").textContent = descricao;

  const imagemLogo = document.getElementById("previewLogo");
  const fallbackLogo = document.getElementById("previewLogoFallback");

  if (logo) {
    imagemLogo.src = logo;
    imagemLogo.style.display = "block";
    fallbackLogo.style.display = "none";
  } else {
    imagemLogo.style.display = "none";
    fallbackLogo.style.display = "grid";
  }

  const areaBanner = document.getElementById("previewBanner");

  if (banner) {
    areaBanner.style.backgroundImage =
      `url("${banner.replace(/["\\]/g, "")}")`;
  } else {
    areaBanner.style.backgroundImage =
      "linear-gradient(120deg,var(--preview-principal),var(--preview-secundaria))";
  }

  preview.classList.toggle("sem-animacoes", !animacoes);
}

export function inicializarConfiguracoes() {
  const campos = [
    "nomeProjeto",
    "descricao",
    "primaryColor",
    "secondaryColor",
    "logo",
    "banner",
    "animacoes"
  ];

  campos.forEach(id => {
    const campo = document.getElementById(id);
    if (!campo) return;

    campo.addEventListener("input", atualizarPrevia);
    campo.addEventListener("change", atualizarPrevia);
  });

}


// YUMISITE — INICIALIZAÇÃO, CONTEÚDO, RECURSOS E ESTATÍSTICAS

document.addEventListener("DOMContentLoaded", () => {
  console.log("YumiSite carregado com sucesso! 🌸");

  carregarConteudo();
  carregarRecursos();
  carregarEstatisticas();

  setInterval(carregarEstatisticas, 60000);
});

// CONTEÚDO EDITÁVEL

let carregandoConteudo = false;

async function carregarConteudo() {
  if (carregandoConteudo) return;

  const tituloPrincipal = document.querySelector(".hero h1");
  const descricaoPrincipal = document.querySelector(".hero > p");
  const tituloSobre = document.querySelector(".sobre h2");
  const descricaoSobre = document.querySelector(".sobre > p");

  if (
    !tituloPrincipal ||
    !descricaoPrincipal ||
    !tituloSobre ||
    !descricaoSobre
  ) {
    return;
  }

  carregandoConteudo = true;

  try {
    const resposta = await fetch("/api/site-content", {
      method: "GET",
      cache: "no-store",
      headers: {
        Accept: "application/json"
      }
    });

    const dados = await resposta.json();

    if (!resposta.ok || dados?.sucesso !== true) {
      throw new Error(dados?.erro || `Erro HTTP ${resposta.status}`);
    }

    const configuracoes = dados.configuracoes;

    if (
      !configuracoes ||
      typeof configuracoes !== "object" ||
      Array.isArray(configuracoes)
    ) {
      throw new Error("Configurações recebidas são inválidas.");
    }

    const campos = [
      { elemento: tituloPrincipal, valor: configuracoes.hero_title, limite: 120 },
      { elemento: descricaoPrincipal, valor: configuracoes.hero_description, limite: 500 },
      { elemento: tituloSobre, valor: configuracoes.about_title, limite: 120 },
      { elemento: descricaoSobre, valor: configuracoes.about_description, limite: 1000 }
    ];

    for (const campo of campos) {
      if (
        typeof campo.valor === "string" &&
        campo.valor.length <= campo.limite &&
        campo.valor.trim()
      ) {
        campo.elemento.textContent = campo.valor;
      }
    }

    console.log("🌸 Conteúdo atualizado.");

  } catch (erro) {
    console.error("Erro ao carregar conteúdo:", erro.message);

  } finally {
    carregandoConteudo = false;
  }
}

// RECURSOS EDITÁVEIS

let carregandoRecursos = false;

async function carregarRecursos() {
  if (carregandoRecursos) return;

  const lista = document.querySelector(".recursos-lista");

  if (!lista) return;

  carregandoRecursos = true;

  try {
    const resposta = await fetch("/api/site-resources", {
      method: "GET",
      cache: "no-store",
      headers: {
        Accept: "application/json"
      }
    });

    let dados;

    try {
      dados = await resposta.json();
    } catch {
      throw new Error("A API retornou uma resposta inválida.");
    }

    if (!resposta.ok || dados?.sucesso !== true) {
      throw new Error(
        dados?.erro || `Erro HTTP ${resposta.status}`
      );
    }

    if (
      !Array.isArray(dados.recursos) ||
      dados.recursos.length === 0
    ) {
      console.log("YumiSite: mantendo recursos padrão.");
      return;
    }

    if (dados.recursos.length > 30) {
      throw new Error("Quantidade de recursos inválida.");
    }

    const fragmento = document.createDocumentFragment();

    for (const recurso of dados.recursos) {
      if (
        !recurso ||
        typeof recurso !== "object" ||
        typeof recurso.title !== "string" ||
        typeof recurso.description !== "string" ||
        recurso.title.length > 80 ||
        recurso.description.length > 300 ||
        !recurso.title.trim() ||
        !recurso.description.trim()
      ) {
        throw new Error("Um recurso recebido é inválido.");
      }

      const cartao = document.createElement("article");
      cartao.className = "recurso-card";

      const titulo = document.createElement("h3");
      titulo.textContent = recurso.title;

      const descricao = document.createElement("p");
      descricao.textContent = recurso.description;

      cartao.append(titulo, descricao);
      fragmento.appendChild(cartao);
    }

    lista.replaceChildren(fragmento);

    console.log("🌸 Recursos atualizados com sucesso!");

  } catch (erro) {
    console.error(
      "YumiSite: não foi possível carregar os recursos:",
      erro.message
    );

  } finally {
    carregandoRecursos = false;
  }
}

// ESTATÍSTICAS

let carregandoEstatisticas = false;

async function carregarEstatisticas() {
  if (carregandoEstatisticas) return;

  const cartoes = document.querySelectorAll(
    "#estatisticas .estatistica-card strong"
  );

  if (cartoes.length !== 3) {
    console.error("Cartões de estatísticas não encontrados.");
    return;
  }

  carregandoEstatisticas = true;

  try {
    const resposta = await fetch("/api/stats", {
      method: "GET",
      cache: "no-store",
      headers: {
        Accept: "application/json"
      }
    });

    let dados;

    try {
      dados = await resposta.json();
    } catch {
      throw new Error("A API retornou uma resposta inválida.");
    }

    if (
      resposta.status === 503 &&
      dados?.mensagem?.includes("Aguardando")
    ) {
      cartoes.forEach(cartao => {
        cartao.textContent = "—";
      });

      return;
    }

    if (!resposta.ok) {
      throw new Error(
        dados?.erro || `Erro HTTP ${resposta.status}`
      );
    }

    if (
      dados?.sucesso !== true ||
      dados?.configurado !== true
    ) {
      throw new Error("Resposta de estatísticas incompleta.");
    }

    const valores = [
      dados.servidores,
      dados.membros,
      dados.comandos
    ];

    if (
      valores.some(
        valor =>
          !Number.isSafeInteger(valor) ||
          valor < 0
      )
    ) {
      throw new Error("A API retornou valores inválidos.");
    }

    cartoes.forEach((cartao, indice) => {
      cartao.textContent =
        valores[indice].toLocaleString("pt-BR");
    });

    console.log("🌸 Estatísticas atualizadas!");

  } catch (erro) {
    console.error(
      "Erro ao atualizar estatísticas:",
      erro.message
    );

  } finally {
    carregandoEstatisticas = false;
  }
}

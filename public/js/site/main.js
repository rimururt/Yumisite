
// YUMISITE — INICIALIZAÇÃO, CONTEÚDO E ESTATÍSTICAS

document.addEventListener("DOMContentLoaded", () => {
  console.log("YumiSite carregado com sucesso! 🌸");

  carregarConteudo();
  carregarEstatisticas();

  // Atualiza os números a cada 60 segundos.
  setInterval(carregarEstatisticas, 60000);
});

// CARREGAR CONTEÚDO EDITÁVEL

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
    console.error(
      "YumiSite: elementos do conteúdo principal não encontrados."
    );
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

    const configuracoes = dados.configuracoes;

    if (
      !configuracoes ||
      typeof configuracoes !== "object" ||
      Array.isArray(configuracoes)
    ) {
      throw new Error("Configurações recebidas são inválidas.");
    }

    const campos = [
      {
        elemento: tituloPrincipal,
        valor: configuracoes.hero_title,
        limite: 120
      },
      {
        elemento: descricaoPrincipal,
        valor: configuracoes.hero_description,
        limite: 500
      },
      {
        elemento: tituloSobre,
        valor: configuracoes.about_title,
        limite: 120
      },
      {
        elemento: descricaoSobre,
        valor: configuracoes.about_description,
        limite: 1000
      }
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

    console.log(
      "🌸 Conteúdo da página inicial atualizado."
    );

  } catch (erro) {
    console.error(
      "YumiSite: não foi possível carregar o conteúdo:",
      erro.message
    );

  } finally {
    carregandoConteudo = false;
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
    console.error(
      "YumiSite: cartões de estatísticas não encontrados."
    );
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

    // Aguardar as primeiras estatísticas.
    if (
      resposta.status === 503 &&
      dados?.mensagem?.includes("Aguardando")
    ) {
      cartoes.forEach(cartao => {
        cartao.textContent = "—";
      });

      console.info(
        "YumiSite: aguardando as primeiras estatísticas."
      );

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

    console.log(
      "🌸 Estatísticas atualizadas com sucesso!"
    );

  } catch (erro) {
    console.error(
      "YumiSite: não foi possível atualizar as estatísticas:",
      erro.message
    );

  } finally {
    carregandoEstatisticas = false;
  }
}

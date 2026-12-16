// YUMISITE — INICIALIZAÇÃO E ESTATÍSTICAS

document.addEventListener("DOMContentLoaded", () => {
  console.log("YumiSite carregado com sucesso! 🌸");

  carregarEstatisticas();

  // Atualiza os números a cada 60 segundos.
  setInterval(carregarEstatisticas, 60000);
});

let carregandoEstatisticas = false;

async function carregarEstatisticas() {
  if (carregandoEstatisticas) {
    return;
  }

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
      cache: "no-store"
    });

    if (!resposta.ok) {
      throw new Error(`Erro HTTP ${resposta.status}`);
    }

    const dados = await resposta.json();

    if (!dados.sucesso || !dados.configurado) {
      throw new Error("Estatísticas ainda não disponíveis.");
    }

    const valores = [
      dados.servidores,
      dados.membros,
      dados.comandos
    ];

    if (
      valores.some(
        valor =>
          !Number.isSafeInteger(Number(valor)) ||
          Number(valor) < 0
      )
    ) {
      throw new Error("A API retornou valores inválidos.");
    }

    cartoes.forEach((cartao, indice) => {
      cartao.textContent = Number(valores[indice])
        .toLocaleString("pt-BR");
    });

    console.log("🌸 Estatísticas atualizadas com sucesso!");

  } catch (erro) {
    console.error(
      "YumiSite: não foi possível atualizar as estatísticas:",
      erro.message
    );

  } finally {
    carregandoEstatisticas = false;
  }
}

// YUMISITE — INICIALIZAÇÃO E ESTATÍSTICAS

document.addEventListener("DOMContentLoaded", () => {
  console.log("YumiSite carregado com sucesso! 🌸");

  carregarEstatisticas();

  // Atualiza os números a cada 60 segundos.
  setInterval(carregarEstatisticas, 60000);
});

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

    // Aguardar as primeiras estatísticas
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
      cartao.textContent = valores[indice].toLocaleString("pt-BR");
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


 // YUMISITE — INICIALIZAÇÃO E ESTATÍSTICAS

document.addEventListener("DOMContentLoaded", () => {
  console.log("YumiSite carregado com sucesso! 🌸");

  carregarEstatisticas();

  // Atualiza os números a cada 60 segundos.
  setInterval(carregarEstatisticas, 60000);
});

async function carregarEstatisticas() {
  const cartoes = document.querySelectorAll(
    "#estatisticas .estatistica-card strong"
  );

  if (cartoes.length !== 3) {
    console.error("Cartões de estatísticas não encontrados.");
    return;
  }

  try {
    const resposta = await fetch("/api/stats", {
      method: "GET",
      cache: "no-store"
    });

    if (!resposta.ok) {
      throw new Error(`HTTP ${resposta.status}`);
    }

    const dados = await resposta.json();

    if (!dados.sucesso || !dados.configurado) {
      throw new Error("Estatísticas ainda não disponíveis.");
    }

    cartoes[0].textContent = Number(dados.servidores).toLocaleString("pt-BR");
    cartoes[1].textContent = Number(dados.membros).toLocaleString("pt-BR");
    cartoes[2].textContent = Number(dados.comandos).toLocaleString("pt-BR");

    console.log("🌸 Estatísticas atualizadas!", dados);

  } catch (erro) {
    console.error("Não foi possível carregar as estatísticas:", erro);
  }
}

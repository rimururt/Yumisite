
/* YUMISITE — CONTROLE ADMINISTRATIVO DA YUMIBOT */

const API = "/api/admin/bot-control";

const elementos = {
  acesso: document.getElementById("botAccessStatus"),
  status: document.getElementById("botStatus"),
  ligar: document.getElementById("botStart"),
  desligar: document.getElementById("botStop"),
  reiniciar: document.getElementById("botRestart"),
  historico: document.getElementById("botHistory"),
  historicoStatus: document.getElementById("botHistoryStatus"),
  historicoAtualizar: document.getElementById("botHistoryRefresh")
};

let operacaoEmAndamento = false;

function atualizarMensagem(elemento, mensagem) {
  if (elemento) {
    elemento.textContent = mensagem;
  }
}

function bloquearBotoes(bloquear) {
  [
    elementos.ligar,
    elementos.desligar,
    elementos.reiniciar
  ].forEach(botao => {
    if (botao) botao.disabled = bloquear;
  });
}

function atualizarBotoes(status) {
  if (elementos.ligar) {
    elementos.ligar.disabled = status === "running";
  }

  if (elementos.desligar) {
    elementos.desligar.disabled = status !== "running";
  }

  if (elementos.reiniciar) {
    elementos.reiniciar.disabled = status !== "running";
  }
}

function mostrarStatus(status) {
  const estados = {
    running: "🟢 Online — bot em execução",
    stopped: "🔴 Offline — bot desligado",
    starting: "🟡 Iniciando...",
    stopping: "🟡 Desligando...",
    restarting: "🔄 Reiniciando..."
  };

  atualizarMensagem(
    elementos.status,
    estados[status] || `Estado informado pela hospedagem: ${status || "desconhecido"}`
  );

  atualizarBotoes(status);
}

async function consultarHistorico() {
  if (!elementos.historico) return;

  atualizarMensagem(
    elementos.historicoStatus,
    "Carregando histórico..."
  );

  try {
    const resposta = await fetch(`${API}?historico=1`, {
      method: "GET",
      credentials: "same-origin",
      cache: "no-store"
    });

    const dados = await resposta.json();

    if (!resposta.ok || !dados.sucesso) {
      throw new Error(dados.erro || "Falha ao consultar histórico.");
    }

    elementos.historico.replaceChildren();

    const registros = dados.historico || [];

    if (registros.length === 0) {
      atualizarMensagem(
        elementos.historicoStatus,
        "Nenhuma ação registrada até o momento."
      );
      return;
    }

    registros.forEach(registro => {
      const card = document.createElement("article");
      card.className = "admin-card";

      const titulo = document.createElement("h3");

      const nomesAcoes = {
        start: "🟢 Bot ligado",
        stop: "🔴 Bot desligado",
        restart: "🔄 Bot reiniciado"
      };

      titulo.textContent =
        nomesAcoes[registro.action] || "Ação desconhecida";

      const usuario = document.createElement("p");
      usuario.textContent =
        `Responsável: ${registro.actor_username} (${registro.actor_id})`;

      const resultado = document.createElement("p");
      resultado.textContent =
        registro.status === "success"
          ? "Resultado: Concluído"
          : "Resultado: Erro";

      const detalhes = document.createElement("p");
      detalhes.textContent =
        `Detalhes: ${registro.details || "Nenhum detalhe informado."}`;

      const data = document.createElement("p");
      const dataConvertida = new Date(
        registro.created_at.replace(" ", "T") + "Z"
      );

      data.textContent = Number.isNaN(dataConvertida.getTime())
        ? `Data: ${registro.created_at}`
        : `Data: ${dataConvertida.toLocaleString("pt-BR", {
            dateStyle: "short",
            timeStyle: "medium"
          })}`;

      card.append(
        titulo,
        usuario,
        resultado,
        detalhes,
        data
      );

      elementos.historico.appendChild(card);
    });

    atualizarMensagem(
      elementos.historicoStatus,
      `${registros.length} registro(s) encontrado(s).`
    );

  } catch (erro) {
    console.error("Erro ao consultar histórico:", erro);

    atualizarMensagem(
      elementos.historicoStatus,
      "Não foi possível carregar o histórico."
    );
  }
}

async function consultarStatus() {
  try {
    const resposta = await fetch(API, {
      method: "GET",
      credentials: "same-origin",
      cache: "no-store"
    });

    const dados = await resposta.json();

    if (resposta.status === 401 || resposta.status === 403) {
      atualizarMensagem(
        elementos.acesso,
        "Acesso restrito aos fundadores autorizados."
      );

      atualizarMensagem(elementos.status, "Acesso não autorizado.");
      bloquearBotoes(true);
      return;
    }

    if (!resposta.ok || !dados.sucesso) {
      throw new Error(dados.erro || "Falha ao consultar o bot.");
    }

    const bots = dados.bots?.bots || [];

    const bot = bots.find(item =>
      item.id === "bot_dd98ca4e722c4706a940751493bbcd0b"
    );

    if (!bot) {
      throw new Error("YumiBot não encontrado na hospedagem.");
    }

    atualizarMensagem(
      elementos.acesso,
      "Acesso autorizado. Integração com a FadeHost ativa."
    );

    mostrarStatus(bot.status);

  } catch (erro) {
    console.error("Erro ao consultar YumiBot:", erro);

    atualizarMensagem(
      elementos.status,
      "Não foi possível consultar o estado do bot."
    );

    atualizarMensagem(
      elementos.acesso,
      "Falha na comunicação com a hospedagem."
    );

    bloquearBotoes(true);
  }
}

async function executarAcao(acao) {
  if (operacaoEmAndamento) return;

  const confirmacoes = {
    start: "Deseja realmente ligar a YumiBot?",
    stop: "Deseja realmente desligar a YumiBot?",
    restart: "Deseja realmente reiniciar a YumiBot?"
  };

  if (!confirm(confirmacoes[acao])) {
    return;
  }

  operacaoEmAndamento = true;
  bloquearBotoes(true);

  const mensagens = {
    start: "Enviando comando para ligar a YumiBot...",
    stop: "Enviando comando para desligar a YumiBot...",
    restart: "Enviando comando para reiniciar a YumiBot..."
  };

  atualizarMensagem(elementos.status, mensagens[acao]);

  try {
    const resposta = await fetch(API, {
      method: "POST",
      credentials: "same-origin",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ acao })
    });

    const dados = await resposta.json();

    if (!resposta.ok || !dados.sucesso) {
      throw new Error(
        dados.erro || "A hospedagem não confirmou a operação."
      );
    }

    atualizarMensagem(
      elementos.status,
      dados.mensagem || "Comando enviado. Verificando estado..."
    );

    atualizarMensagem(
      elementos.acesso,
      "Operação enviada à FadeHost."
    );

    await consultarHistorico();

    await new Promise(resolve => setTimeout(resolve, 2500));

    await consultarStatus();

  } catch (erro) {
    console.error("Erro ao controlar YumiBot:", erro);

    atualizarMensagem(
      elementos.status,
      `Falha na operação: ${erro.message}`
    );

    await consultarHistorico();

    bloquearBotoes(true);

  } finally {
    operacaoEmAndamento = false;
  }
}

function inicializarControleBot() {
  if (!elementos.status) {
    console.error("Página de controle da YumiBot não encontrada.");
    return;
  }

  elementos.ligar?.addEventListener("click", () => {
    executarAcao("start");
  });

  elementos.desligar?.addEventListener("click", () => {
    executarAcao("stop");
  });

  elementos.reiniciar?.addEventListener("click", () => {
    executarAcao("restart");
  });

  elementos.historicoAtualizar?.addEventListener(
    "click",
    consultarHistorico
  );

  bloquearBotoes(true);

  consultarStatus();
  consultarHistorico();

  setInterval(() => {
    if (!operacaoEmAndamento) {
      consultarStatus();
      consultarHistorico();
    }
  }, 30000);
}

document.addEventListener("DOMContentLoaded", inicializarControleBot);

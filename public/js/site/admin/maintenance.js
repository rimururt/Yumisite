
/* YUMISITE — CONTROLE DO MODO DE MANUTENÇÃO */

const API = "/api/admin/maintenance";

const elementos = {
  acesso: document.getElementById("maintenanceAccess"),
  status: document.getElementById("maintenanceStatus"),
  atualizado: document.getElementById("maintenanceUpdated"),
  mensagem: document.getElementById("maintenanceMessage"),
  ativar: document.getElementById("maintenanceEnable"),
  desativar: document.getElementById("maintenanceDisable"),
  atualizar: document.getElementById("maintenanceRefresh")
};

let podeControlar = false;
let operacaoEmAndamento = false;

function mostrar(elemento, mensagem) {
  if (elemento) {
    elemento.textContent = mensagem;
  }
}

function bloquearBotoes(bloquear) {
  if (elementos.ativar) {
    elementos.ativar.disabled =
      bloquear || !podeControlar;
  }

  if (elementos.desativar) {
    elementos.desativar.disabled =
      bloquear || !podeControlar;
  }

  if (elementos.atualizar) {
    elementos.atualizar.disabled = bloquear;
  }
}

function atualizarEstado(ativa) {
  mostrar(
    elementos.status,
    ativa
      ? "🔴 Manutenção ATIVA"
      : "🟢 Manutenção INATIVA"
  );

  if (elementos.ativar) {
    elementos.ativar.disabled =
      !podeControlar || ativa || operacaoEmAndamento;
  }

  if (elementos.desativar) {
    elementos.desativar.disabled =
      !podeControlar || !ativa || operacaoEmAndamento;
  }
}

function formatarData(data) {
  if (!data) return "Não disponível.";

  const convertida = new Date(
    data.includes("T") ? data : data.replace(" ", "T") + "Z"
  );

  if (Number.isNaN(convertida.getTime())) {
    return data;
  }

  return convertida.toLocaleString("pt-BR", {
    dateStyle: "short",
    timeStyle: "medium"
  });
}

async function consultarManutencao() {
  bloquearBotoes(true);

  mostrar(
    elementos.acesso,
    "Verificando autorização..."
  );

  mostrar(
    elementos.mensagem,
    "Consultando o servidor..."
  );

  try {
    const resposta = await fetch(API, {
      method: "GET",
      credentials: "same-origin",
      cache: "no-store"
    });

    const dados = await resposta.json();

    if (resposta.status === 401) {
      throw new Error(
        "Você precisa entrar com sua conta Discord no painel ADM."
      );
    }

    if (resposta.status === 403) {
      throw new Error(
        "Sua conta não possui um cargo autorizado para acessar esta página."
      );
    }

    if (!resposta.ok || !dados.sucesso) {
      throw new Error(
        dados.erro || "Não foi possível consultar a manutenção."
      );
    }

    const manutencao = dados.manutencao;

    podeControlar = dados.pode_controlar === true;

    mostrar(
      elementos.acesso,
      podeControlar
        ? "Acesso autorizado. Você pode controlar a manutenção."
        : "Acesso autorizado. Consulta disponível somente para leitura."
    );

    atualizarEstado(manutencao.ativa);

    mostrar(
      elementos.atualizado,
      manutencao.atualizado_por
        ? `Última alteração: ${manutencao.atualizado_por} — ${formatarData(manutencao.atualizado_em)}`
        : "Última alteração: ainda não registrada."
    );

    mostrar(
      elementos.mensagem,
      manutencao.mensagem || "Nenhuma mensagem configurada."
    );

  } catch (erro) {
    console.error("Erro ao consultar manutenção:", erro);

    podeControlar = false;

    mostrar(
      elementos.acesso,
      erro.message
    );

    mostrar(
      elementos.status,
      "Estado da manutenção indisponível."
    );

    mostrar(
      elementos.mensagem,
      "Não foi possível obter informações do servidor."
    );

    bloquearBotoes(true);
  }
}

async function alterarManutencao(ativa) {
  if (!podeControlar || operacaoEmAndamento) {
    return;
  }

  const confirmacao = ativa
    ? "Deseja realmente ativar o modo de manutenção do YumiSite?"
    : "Deseja realmente desativar o modo de manutenção do YumiSite?";

  if (!confirm(confirmacao)) {
    return;
  }

  operacaoEmAndamento = true;
  bloquearBotoes(true);

  mostrar(
    elementos.mensagem,
    ativa
      ? "Ativando o modo de manutenção..."
      : "Desativando o modo de manutenção..."
  );

  try {
    const resposta = await fetch(API, {
      method: "POST",
      credentials: "same-origin",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ ativa })
    });

    const dados = await resposta.json();

    if (!resposta.ok || !dados.sucesso) {
      throw new Error(
        dados.erro || "O servidor não confirmou a alteração."
      );
    }

    mostrar(
      elementos.mensagem,
      dados.mensagem || "Alteração realizada."
    );

    await consultarManutencao();

  } catch (erro) {
    console.error("Erro ao alterar manutenção:", erro);

    mostrar(
      elementos.mensagem,
      `Falha: ${erro.message}`
    );

  } finally {
    operacaoEmAndamento = false;
    bloquearBotoes(false);
    await consultarManutencao();
  }
}

function inicializarManutencao() {
  if (!elementos.status) {
    console.error("Página de manutenção não encontrada.");
    return;
  }

  elementos.ativar?.addEventListener("click", () => {
    alterarManutencao(true);
  });

  elementos.desativar?.addEventListener("click", () => {
    alterarManutencao(false);
  });

  elementos.atualizar?.addEventListener("click", () => {
    consultarManutencao();
  });

  bloquearBotoes(true);
  consultarManutencao();
}

document.addEventListener(
  "DOMContentLoaded",
  inicializarManutencao
);

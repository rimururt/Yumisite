// =====================================
// YUMI SITE — CENTRAL DE LOGS
// =====================================

window.YumiState = window.YumiState || {
  usuarioAtual: null,
  membroEditando: null,
  logsCarregados: []
};

// =====================================
// CARREGAR REGISTROS
// =====================================

window.carregarLogs = async function () {
  const status = document.getElementById("statusLogs");

  try {
    if (status) {
      status.textContent = "Carregando registros...";
    }

    const dados = await window.requisicao("/api/admin/logs");

    const registros = dados.logs || dados.registros || [];

    if (!Array.isArray(registros)) {
      throw new Error("Formato de registros inválido.");
    }

    window.YumiState.logsCarregados = registros;

    window.renderizarLogs();

  } catch (erro) {
    console.error("Erro ao carregar logs:", erro);

    window.YumiState.logsCarregados = [];

    if (status) {
      status.textContent = "Não foi possível carregar os registros.";
    }

    window.renderizarLogs();
  }
};

// =====================================
// FORMATAR DATA
// =====================================

window.formatarDataLog = function (valor) {
  if (!valor) return "Data não informada";

  let data = valor;

  // Timestamps numéricos em segundos ou milissegundos.
  if (typeof valor === "number") {
    data = valor < 1000000000000
      ? valor * 1000
      : valor;
  }

  const resultado = new Date(data);

  if (Number.isNaN(resultado.getTime())) {
    return "Data inválida";
  }

  return resultado.toLocaleString("pt-BR");
};

// =====================================
// RENDERIZAR E FILTRAR LOGS
// =====================================

window.renderizarLogs = function () {
  const lista = document.getElementById("listaLogs");
  const busca = document.getElementById("filtroLogs");
  const tipo = document.getElementById("tipoLogs");
  const status = document.getElementById("statusLogs");

  if (!lista) return;

  const pesquisa = (busca?.value || "")
    .toLowerCase()
    .trim();

  const tipoSelecionado = (tipo?.value || "")
    .toLowerCase();

  const registros = window.YumiState.logsCarregados || [];

  const filtrados = registros.filter(log => {
    const texto = [
      log.tipo,
      log.evento,
      log.origem,
      log.usuario_nome,
      log.usuario_id,
      log.guild_nome,
      log.guild_id,
      log.detalhes
    ].map(valor => String(valor ?? ""))
      .join(" ")
      .toLowerCase();

    const tipoLog = String(log.tipo || "")
      .toLowerCase();

    const correspondeBusca =
      texto.includes(pesquisa);

    const correspondeTipo =
      !tipoSelecionado ||
      tipoLog === tipoSelecionado;

    return correspondeBusca && correspondeTipo;
  });

  lista.innerHTML = "";

  if (!filtrados.length) {
    lista.innerHTML = `
      <p class="texto-vazio">
        Nenhum registro encontrado.
      </p>
    `;
  }

  filtrados.forEach(log => {
    const dataValor =
      log.timestamp ||
      log.data ||
      log.criado_em ||
      log.created_at;

    const data = window.formatarDataLog(dataValor);

    const item = document.createElement("div");
    item.className = "membro";

    item.innerHTML = `
      <div>
        <strong>
          ${window.escapar(log.evento || log.tipo || "Registro")}
        </strong>

        <p>
          <strong>Usuário:</strong>
          ${window.escapar(log.usuario_nome || "Não identificado")}
          ${log.usuario_id
            ? `(${window.escapar(log.usuario_id)})`
            : ""}
        </p>

        <p>
          <strong>Servidor:</strong>
          ${window.escapar(log.guild_nome || "Não informado")}
        </p>

        <p>
          <strong>Origem:</strong>
          ${window.escapar(log.origem || "Não informada")}
        </p>

        <p>
          <strong>Detalhes:</strong>
          ${window.escapar(log.detalhes || "Nenhum detalhe")}
        </p>

        <small>${window.escapar(data)}</small>
      </div>
    `;

    lista.appendChild(item);
  });

  if (status) {
    status.textContent =
      `${filtrados.length} registro(s) exibido(s).`;
  }
};
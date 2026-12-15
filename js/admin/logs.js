// =====================================
// YUMI SITE — CENTRAL DE LOGS
// =====================================

window.YumiState = window.YumiState || {
  usuarioAtual: null,
  membroEditando: null,
  logsCarregados: []
};

window.carregarLogs = async function () {
  const status = document.getElementById("statusLogs");

  try {
    if (status) {
      status.textContent = "Carregando registros...";
    }

    const dados = await window.requisicao("/api/admin/logs");

    window.YumiState.logsCarregados =
      dados.logs || dados.registros || [];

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

window.renderizarLogs = function () {
  const lista = document.getElementById("listaLogs");
  const busca = document.getElementById("filtroLogs");
  const tipo = document.getElementById("tipoLogs");
  const status = document.getElementById("statusLogs");

  if (!lista) return;

  const pesquisa = (busca?.value || "").toLowerCase().trim();
  const tipoSelecionado = tipo?.value || "";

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
    ].join(" ").toLowerCase();

    const correspondeBusca = texto.includes(pesquisa);
    const correspondeTipo =
      !tipoSelecionado || log.tipo === tipoSelecionado;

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

    const data = dataValor
      ? new Date(dataValor).toLocaleString("pt-BR")
      : "Data não informada";

    const item = document.createElement("div");
    item.className = "membro";

    item.innerHTML = `
      <div>
        <strong>${window.escapar(log.evento || log.tipo || "Registro")}</strong>

        <p>
          <strong>Usuário:</strong>
          ${window.escapar(log.usuario_nome || "Não identificado")}
          ${log.usuario_id ? `(${window.escapar(log.usuario_id)})` : ""}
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
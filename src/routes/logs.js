
// YUMISITE — CENTRAL DE LOGS

function resposta(dados, status = 200) {
  return new Response(JSON.stringify(dados), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8"
    }
  });
}

function compararSegredos(a, b) {
  if (typeof a !== "string" || typeof b !== "string") {
    return false;
  }

  if (!a || a.length !== b.length) {
    return false;
  }

  let diferenca = 0;

  for (let i = 0; i < a.length; i++) {
    diferenca |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }

  return diferenca === 0;
}

export async function logsRoute(request, env) {
  if (request.method !== "POST") {
    return resposta({ erro: "Método não permitido." }, 405);
  }

  const segredo = env.YUMI_LOGS_SECRET;
  const autorizacao = request.headers.get("Authorization") || "";
  const recebido = autorizacao.startsWith("Bearer ")
    ? autorizacao.slice(7)
    : "";

  if (!compararSegredos(segredo, recebido)) {
    return resposta({ erro: "Não autorizado." }, 401);
  }

  if (!env.DB) {
    return resposta({ erro: "Banco de dados indisponível." }, 500);
  }

  const tamanho = Number(request.headers.get("Content-Length") || 0);

  if (tamanho > 16000) {
    return resposta({ erro: "Registro muito grande." }, 413);
  }

  let dados;

  try {
    dados = await request.json();
  } catch {
    return resposta({ erro: "JSON inválido." }, 400);
  }

  if (!dados || typeof dados !== "object" || Array.isArray(dados)) {
    return resposta({ erro: "Formato inválido." }, 400);
  }

  const campos = [
    "tipo",
    "evento",
    "origem",
    "detalhes",
    "guild_id",
    "guild_nome",
    "usuario_id",
    "usuario_nome"
  ];

  for (const campo of campos) {
    if (
      dados[campo] !== undefined &&
      (typeof dados[campo] !== "string" || dados[campo].length > 2000)
    ) {
      return resposta({ erro: `Campo inválido: ${campo}` }, 400);
    }
  }

  if (
    !dados.tipo ||
    !dados.evento ||
    !dados.origem ||
    !dados.detalhes
  ) {
    return resposta({ erro: "Campos obrigatórios ausentes." }, 400);
  }

  try {
    await env.DB.prepare(`
      CREATE TABLE IF NOT EXISTS yumi_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        tipo TEXT NOT NULL,
        evento TEXT NOT NULL,
        origem TEXT NOT NULL,
        guild_id TEXT,
        guild_nome TEXT,
        usuario_id TEXT,
        usuario_nome TEXT,
        detalhes TEXT NOT NULL,
        criado_em TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `).run();

    await env.DB.prepare(`
      INSERT INTO yumi_logs (
        tipo,
        evento,
        origem,
        guild_id,
        guild_nome,
        usuario_id,
        usuario_nome,
        detalhes
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).bind(
      dados.tipo,
      dados.evento,
      dados.origem,
      dados.guild_id || null,
      dados.guild_nome || null,
      dados.usuario_id || null,
      dados.usuario_nome || null,
      dados.detalhes
    ).run();

    return resposta({
      sucesso: true,
      mensagem: "Log registrado."
    });

  } catch (erro) {
    console.error("Erro ao salvar log:", erro);

    return resposta({
      erro: "Não foi possível salvar o registro."
    }, 500);
  }
}

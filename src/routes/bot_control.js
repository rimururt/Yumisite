
import { verificarSessao } from "../utils/discord_auth.js";

const ROTA = "/api/admin/bot-control";
const MCP_URL = "https://api.fadehost.com/mcp";
const VERSAO_MCP = "2025-11-25";
const BOT_ID = "bot_dd98ca4e722c4706a940751493bbcd0b";

const ACOES_PERMITIDAS = ["start", "stop", "restart"];

function resposta(dados, status = 200) {
  return new Response(JSON.stringify(dados), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store"
    }
  });
}

function verificarFundadores(env, usuario) {
  const valor = env?.YUMI_FOUNDER_IDS;

  if (typeof valor !== "string" || !valor.trim()) {
    return false;
  }

  const ids = valor.split(",").map(id => id.trim());

  if (
    ids.length !== 2 ||
    new Set(ids).size !== 2 ||
    ids.some(id => !/^\d{17,20}$/.test(id))
  ) {
    return false;
  }

  const possuiCargo = Array.isArray(usuario?.cargos) &&
    usuario.cargos.some(cargo => cargo.chave === "fundador");

  return possuiCargo && ids.includes(String(usuario.discord_id));
}

async function registrarHistorico(env, usuario, acao, status, detalhes) {
  try {
    await env.DB.prepare(`
      INSERT INTO bot_control_logs
        (actor_id, actor_username, action, status, details)
      VALUES (?, ?, ?, ?, ?)
    `).bind(
      String(usuario.discord_id),
      String(usuario.username || "Usuário desconhecido"),
      acao,
      status,
      String(detalhes || "").slice(0, 1000)
    ).run();
  } catch (erro) {
    console.error("Falha ao registrar histórico do bot:", erro.message);
  }
}

async function consultarHistorico(env) {
  const resultado = await env.DB.prepare(`
    SELECT
      id,
      actor_id,
      actor_username,
      action,
      status,
      details,
      created_at
    FROM bot_control_logs
    ORDER BY id DESC
    LIMIT 30
  `).all();

  return resultado.results || [];
}

async function enviarMCP(payload, sessao) {
  const headers = {
    Authorization: `Bearer ${sessao.token}`,
    "Content-Type": "application/json",
    Accept: "application/json, text/event-stream"
  };

  if (sessao.id) {
    headers["Mcp-Session-Id"] = sessao.id;
    headers["MCP-Protocol-Version"] = VERSAO_MCP;
  }

  const response = await fetch(MCP_URL, {
    method: "POST",
    headers,
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(15000)
  });

  const novoId =
    response.headers.get("Mcp-Session-Id") ||
    sessao.id ||
    null;

  const texto = await response.text();

  if (!response.ok) {
    throw new Error(`MCP_HTTP_${response.status}`);
  }

  if (response.status === 202 || !texto.trim()) {
    return { dados: null, sessao: novoId };
  }

  let dados;

  if (
    response.headers.get("Content-Type")?.includes("text/event-stream")
  ) {
    const eventos = texto
      .split(/\r?\n/)
      .filter(linha => linha.startsWith("data:"))
      .map(linha => linha.slice(5).trim())
      .filter(Boolean);

    dados = null;

    for (const evento of eventos) {
      try {
        const item = JSON.parse(evento);

        if (item.id === payload.id || item.error) {
          dados = item;
        }
      } catch {
        continue;
      }
    }
  } else {
    try {
      dados = JSON.parse(texto);
    } catch {
      throw new Error("RESPOSTA_MCP_INVALIDA");
    }
  }

  if (dados?.error) {
    throw new Error("ERRO_MCP");
  }

  return { dados, sessao: novoId };
}

async function conectarMCP(env) {
  if (
    typeof env?.FADEHOST_TOKEN !== "string" ||
    !env.FADEHOST_TOKEN.trim()
  ) {
    throw new Error("TOKEN_AUSENTE");
  }

  const sessao = {
    token: env.FADEHOST_TOKEN,
    id: null
  };

  const inicializacao = await enviarMCP({
    jsonrpc: "2.0",
    id: 1,
    method: "initialize",
    params: {
      protocolVersion: VERSAO_MCP,
      capabilities: {},
      clientInfo: {
        name: "YumiSite",
        version: "1.0.0"
      }
    }
  }, sessao);

  if (!inicializacao.dados?.result) {
    throw new Error("FALHA_INICIALIZACAO");
  }

  sessao.id = inicializacao.sessao;

  await enviarMCP({
    jsonrpc: "2.0",
    method: "notifications/initialized"
  }, sessao);

  const resultado = await enviarMCP({
    jsonrpc: "2.0",
    id: 2,
    method: "tools/list",
    params: {}
  }, sessao);

  const ferramentas = resultado.dados?.result?.tools;

  if (!Array.isArray(ferramentas)) {
    throw new Error("FERRAMENTAS_INDISPONIVEIS");
  }

  return { sessao, ferramentas };
}

async function executarFerramenta(sessao, nome, argumentos, id = 3) {
  const chamada = await enviarMCP({
    jsonrpc: "2.0",
    id,
    method: "tools/call",
    params: {
      name: nome,
      arguments: argumentos
    }
  }, sessao);

  const resultado = chamada.dados?.result;

  if (!resultado || resultado.isError) {
    throw new Error("FALHA_EXECUCAO_FERRAMENTA");
  }

  return resultado;
}

async function consultarBots(env) {
  const { sessao, ferramentas } = await conectarMCP(env);

  const ferramenta = ferramentas.find(
    item => item.name === "list_bots"
  );

  const ferramentaControle = ferramentas.find(
    item => item.name === "power_bot"
  );

  if (!ferramenta) {
    throw new Error("LIST_BOTS_INDISPONIVEL");
  }

  const resultado = await executarFerramenta(
    sessao,
    "list_bots",
    {},
    3
  );

  let dadosBots = resultado.structuredContent;

  if (!dadosBots) {
    const textos = (resultado.content || [])
      .filter(item => item.type === "text")
      .map(item => item.text);

    for (const texto of textos) {
      try {
        dadosBots = JSON.parse(texto);
        break;
      } catch {
        continue;
      }
    }
  }

  if (!dadosBots) {
    dadosBots = { resultado: [] };
  }

  return {
    ...dadosBots,
    esquema_power_bot: ferramentaControle?.inputSchema || null
  };
}

async function controlarBot(env, acao) {
  if (!ACOES_PERMITIDAS.includes(acao)) {
    throw new Error("ACAO_INVALIDA");
  }

  const { sessao, ferramentas } = await conectarMCP(env);

  const ferramenta = ferramentas.find(
    item => item.name === "power_bot"
  );

  if (!ferramenta) {
    throw new Error("POWER_BOT_INDISPONIVEL");
  }

  const esquema = ferramenta.inputSchema;

  if (
    !esquema ||
    !esquema.properties?.bot ||
    !esquema.properties?.action ||
    !Array.isArray(esquema.required) ||
    !esquema.required.includes("bot") ||
    !esquema.required.includes("action")
  ) {
    throw new Error("ESQUEMA_POWER_BOT_INVALIDO");
  }

  const resultado = await executarFerramenta(
    sessao,
    "power_bot",
    {
      bot: BOT_ID,
      action: acao
    },
    3
  );

  const mensagens = (resultado.content || [])
    .filter(item => item.type === "text")
    .map(item => item.text);

  return {
    mensagem: mensagens.join("\n") || "Comando enviado à FadeHost.",
    resultado: resultado.structuredContent || null
  };
}

export async function botControlRoute(request, env) {
  const url = new URL(request.url);

  if (url.pathname !== ROTA) {
    return resposta({
      sucesso: false,
      erro: "Rota não encontrada."
    }, 404);
  }

  if (!["GET", "POST"].includes(request.method)) {
    return resposta({
      sucesso: false,
      erro: "Método não permitido."
    }, 405);
  }

  const usuario = await verificarSessao(request, env);

  if (!usuario) {
    return resposta({
      sucesso: false,
      erro: "Autenticação necessária."
    }, 401);
  }

  if (!verificarFundadores(env, usuario)) {
    return resposta({
      sucesso: false,
      erro: "Apenas os fundadores podem controlar o bot."
    }, 403);
  }

  if (request.method === "GET") {
    if (url.searchParams.get("historico") === "1") {
      try {
        const historico = await consultarHistorico(env);

        return resposta({
          sucesso: true,
          historico
        });
      } catch (erro) {
        console.error("Falha ao consultar histórico:", erro.message);

        return resposta({
          sucesso: false,
          erro: "Não foi possível consultar o histórico."
        }, 500);
      }
    }

    try {
      const bots = await consultarBots(env);

      return resposta({
        sucesso: true,
        bots
      });
    } catch (erro) {
      console.error("Falha na consulta do bot:", erro.message);

      return resposta({
        sucesso: false,
        erro: "Não foi possível consultar os bots da hospedagem."
      }, 502);
    }
  }

  const origem = request.headers.get("Origin");

  if (!origem || origem !== url.origin) {
    return resposta({
      sucesso: false,
      erro: "Origem da requisição não autorizada."
    }, 403);
  }

  if (
    !request.headers.get("Content-Type")
      ?.toLowerCase()
      .includes("application/json")
  ) {
    return resposta({
      sucesso: false,
      erro: "Envie uma requisição JSON."
    }, 415);
  }

  let dados;

  try {
    dados = await request.json();
  } catch {
    return resposta({
      sucesso: false,
      erro: "Dados da requisição inválidos."
    }, 400);
  }

  const acao = dados?.acao;

  if (!ACOES_PERMITIDAS.includes(acao)) {
    return resposta({
      sucesso: false,
      erro: "Ação inválida."
    }, 400);
  }

  try {
    const resultado = await controlarBot(env, acao);

    await registrarHistorico(
      env,
      usuario,
      acao,
      "success",
      resultado.mensagem
    );

    return resposta({
      sucesso: true,
      acao,
      mensagem: resultado.mensagem,
      resultado: resultado.resultado
    });
  } catch (erro) {
    console.error("Falha no controle do YumiBot:", erro.message);

    await registrarHistorico(
      env,
      usuario,
      acao,
      "error",
      erro.message || "Falha desconhecida"
    );

    return resposta({
      sucesso: false,
      erro: "Não foi possível executar a operação na FadeHost."
    }, 502);
  }
}

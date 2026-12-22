// YUMISITE — CONTROLE SEGURO DO BOT NA FADEHOST

import { verificarSessao } from "../utils/discord_auth.js";

const ROTA = "/api/admin/bot-control";
const MCP_URL = "https://api.fadehost.com/mcp";
const VERSAO_MCP = "2025-03-26";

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

async function enviarMCP(payload, sessao = null) {
  const headers = {
    "Authorization": `Bearer ${sessao?.token || ""}`,
    "Content-Type": "application/json",
    "Accept": "application/json, text/event-stream"
  };

  if (sessao?.id) {
    headers["Mcp-Session-Id"] = sessao.id;
    headers["MCP-Protocol-Version"] = VERSAO_MCP;
  }

  const token = sessao?.token;

  if (!token) {
    throw new Error("TOKEN_AUSENTE");
  }

  const response = await fetch(MCP_URL, {
    method: "POST",
    headers,
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(15000)
  });

  const novoId = response.headers.get("Mcp-Session-Id") ||
    sessao?.id ||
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

  return {
    dados,
    sessao: novoId
  };
}

async function consultarBots(env) {
  if (
    typeof env?.FADEHOST_TOKEN !== "string" ||
    !env.FADEHOST_TOKEN.trim()
  ) {
    throw new Error("TOKEN_AUSENTE");
  }

  const credencial = {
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
  }, credencial);

  if (!inicializacao.dados?.result) {
    throw new Error("FALHA_INICIALIZACAO");
  }

  credencial.id = inicializacao.sessao;

  await enviarMCP({
    jsonrpc: "2.0",
    method: "notifications/initialized"
  }, credencial);

  const ferramentas = await enviarMCP({
    jsonrpc: "2.0",
    id: 2,
    method: "tools/list",
    params: {}
  }, credencial);

  const lista = ferramentas.dados?.result?.tools;

  if (!Array.isArray(lista)) {
    throw new Error("FERRAMENTAS_INDISPONIVEIS");
  }

  const ferramenta = lista.find(item => item.name === "list_bots");

  if (!ferramenta) {
    throw new Error("LIST_BOTS_INDISPONIVEL");
  }

  const consulta = await enviarMCP({
    jsonrpc: "2.0",
    id: 3,
    method: "tools/call",
    params: {
      name: "list_bots",
      arguments: {}
    }
  }, credencial);

  const resultado = consulta.dados?.result;

  if (!resultado || resultado.isError) {
    throw new Error("FALHA_CONSULTA_BOTS");
  }

  if (resultado.structuredContent) {
    return resultado.structuredContent;
  }

  const textos = (resultado.content || [])
    .filter(item => item.type === "text")
    .map(item => item.text);

  for (const texto of textos) {
    try {
      return JSON.parse(texto);
    } catch {
      continue;
    }
  }

  return { resultado: textos };
}

export async function botControlRoute(request, env) {
  const url = new URL(request.url);

  if (url.pathname !== ROTA) {
    return resposta({
      sucesso: false,
      erro: "Rota não encontrada."
    }, 404);
  }

  if (request.method !== "GET") {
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
      erro: "Apenas os fundadores podem acessar o controle do bot."
    }, 403);
  }

  try {
    const bots = await consultarBots(env);

    return resposta({
      sucesso: true,
      bots
    });

  } catch (erro) {
    console.error(
      "Falha na consulta segura do bot:",
      erro.message
    );

    return resposta({
      sucesso: false,
      erro: "Não foi possível consultar os bots da hospedagem."
    }, 502);
  }
}

// YUMISITE — AUTENTICAÇÃO PÚBLICA DISCORD

import {
  gerarToken,
  gerarHash
} from "../utils/discord_auth.js";

const DISCORD_AUTHORIZE = "https://discord.com/oauth2/authorize";
const DISCORD_TOKEN = "https://discord.com/api/oauth2/token";
const DISCORD_USER = "https://discord.com/api/users/@me";

const COOKIE_STATE = "yumi_public_oauth_state";
const COOKIE_SESSION = "yumi_public_session";

const DURACAO_SESSAO = 8 * 60 * 60 * 1000;
const DURACAO_STATE = 10 * 60 * 1000;

// RESPOSTA JSON

function resposta(dados, status, headers) {
  return new Response(JSON.stringify(dados), {
    status: status || 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...(headers || {})
    }
  });
}

// COOKIES

function cookie(nome, valor, idade) {
  return [
    nome + "=" + encodeURIComponent(valor),
    "HttpOnly",
    "Secure",
    "SameSite=Lax",
    "Path=/",
    "Max-Age=" + idade
  ].join("; ");
}

function removerCookie(nome) {
  return cookie(nome, "", 0);
}

function lerCookie(request, nome) {
  const cookies = request.headers.get("Cookie") || "";

  const encontrado = cookies
    .split(";")
    .map(function(item) {
      return item.trim();
    })
    .find(function(item) {
      return item.startsWith(nome + "=");
    });

  if (!encontrado) {
    return null;
  }

  try {
    return decodeURIComponent(
      encontrado.substring(nome.length + 1)
    );
  } catch {
    return null;
  }
}

// REDIRECIONAMENTO

function redirecionar(destino, cookies) {
  const headers = new Headers({
    Location: destino,
    "Cache-Control": "no-store"
  });

  for (const item of cookies || []) {
    headers.append("Set-Cookie", item);
  }

  return new Response(null, {
    status: 302,
    headers: headers
  });
}

// VALIDAR ORIGEM

function origemPermitida(request) {
  return request.headers.get("Origin") ===
    new URL(request.url).origin;
}

// INICIAR LOGIN

async function iniciarLogin(request, env) {
  if (
    !env.DB ||
    !env.DISCORD_CLIENT_ID ||
    !env.DISCORD_CLIENT_SECRET ||
    !env.PUBLIC_DISCORD_REDIRECT_URI
  ) {
    return resposta({
      sucesso: false,
      erro: "Autenticação pública não configurada."
    }, 503);
  }

  try {
    const state = gerarToken(32);
    const stateHash = await gerarHash(state);

    const expiracao = new Date(
      Date.now() + DURACAO_STATE
    ).toISOString();

    await env.DB.prepare(
      "DELETE FROM public_oauth_states WHERE expires_at <= ?"
    ).bind(
      new Date().toISOString()
    ).run();

    await env.DB.prepare(
      "INSERT INTO public_oauth_states (state_hash, expires_at) VALUES (?, ?)"
    ).bind(
      stateHash,
      expiracao
    ).run();

    const destino = new URL(DISCORD_AUTHORIZE);

    destino.searchParams.set(
      "client_id",
      env.DISCORD_CLIENT_ID
    );

    destino.searchParams.set(
      "redirect_uri",
      env.PUBLIC_DISCORD_REDIRECT_URI
    );

    destino.searchParams.set(
      "response_type",
      "code"
    );

    destino.searchParams.set(
      "scope",
      "identify"
    );

    destino.searchParams.set(
      "state",
      state
    );

    return redirecionar(
      destino.toString(),
      [cookie(COOKIE_STATE, state, 600)]
    );

  } catch (erro) {
    console.error("Erro no login público:", erro);

    return resposta({
      sucesso: false,
      erro: "Não foi possível iniciar o login."
    }, 500);
  }
}

// RETORNO DO DISCORD

async function callbackLogin(request, env) {
  const cookies = [
    removerCookie(COOKIE_STATE)
  ];

  try {
    const url = new URL(request.url);

    const code = url.searchParams.get("code");
    const state = url.searchParams.get("state");
    const erroDiscord = url.searchParams.get("error");

    const stateCookie = lerCookie(
      request,
      COOKIE_STATE
    );

    if (
      !state ||
      !stateCookie ||
      state !== stateCookie ||
      state.length > 256
    ) {
      return redirecionar(
        "/solicitar-atendimento.html?login=estado_invalido",
        cookies
      );
    }

    const stateHash = await gerarHash(state);

    const consumo = await env.DB.prepare(
      "DELETE FROM public_oauth_states WHERE state_hash = ? AND expires_at > ?"
    ).bind(
      stateHash,
      new Date().toISOString()
    ).run();

    if (
      !consumo.meta ||
      consumo.meta.changes !== 1
    ) {
      return redirecionar(
        "/solicitar-atendimento.html?login=expirado",
        cookies
      );
    }

    if (
      erroDiscord ||
      !code ||
      code.length > 2048
    ) {
      return redirecionar(
        "/solicitar-atendimento.html?login=cancelado",
        cookies
      );
    }

    const parametros = new URLSearchParams({
      client_id: env.DISCORD_CLIENT_ID,
      client_secret: env.DISCORD_CLIENT_SECRET,
      grant_type: "authorization_code",
      code: code,
      redirect_uri: env.PUBLIC_DISCORD_REDIRECT_URI
    });

    const respostaToken = await fetch(DISCORD_TOKEN, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded"
      },
      body: parametros,
      signal: AbortSignal.timeout(10000)
    });

    if (!respostaToken.ok) {
      throw new Error("Falha na troca do código OAuth.");
    }

    const dadosToken = await respostaToken.json();

    if (
      typeof dadosToken.access_token !== "string" ||
      !dadosToken.access_token
    ) {
      throw new Error("Token Discord inválido.");
    }

    const respostaUsuario = await fetch(DISCORD_USER, {
      headers: {
        Authorization: "Bearer " + dadosToken.access_token
      },
      signal: AbortSignal.timeout(10000)
    });

    if (!respostaUsuario.ok) {
      throw new Error("Falha ao consultar usuário Discord.");
    }

    const usuario = await respostaUsuario.json();

    if (
      typeof usuario.id !== "string" ||
      !/^\d{17,20}$/.test(usuario.id) ||
      typeof usuario.username !== "string" ||
      !usuario.username.trim()
    ) {
      throw new Error("Identidade Discord inválida.");
    }

    const tokenSessao = gerarToken(32);
    const tokenHash = await gerarHash(tokenSessao);

    const expiracao = new Date(
      Date.now() + DURACAO_SESSAO
    ).toISOString();

    await env.DB.prepare(
      "INSERT INTO public_sessions (token_hash, discord_id, username, expires_at) VALUES (?, ?, ?, ?)"
    ).bind(
      tokenHash,
      usuario.id,
      usuario.username.trim().slice(0, 100),
      expiracao
    ).run();

    cookies.push(
      cookie(
        COOKIE_SESSION,
        tokenSessao,
        DURACAO_SESSAO / 1000
      )
    );

    return redirecionar(
      "/solicitar-atendimento.html?login=sucesso",
      cookies
    );

  } catch (erro) {
    console.error(
      "Erro no retorno do login público:",
      erro
    );

    return redirecionar(
      "/solicitar-atendimento.html?login=erro",
      cookies
    );
  }
}

// CONSULTAR SESSÃO

async function consultarSessao(request, env) {
  const token = lerCookie(
    request,
    COOKIE_SESSION
  );

  if (
    !token ||
    !/^[a-f0-9]{64}$/.test(token)
  ) {
    return resposta({
      autenticado: false
    }, 401);
  }

  try {
    const hash = await gerarHash(token);

    const sessao = await env.DB.prepare(
      "SELECT discord_id, username, expires_at FROM public_sessions WHERE token_hash = ? LIMIT 1"
    ).bind(hash).first();

    if (
      !sessao ||
      Date.parse(sessao.expires_at) <= Date.now()
    ) {
      await env.DB.prepare(
        "DELETE FROM public_sessions WHERE token_hash = ?"
      ).bind(hash).run();

      return resposta({
        autenticado: false
      }, 401, {
        "Set-Cookie": removerCookie(COOKIE_SESSION)
      });
    }

    return resposta({
      autenticado: true,
      usuario: {
        id: sessao.discord_id,
        nome: sessao.username
      }
    });

  } catch (erro) {
    console.error(
      "Erro ao consultar sessão pública:",
      erro
    );

    return resposta({
      autenticado: false,
      erro: "Não foi possível consultar a sessão."
    }, 503);
  }
}

// ENCERRAR SESSÃO

async function encerrarSessao(request, env) {
  if (!origemPermitida(request)) {
    return resposta({
      sucesso: false,
      erro: "Origem não autorizada."
    }, 403);
  }

  const token = lerCookie(
    request,
    COOKIE_SESSION
  );

  try {
    if (
      token &&
      /^[a-f0-9]{64}$/.test(token)
    ) {
      const hash = await gerarHash(token);

      await env.DB.prepare(
        "DELETE FROM public_sessions WHERE token_hash = ?"
      ).bind(hash).run();
    }

    return resposta({
      sucesso: true,
      autenticado: false
    }, 200, {
      "Set-Cookie": removerCookie(COOKIE_SESSION)
    });

  } catch (erro) {
    console.error(
      "Erro ao encerrar sessão pública:",
      erro
    );

    return resposta({
      sucesso: false,
      erro: "Não foi possível encerrar a sessão."
    }, 500);
  }
}

// ROTEADOR

export async function publicAuthRoute(request, env) {
  const url = new URL(request.url);

  if (!env.DB) {
    return resposta({
      sucesso: false,
      erro: "Banco de dados indisponível."
    }, 503);
  }

  if (
    url.pathname === "/api/public/auth/discord" &&
    request.method === "GET"
  ) {
    return iniciarLogin(request, env);
  }

  if (
    url.pathname === "/api/public/auth/callback" &&
    request.method === "GET"
  ) {
    return callbackLogin(request, env);
  }

  if (
    url.pathname === "/api/public/auth/me" &&
    request.method === "GET"
  ) {
    return consultarSessao(request, env);
  }

  if (
    url.pathname === "/api/public/auth/logout" &&
    request.method === "POST"
  ) {
    return encerrarSessao(request, env);
  }

  return resposta({
    sucesso: false,
    erro: "Rota não encontrada."
  }, 404);
}

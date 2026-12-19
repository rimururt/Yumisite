
// YUMISITE — ROTAS DE AUTENTICAÇÃO DISCORD

import {
  gerarToken,
  gerarHash,
  criarCookieSessao,
  removerCookieSessao,
  verificarSessao
} from "../utils/discord_auth.js";

const DISCORD_AUTHORIZE = "https://discord.com/oauth2/authorize";
const DISCORD_TOKEN = "https://discord.com/api/oauth2/token";
const DISCORD_USER = "https://discord.com/api/users/@me";

const COOKIE_STATE = "yumi_oauth_state";
const DURACAO_SESSAO = 8 * 60 * 60 * 1000;
const DURACAO_STATE = 10 * 60 * 1000;

function respostaJSON(dados, status = 200, headers = {}) {
  return new Response(JSON.stringify(dados), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...headers
    }
  });
}

function cookieEstado(state) {
  return [
    `${COOKIE_STATE}=${encodeURIComponent(state)}`,
    "HttpOnly",
    "Secure",
    "SameSite=Lax",
    "Path=/",
    "Max-Age=600"
  ].join("; ");
}

function removerCookieEstado() {
  return [
    `${COOKIE_STATE}=`,
    "HttpOnly",
    "Secure",
    "SameSite=Lax",
    "Path=/",
    "Max-Age=0"
  ].join("; ");
}

function lerCookie(request, nome) {
  const cookies = request.headers.get("Cookie") || "";

  const encontrado = cookies
    .split(";")
    .map(item => item.trim())
    .find(item => item.startsWith(`${nome}=`));

  if (!encontrado) return null;

  try {
    return decodeURIComponent(
      encontrado.substring(nome.length + 1)
    );
  } catch {
    return null;
  }
}

function redirecionar(url, headers = {}) {
  const respostaHeaders = new Headers({
    Location: url,
    "Cache-Control": "no-store"
  });

  for (const [nome, valor] of Object.entries(headers)) {
    if (Array.isArray(valor)) {
      for (const item of valor) {
        respostaHeaders.append(nome, item);
      }
    } else {
      respostaHeaders.set(nome, valor);
    }
  }

  return new Response(null, {
    status: 302,
    headers: respostaHeaders
  });
}

function origemPermitida(request) {
  const origem = request.headers.get("Origin");

  if (!origem) return false;

  try {
    return origem === new URL(request.url).origin;
  } catch {
    return false;
  }
}

function configuracaoOAuthValida(env, exigirSecret = false) {
  return Boolean(
    env?.DISCORD_CLIENT_ID &&
    env?.DISCORD_REDIRECT_URI &&
    (!exigirSecret || env?.DISCORD_CLIENT_SECRET)
  );
}

function identidadeDiscordValida(usuario) {
  return Boolean(
    usuario &&
    typeof usuario === "object" &&
    typeof usuario.id === "string" &&
    /^\d{17,20}$/.test(usuario.id) &&
    typeof usuario.username === "string" &&
    usuario.username.trim().length > 0
  );
}

// INICIAR LOGIN

async function iniciarLogin(request, env) {
  if (!env?.DB) {
    return respostaJSON({
      sucesso: false,
      erro: "Banco de dados indisponível."
    }, 503);
  }

  if (!configuracaoOAuthValida(env)) {
    return respostaJSON({
      sucesso: false,
      erro: "Autenticação Discord não configurada."
    }, 503);
  }

  try {
    const state = gerarToken(32);
    const stateHash = await gerarHash(state);

    const agora = new Date().toISOString();

    const expiracao = new Date(
      Date.now() + DURACAO_STATE
    ).toISOString();

    await env.DB.prepare(`
      DELETE FROM oauth_states
      WHERE expires_at <= ?
    `).bind(agora).run();

    await env.DB.prepare(`
      INSERT INTO oauth_states (state_hash, expires_at)
      VALUES (?, ?)
    `).bind(stateHash, expiracao).run();

    const destino = new URL(DISCORD_AUTHORIZE);

    destino.searchParams.set("client_id", env.DISCORD_CLIENT_ID);
    destino.searchParams.set("redirect_uri", env.DISCORD_REDIRECT_URI);
    destino.searchParams.set("response_type", "code");
    destino.searchParams.set("scope", "identify");
    destino.searchParams.set("state", state);

    return redirecionar(destino.toString(), {
      "Set-Cookie": cookieEstado(state)
    });

  } catch (erro) {
    console.error("Erro ao iniciar login Discord:", erro);

    return respostaJSON({
      sucesso: false,
      erro: "Não foi possível iniciar a autenticação."
    }, 500);
  }
}

// RETORNO DO DISCORD

async function callbackLogin(request, env) {
  const headers = {
    "Set-Cookie": removerCookieEstado()
  };

  if (!env?.DB) {
    return respostaJSON({
      sucesso: false,
      erro: "Banco de dados indisponível."
    }, 503, headers);
  }

  try {
    const url = new URL(request.url);

    const code = url.searchParams.get("code");
    const state = url.searchParams.get("state");
    const erroDiscord = url.searchParams.get("error");
    const stateCookie = lerCookie(request, COOKIE_STATE);

    if (
      !state ||
      !stateCookie ||
      state.length > 256 ||
      state !== stateCookie
    ) {
      return respostaJSON({
        sucesso: false,
        erro: "Estado de autenticação inválido."
      }, 400, headers);
    }

    const stateHash = await gerarHash(state);
    const agora = new Date().toISOString();

    const consumo = await env.DB.prepare(`
      DELETE FROM oauth_states
      WHERE state_hash = ?
        AND expires_at > ?
    `).bind(stateHash, agora).run();

    if (consumo.meta?.changes !== 1) {
      return respostaJSON({
        sucesso: false,
        erro: "Solicitação expirada ou já utilizada."
      }, 400, headers);
    }

    if (erroDiscord) {
      return redirecionar(
        "/admin.html?login=cancelado",
        headers
      );
    }

    if (!code || code.length > 2048) {
      return respostaJSON({
        sucesso: false,
        erro: "Código de autorização inválido."
      }, 400, headers);
    }

    if (!configuracaoOAuthValida(env, true)) {
      return respostaJSON({
        sucesso: false,
        erro: "Configuração OAuth2 incompleta."
      }, 503, headers);
    }

    const parametros = new URLSearchParams({
      client_id: env.DISCORD_CLIENT_ID,
      client_secret: env.DISCORD_CLIENT_SECRET,
      grant_type: "authorization_code",
      code,
      redirect_uri: env.DISCORD_REDIRECT_URI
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
      throw new Error("Falha na troca do código OAuth2.");
    }

    let dadosToken;

    try {
      dadosToken = await respostaToken.json();
    } catch {
      throw new Error("Resposta inválida do serviço OAuth2.");
    }

    if (
      !dadosToken ||
      typeof dadosToken.access_token !== "string" ||
      !dadosToken.access_token ||
      dadosToken.access_token.length > 4096 ||
      typeof dadosToken.token_type !== "string" ||
      dadosToken.token_type.toLowerCase() !== "bearer"
    ) {
      throw new Error("Token Discord inválido.");
    }

    const respostaUsuario = await fetch(DISCORD_USER, {
      headers: {
        Authorization: `Bearer ${dadosToken.access_token}`
      },
      signal: AbortSignal.timeout(10000)
    });

    if (!respostaUsuario.ok) {
      throw new Error("Falha ao consultar usuário Discord.");
    }

    let usuarioDiscord;

    try {
      usuarioDiscord = await respostaUsuario.json();
    } catch {
      throw new Error("Resposta inválida da identidade Discord.");
    }

    if (!identidadeDiscordValida(usuarioDiscord)) {
      throw new Error("Identidade Discord inválida.");
    }

    const nomeUsuario = usuarioDiscord.username
      .trim()
      .slice(0, 100);

    const autorizado = await env.DB.prepare(`
      SELECT discord_id, active
      FROM admin_users
      WHERE discord_id = ?
      LIMIT 1
    `).bind(usuarioDiscord.id).first();

    if (!autorizado || autorizado.active !== 1) {
      return respostaJSON({
        sucesso: false,
        erro: "Esta conta não possui autorização para acessar o painel."
      }, 403, headers);
    }

    const cargosResultado = await env.DB.prepare(`
      SELECT ur.role_key
      FROM admin_user_roles ur
      INNER JOIN admin_roles r
        ON r.role_key = ur.role_key
      WHERE ur.discord_id = ?
      ORDER BY r.role_key
    `).bind(usuarioDiscord.id).all();

    const cargos = cargosResultado.results || [];

    if (cargos.length === 0) {
      return respostaJSON({
        sucesso: false,
        erro: "Nenhum cargo válido foi atribuído a esta conta."
      }, 403, headers);
    }

    const tokenSessao = gerarToken(32);
    const tokenHash = await gerarHash(tokenSessao);

    const expiracao = new Date(
      Date.now() + DURACAO_SESSAO
    ).toISOString();

    // ATUALIZAR USUÁRIO, CRIAR SESSÃO E REGISTRAR LOGIN

    const resultados = await env.DB.batch([
      env.DB.prepare(`
        UPDATE admin_users
        SET username = ?
        WHERE discord_id = ?
          AND active = 1
      `).bind(nomeUsuario, usuarioDiscord.id),

      env.DB.prepare(`
        INSERT INTO admin_sessions (
          token_hash,
          discord_id,
          role,
          expires_at
        )
        SELECT
          ?,
          u.discord_id,
          ur.role_key,
          ?
        FROM admin_users u
        INNER JOIN admin_user_roles ur
          ON ur.discord_id = u.discord_id
        INNER JOIN admin_roles r
          ON r.role_key = ur.role_key
        WHERE u.discord_id = ?
          AND u.active = 1
        ORDER BY ur.role_key
        LIMIT 1
      `).bind(
        tokenHash,
        expiracao,
        usuarioDiscord.id
      ),

      env.DB.prepare(`
        INSERT INTO admin_audit_logs (
          actor_id,
          action,
          target_id,
          details
        )
        SELECT ?, ?, ?, ?
        WHERE changes() = 1
      `).bind(
        usuarioDiscord.id,
        "auth.login",
        usuarioDiscord.id,
        JSON.stringify({
          username: nomeUsuario,
          origem: "discord_oauth"
        })
      )
    ]);

    const resultadoSessao = resultados?.[1];

    if (resultadoSessao?.meta?.changes !== 1) {
      return respostaJSON({
        sucesso: false,
        erro: "A autorização da conta foi alterada. Entre novamente."
      }, 403, headers);
    }

    return redirecionar("/admin.html", {
      "Set-Cookie": [
        removerCookieEstado(),
        criarCookieSessao(tokenSessao)
      ]
    });

  } catch (erro) {
    console.error("Erro na autenticação Discord:", erro);

    if (
      erro?.name === "TimeoutError" ||
      erro?.name === "AbortError"
    ) {
      return redirecionar(
        "/admin.html?login=indisponivel",
        headers
      );
    }

    return redirecionar(
      "/admin.html?login=erro",
      headers
    );
  }
}

// CONSULTAR SESSÃO

async function consultarSessao(request, env) {
  if (!env?.DB) {
    return respostaJSON({
      autenticado: false,
      erro: "Banco de dados indisponível."
    }, 503);
  }

  try {
    const sessao = await verificarSessao(request, env);

    if (!sessao) {
      return respostaJSON({
        autenticado: false
      }, 401);
    }

    return respostaJSON({
      autenticado: true,
      usuario: {
        id: sessao.discord_id,
        nome: sessao.username,
        cargo: sessao.cargos.map(cargo => cargo.nome).join(", "),
        cargos: sessao.cargos.map(cargo => ({
          role_key: cargo.chave,
          display_name: cargo.nome
        })),
        permissoes: sessao.permissoes
      }
    });

  } catch (erro) {
    console.error("Erro ao consultar sessão:", erro);

    return respostaJSON({
      autenticado: false,
      erro: "Serviço de autenticação temporariamente indisponível."
    }, 503);
  }
}

// ENCERRAR SESSÃO E REGISTRAR LOGOUT

async function encerrarSessao(request, env) {
  if (!origemPermitida(request)) {
    return respostaJSON({
      sucesso: false,
      erro: "Origem da solicitação não autorizada."
    }, 403);
  }

  const headers = {
    "Set-Cookie": removerCookieSessao()
  };

  if (!env?.DB) {
    return respostaJSON({
      sucesso: false,
      erro: "Banco de dados indisponível."
    }, 503, headers);
  }

  try {
    const token = lerCookie(request, "yumi_session");

    if (token) {
      const hash = await gerarHash(token);

      const sessao = await env.DB.prepare(`
        SELECT discord_id
        FROM admin_sessions
        WHERE token_hash = ?
        LIMIT 1
      `).bind(hash).first();

      if (sessao?.discord_id) {
        await env.DB.batch([
          env.DB.prepare(`
            INSERT INTO admin_audit_logs (
              actor_id,
              action,
              target_id,
              details
            ) VALUES (?, ?, ?, ?)
          `).bind(
            sessao.discord_id,
            "auth.logout",
            sessao.discord_id,
            JSON.stringify({
              origem: "painel_administrativo"
            })
          ),

          env.DB.prepare(`
            DELETE FROM admin_sessions
            WHERE token_hash = ?
          `).bind(hash)
        ]);

      } else {
        await env.DB.prepare(`
          DELETE FROM admin_sessions
          WHERE token_hash = ?
        `).bind(hash).run();
      }
    }

    return respostaJSON({
      sucesso: true,
      autenticado: false
    }, 200, headers);

  } catch (erro) {
    console.error("Erro ao encerrar sessão:", erro);

    return respostaJSON({
      sucesso: false,
      erro: "Não foi possível encerrar a sessão."
    }, 500, headers);
  }
}

// ROTEADOR DE AUTENTICAÇÃO

export async function authRoute(request, env) {
  const url = new URL(request.url);

  if (
    url.pathname === "/api/auth/discord" &&
    request.method === "GET"
  ) {
    return iniciarLogin(request, env);
  }

  if (
    url.pathname === "/api/auth/callback" &&
    request.method === "GET"
  ) {
    return callbackLogin(request, env);
  }

  if (
    url.pathname === "/api/auth/me" &&
    request.method === "GET"
  ) {
    return consultarSessao(request, env);
  }

  if (
    url.pathname === "/api/auth/logout" &&
    request.method === "POST"
  ) {
    return encerrarSessao(request, env);
  }

  return respostaJSON({
    sucesso: false,
    erro: "Rota não encontrada."
  }, 404);
}

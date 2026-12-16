
// YUMISITE — UTILITÁRIOS DE AUTENTICAÇÃO DISCORD

const encoder = new TextEncoder();

// GERA TOKEN ALEATÓRIO
export function gerarToken(tamanho = 32) {
  const bytes = new Uint8Array(tamanho);
  crypto.getRandomValues(bytes);

  return Array.from(bytes)
    .map(byte => byte.toString(16).padStart(2, "0"))
    .join("");
}

// GERA HASH SHA-256
export async function gerarHash(valor) {
  const dados = encoder.encode(valor);
  const hash = await crypto.subtle.digest("SHA-256", dados);

  return Array.from(new Uint8Array(hash))
    .map(byte => byte.toString(16).padStart(2, "0"))
    .join("");
}

// LÊ COOKIE COM SEGURANÇA
export function lerCookie(request, nome) {
  const cookies = request.headers.get("Cookie");

  if (!cookies) return null;

  const encontrado = cookies
    .split(";")
    .map(cookie => cookie.trim())
    .find(cookie => cookie.startsWith(`${nome}=`));

  if (!encontrado) return null;

  try {
    return decodeURIComponent(
      encontrado.substring(nome.length + 1)
    );
  } catch {
    return null;
  }
}

// CRIA COOKIE DE SESSÃO
export function criarCookieSessao(token) {
  return [
    `yumi_session=${encodeURIComponent(token)}`,
    "HttpOnly",
    "Secure",
    "SameSite=Lax",
    "Path=/",
    "Max-Age=28800"
  ].join("; ");
}

// REMOVE COOKIE DE SESSÃO
export function removerCookieSessao() {
  return [
    "yumi_session=",
    "HttpOnly",
    "Secure",
    "SameSite=Lax",
    "Path=/",
    "Max-Age=0"
  ].join("; ");
}

// VERIFICA SESSÃO ADMINISTRATIVA
export async function verificarSessao(request, env) {
  const token = lerCookie(request, "yumi_session");

  if (!token) return null;

  const tokenHash = await gerarHash(token);

  const resultado = await env.DB.prepare(`
    SELECT
      s.token_hash,
      s.discord_id,
      s.expires_at,
      u.username,
      u.role,
      u.active
    FROM admin_sessions s
    INNER JOIN admin_users u
      ON u.discord_id = s.discord_id
    WHERE s.token_hash = ?
    LIMIT 1
  `)
    .bind(tokenHash)
    .first();

  if (!resultado || resultado.active !== 1) {
    return null;
  }

  if (new Date(resultado.expires_at).getTime() <= Date.now()) {
    await env.DB.prepare(`
      DELETE FROM admin_sessions
      WHERE token_hash = ?
    `)
      .bind(tokenHash)
      .run();

    return null;
  }

  return {
    discord_id: resultado.discord_id,
    username: resultado.username,
    role: resultado.role
  };
}

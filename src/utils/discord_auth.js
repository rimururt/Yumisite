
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

// REMOVE UMA SESSÃO INVÁLIDA
async function removerSessao(env, tokenHash) {
  await env.DB.prepare(`
    DELETE FROM admin_sessions
    WHERE token_hash = ?
  `).bind(tokenHash).run();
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
      u.active
    FROM admin_sessions s
    INNER JOIN admin_users u
      ON u.discord_id = s.discord_id
    WHERE s.token_hash = ?
    LIMIT 1
  `).bind(tokenHash).first();

  if (!resultado) return null;

  // CONTA DESATIVADA
  if (resultado.active !== 1) {
    await removerSessao(env, tokenHash);
    return null;
  }

  // SESSÃO EXPIRADA OU INVÁLIDA
  const expiracao = Date.parse(resultado.expires_at);

  if (
    !resultado.expires_at ||
    !Number.isFinite(expiracao) ||
    expiracao <= Date.now()
  ) {
    await removerSessao(env, tokenHash);
    return null;
  }

  // BUSCA CARGOS VÁLIDOS
  const cargosResultado = await env.DB.prepare(`
    SELECT
      r.role_key,
      r.display_name
    FROM admin_user_roles ur
    INNER JOIN admin_roles r
      ON r.role_key = ur.role_key
    WHERE ur.discord_id = ?
    ORDER BY r.role_key
  `).bind(resultado.discord_id).all();

  const cargos = (cargosResultado.results || []).map(cargo => ({
    chave: cargo.role_key,
    nome: cargo.display_name
  }));

  // SEM CARGOS VÁLIDOS: INVALIDA A SESSÃO
  if (cargos.length === 0) {
    await removerSessao(env, tokenHash);
    return null;
  }

  // BUSCA PERMISSÕES ATUAIS
  const permissoesResultado = await env.DB.prepare(`
    SELECT DISTINCT
      rp.permission_key
    FROM admin_user_roles ur
    INNER JOIN admin_role_permissions rp
      ON rp.role_key = ur.role_key
    WHERE ur.discord_id = ?
    ORDER BY rp.permission_key
  `).bind(resultado.discord_id).all();

  const permissoes = (permissoesResultado.results || [])
    .map(item => item.permission_key);

  return {
    discord_id: resultado.discord_id,
    username: resultado.username,
    role: cargos[0].chave,
    cargos,
    permissoes
  };
}

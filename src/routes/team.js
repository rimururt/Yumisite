
// YUMISITE — GERENCIAMENTO DA EQUIPE

import { exigirPermissao } from "../utils/permissions.js";

function resposta(dados, status = 200) {
  return new Response(JSON.stringify(dados), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store"
    }
  });
}

function origemPermitida(request) {
  const origem = request.headers.get("Origin");

  try {
    return origem === new URL(request.url).origin;
  } catch {
    return false;
  }
}

async function registrarAuditoria(env, ator, acao, alvo, detalhes) {
  await env.DB.prepare(`
    INSERT INTO admin_audit_logs (
      actor_id,
      action,
      target_id,
      details
    )
    VALUES (?, ?, ?, ?)
  `).bind(
    ator,
    acao,
    alvo || null,
    JSON.stringify(detalhes || {})
  ).run();
}

// CONSULTAR EQUIPE
async function listarEquipe(request, env) {
  const acesso = await exigirPermissao(
    request,
    env,
    "team.manage"
  );

  if (!acesso.permitido) return acesso.response;

  try {
    const resultado = await env.DB.prepare(`
      SELECT
        u.discord_id,
        u.username,
        u.active,
        u.created_at,
        r.role_key,
        r.display_name
      FROM admin_users u
      LEFT JOIN admin_user_roles ur
        ON ur.discord_id = u.discord_id
      LEFT JOIN admin_roles r
        ON r.role_key = ur.role_key
      ORDER BY u.created_at ASC
    `).all();

    const integrantes = {};

    for (const item of resultado.results || []) {
      if (!integrantes[item.discord_id]) {
        integrantes[item.discord_id] = {
          id: item.discord_id,
          nome: item.username,
          ativo: item.active === 1,
          criado_em: item.created_at,
          cargos: []
        };
      }

      if (item.role_key) {
        integrantes[item.discord_id].cargos.push({
          chave: item.role_key,
          nome: item.display_name
        });
      }
    }

    return resposta({
      sucesso: true,
      equipe: Object.values(integrantes)
    });

  } catch (erro) {
    console.error("Erro ao listar equipe:", erro);

    return resposta({
      sucesso: false,
      erro: "Não foi possível consultar a equipe."
    }, 500);
  }
}

// ADICIONAR INTEGRANTE
async function adicionarIntegrante(request, env) {
  const acesso = await exigirPermissao(
    request,
    env,
    "roles.assign"
  );

  if (!acesso.permitido) return acesso.response;

  if (!origemPermitida(request)) {
    return resposta({
      sucesso: false,
      erro: "Origem não autorizada."
    }, 403);
  }

  let dados;

  try {
    dados = await request.json();
  } catch {
    return resposta({
      sucesso: false,
      erro: "JSON inválido."
    }, 400);
  }

  const discordId = String(dados.discord_id || "").trim();
  const username = String(dados.username || "").trim();
  const roleKey = String(dados.role_key || "").trim();

  if (!/^\d{17,20}$/.test(discordId)) {
    return resposta({
      sucesso: false,
      erro: "ID Discord inválido."
    }, 400);
  }

  if (
    username.length > 100 ||
    roleKey.length > 50 ||
    !roleKey
  ) {
    return resposta({
      sucesso: false,
      erro: "Nome ou cargo inválido."
    }, 400);
  }

  try {
    const cargo = await env.DB.prepare(`
      SELECT role_key, display_name
      FROM admin_roles
      WHERE role_key = ?
      LIMIT 1
    `).bind(roleKey).first();

    if (!cargo) {
      return resposta({
        sucesso: false,
        erro: "Cargo não encontrado."
      }, 404);
    }

    // SOMENTE FUNDADORES PODEM ATRIBUIR O CARGO FUNDADOR
    const ehFundador = acesso.usuario.cargos.some(
      cargoUsuario => cargoUsuario.chave === "fundador"
    );

    if (roleKey === "fundador" && !ehFundador) {
      return resposta({
        sucesso: false,
        erro: "Somente um fundador pode atribuir esse cargo."
      }, 403);
    }

    const existente = await env.DB.prepare(`
      SELECT discord_id
      FROM admin_users
      WHERE discord_id = ?
      LIMIT 1
    `).bind(discordId).first();

    if (existente) {
      return resposta({
        sucesso: false,
        erro: "Essa conta já está cadastrada. Use o gerenciamento de cargos."
      }, 409);
    }

    await env.DB.batch([
      env.DB.prepare(`
        INSERT INTO admin_users (
          discord_id,
          username,
          role,
          active
        )
        VALUES (?, ?, ?, 1)
      `).bind(
        discordId,
        username || "Usuário Discord",
        roleKey
      ),

      env.DB.prepare(`
        INSERT INTO admin_user_roles (
          discord_id,
          role_key,
          assigned_by
        )
        VALUES (?, ?, ?)
      `).bind(
        discordId,
        roleKey,
        acesso.usuario.discord_id
      )
    ]);

    await registrarAuditoria(
      env,
      acesso.usuario.discord_id,
      "team.member_added",
      discordId,
      {
        role_key: roleKey,
        username: username || "Usuário Discord"
      }
    );

    return resposta({
      sucesso: true,
      mensagem: "Integrante cadastrado."
    }, 201);

  } catch (erro) {
    console.error("Erro ao adicionar integrante:", erro);

    return resposta({
      sucesso: false,
      erro: "Não foi possível cadastrar o integrante."
    }, 500);
  }
}

// ROTEADOR
export async function teamRoute(request, env) {
  const url = new URL(request.url);

  if (
    url.pathname === "/api/team" &&
    request.method === "GET"
  ) {
    return listarEquipe(request, env);
  }

  if (
    url.pathname === "/api/team" &&
    request.method === "POST"
  ) {
    return adicionarIntegrante(request, env);
  }

  return resposta({
    sucesso: false,
    erro: "Rota não encontrada."
  }, 404);
}

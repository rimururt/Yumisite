
// YUMISITE — GERENCIAMENTO DA EQUIPE

import { exigirPermissao } from "../utils/permissions.js";

const CARGOS_PROTEGIDOS = new Set([
  "fundador",
  "desenvolvedor"
]);

const LIMITE_JSON = 8 * 1024;

// RESPOSTA JSON

function resposta(dados, status = 200) {
  return new Response(JSON.stringify(dados), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store"
    }
  });
}

// VERIFICAR ORIGEM

function origemPermitida(request) {
  try {
    return request.headers.get("Origin") ===
      new URL(request.url).origin;
  } catch {
    return false;
  }
}

// LER JSON COM LIMITE DE TAMANHO

async function lerJsonLimitado(request) {
  const tamanhoInformado = Number(
    request.headers.get("Content-Length")
  );

  if (
    Number.isFinite(tamanhoInformado) &&
    tamanhoInformado > LIMITE_JSON
  ) {
    return {
      erro: "Corpo da requisição muito grande.",
      status: 413
    };
  }

  if (!request.body) {
    return {
      erro: "Corpo da requisição vazio.",
      status: 400
    };
  }

  const leitor = request.body.getReader();
  const decodificador = new TextDecoder();

  let tamanho = 0;
  let conteudo = "";

  try {
    while (true) {
      const { done, value } = await leitor.read();

      if (done) break;

      tamanho += value.byteLength;

      if (tamanho > LIMITE_JSON) {
        await leitor.cancel();

        return {
          erro: "Corpo da requisição muito grande.",
          status: 413
        };
      }

      conteudo += decodificador.decode(value, {
        stream: true
      });
    }

    conteudo += decodificador.decode();

    return {
      dados: JSON.parse(conteudo)
    };

  } catch {
    return {
      erro: "JSON inválido ou leitura interrompida.",
      status: 400
    };
  }
}

// REGISTRAR AUDITORIA

function prepararAuditoria(env, ator, acao, alvo, detalhes) {
  return env.DB.prepare(`
    INSERT INTO admin_audit_logs (
      actor_id,
      action,
      target_id,
      details
    ) VALUES (?, ?, ?, ?)
  `).bind(
    ator,
    acao,
    alvo || null,
    JSON.stringify(detalhes || {})
  );
}

// VERIFICAR FUNDADOR

function ehFundador(usuario) {
  return Array.isArray(usuario?.cargos) &&
    usuario.cargos.some(c => c.chave === "fundador");
}

// CONSULTAR EQUIPE

async function listarEquipe(request, env) {
  const acesso = await exigirPermissao(
    request,
    env,
    "team.manage"
  );

  if (!acesso.permitido) {
    return acesso.response;
  }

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

// ADICIONAR INTEGRANTE OU ATRIBUIR CARGO

async function adicionarIntegrante(request, env) {
  const acesso = await exigirPermissao(
    request,
    env,
    "roles.assign"
  );

  if (!acesso.permitido) {
    return acesso.response;
  }

  if (!origemPermitida(request)) {
    return resposta({
      sucesso: false,
      erro: "Origem não autorizada."
    }, 403);
  }

  if (!ehFundador(acesso.usuario)) {
    return resposta({
      sucesso: false,
      erro: "Somente Fundadores podem gerenciar cargos."
    }, 403);
  }

  // VALIDAR TIPO DE CONTEÚDO

  const tipoConteudo = request.headers
    .get("Content-Type") || "";

  const mime = tipoConteudo
    .toLowerCase()
    .split(";")[0]
    .trim();

  if (mime !== "application/json") {
    return resposta({
      sucesso: false,
      erro: "O conteúdo precisa ser JSON."
    }, 415);
  }

  // LER JSON LIMITADO

  const leitura = await lerJsonLimitado(request);

  if (leitura.erro) {
    return resposta({
      sucesso: false,
      erro: leitura.erro
    }, leitura.status);
  }

  const dados = leitura.dados;

  if (
    !dados ||
    typeof dados !== "object" ||
    Array.isArray(dados)
  ) {
    return resposta({
      sucesso: false,
      erro: "Dados inválidos."
    }, 400);
  }

  // VALIDAR TIPOS

  if (
    typeof dados.discord_id !== "string" ||
    typeof dados.role_key !== "string" ||
    (
      dados.username !== undefined &&
      typeof dados.username !== "string"
    )
  ) {
    return resposta({
      sucesso: false,
      erro: "Os campos enviados possuem tipos inválidos."
    }, 400);
  }

  const discordId = dados.discord_id.trim();
  const username = (dados.username || "").trim();
  const roleKey = dados.role_key.trim();

  // VALIDAR DADOS

  if (!/^\d{17,20}$/.test(discordId)) {
    return resposta({
      sucesso: false,
      erro: "ID Discord inválido."
    }, 400);
  }

  if (username.length > 100) {
    return resposta({
      sucesso: false,
      erro: "Nome de usuário muito longo."
    }, 400);
  }

  if (!roleKey || roleKey.length > 50) {
    return resposta({
      sucesso: false,
      erro: "Cargo inválido."
    }, 400);
  }

  // PROTEGER CARGOS ESPECIAIS

  if (CARGOS_PROTEGIDOS.has(roleKey)) {
    return resposta({
      sucesso: false,
      erro: "Esse cargo é protegido e não pode ser atribuído por esta rota."
    }, 403);
  }

  try {
    // VERIFICAR CARGO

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

    // VERIFICAR INTEGRANTE

    const existente = await env.DB.prepare(`
      SELECT discord_id, username, active
      FROM admin_users
      WHERE discord_id = ?
      LIMIT 1
    `).bind(discordId).first();

    if (existente && existente.active !== 1) {
      return resposta({
        sucesso: false,
        erro: "Essa conta está desativada. Reative-a antes de atribuir novos cargos."
      }, 409);
    }

    // VERIFICAR CARGO JÁ EXISTENTE

    const cargoExistente = await env.DB.prepare(`
      SELECT 1
      FROM admin_user_roles
      WHERE discord_id = ?
        AND role_key = ?
      LIMIT 1
    `).bind(discordId, roleKey).first();

    if (cargoExistente) {
      return resposta({
        sucesso: false,
        erro: "Essa pessoa já possui esse cargo."
      }, 409);
    }

    // PREPARAR OPERAÇÕES

    const operacoes = [];

    if (!existente) {
      operacoes.push(
        env.DB.prepare(`
          INSERT OR IGNORE INTO admin_users (
            discord_id,
            username,
            role,
            active
          ) VALUES (?, ?, ?, 1)
        `).bind(
          discordId,
          username || "Usuário Discord",
          roleKey
        )
      );

    } else if (username) {
      operacoes.push(
        env.DB.prepare(`
          UPDATE admin_users
          SET username = ?
          WHERE discord_id = ?
            AND active = 1
        `).bind(
          username,
          discordId
        )
      );
    }

    // ATRIBUIR CARGO SEM DUPLICAR

    const indiceCargo = operacoes.length;

    operacoes.push(
      env.DB.prepare(`
        INSERT OR IGNORE INTO admin_user_roles (
          discord_id,
          role_key,
          assigned_by
        )
        SELECT ?, ?, ?
        WHERE EXISTS (
          SELECT 1
          FROM admin_users
          WHERE discord_id = ?
            AND active = 1
        )
        AND NOT EXISTS (
          SELECT 1
          FROM admin_user_roles
          WHERE discord_id = ?
            AND role_key = ?
        )
      `).bind(
        discordId,
        roleKey,
        acesso.usuario.discord_id,
        discordId,
        discordId,
        roleKey
      )
    );

    // AUDITORIA APENAS SE O CARGO FOI INSERIDO

    operacoes.push(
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
        acesso.usuario.discord_id,
        existente
          ? "team.role_added"
          : "team.member_added",
        discordId,
        JSON.stringify({
          role_key: roleKey,
          role_name: cargo.display_name,
          username:
            username ||
            existente?.username ||
            "Usuário Discord"
        })
      )
    );

    // EXECUTAR OPERAÇÕES ATOMICAMENTE

    const resultados = await env.DB.batch(operacoes);

    const resultadoCargo = resultados?.[indiceCargo];

    if (resultadoCargo?.meta?.changes !== 1) {
      return resposta({
        sucesso: false,
        erro: "O cargo já existe ou a conta foi alterada. Atualize a equipe e tente novamente."
      }, 409);
    }

    return resposta({
      sucesso: true,
      mensagem: existente
        ? "Cargo atribuído ao integrante."
        : "Integrante cadastrado com sucesso."
    }, existente ? 200 : 201);

  } catch (erro) {
    console.error(
      "Erro ao gerenciar integrante:",
      erro
    );

    return resposta({
      sucesso: false,
      erro: "Não foi possível concluir a operação."
    }, 500);
  }
}

// ROTEADOR

export async function teamRoute(request, env) {
  const url = new URL(request.url);

  if (url.pathname !== "/api/team") {
    return resposta({
      sucesso: false,
      erro: "Rota não encontrada."
    }, 404);
  }

  if (request.method === "GET") {
    return listarEquipe(request, env);
  }

  if (request.method === "POST") {
    return adicionarIntegrante(request, env);
  }

  return resposta({
    sucesso: false,
    erro: "Método não permitido."
  }, 405);
}

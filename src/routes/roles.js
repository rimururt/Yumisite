
import { verificarSessao } from "../utils/discord_auth.js";

const CARGOS_PROTEGIDOS = new Set(["fundador", "desenvolvedor"]);

const CARGOS_SOLICITANTES = new Set([
  "admin_site",
  "desenvolvedor",
  "fundador"
]);

const PERMISSOES_PERMITIDAS = new Set([
  "panel.access",
  "logs.view",
  "audit.view",
  "feedback.manage",
  "reports.view",
  "reports.manage",
  "suggestions.manage",
  "site.monitor",
  "site.settings",
  "technical.manage",
  "roles.request"
]);

const LIMITE_CORPO = 16000;
const LIMITE_LISTAGEM = 100;

function resposta(dados, status = 200) {
  return new Response(JSON.stringify(dados), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store"
    }
  });
}

function texto(valor, limite = 200) {
  return String(valor ?? "").trim().slice(0, limite);
}

function validarChaveCargo(valor) {
  const chave = texto(valor, 40).toLowerCase();

  if (!/^[a-z][a-z0-9_]{2,39}$/.test(chave)) return null;
  if (CARGOS_PROTEGIDOS.has(chave)) return null;

  return chave;
}

function normalizarCargo(dados) {
  if (!dados || typeof dados !== "object" || Array.isArray(dados)) {
    return null;
  }

  const display_name = texto(dados.display_name, 80);
  const description = texto(dados.description, 500);

  if (!display_name) return null;

  const recebidas = Array.isArray(dados.permissions)
    ? dados.permissions.map(item => texto(item, 100))
    : [];

  if (recebidas.some(item => !PERMISSOES_PERMITIDAS.has(item))) {
    return null;
  }

  return {
    display_name,
    description,
    permissions: [...new Set(recebidas)]
  };
}

function validarPermissoesDoCargo(roleKey, cargo) {
  if (!cargo) return true;

  if (
    cargo.permissions.includes("roles.request") &&
    !CARGOS_SOLICITANTES.has(roleKey)
  ) {
    return false;
  }

  if (
    CARGOS_SOLICITANTES.has(roleKey) &&
    !cargo.permissions.includes("roles.request")
  ) {
    return false;
  }

  return true;
}

async function lerJson(request) {
  const tamanho = Number(request.headers.get("content-length") || 0);

  if (tamanho > LIMITE_CORPO) return null;

  try {
    const corpo = await request.text();

    if (corpo.length > LIMITE_CORPO) return null;

    const dados = JSON.parse(corpo);

    if (!dados || typeof dados !== "object" || Array.isArray(dados)) {
      return null;
    }

    return dados;
  } catch {
    return null;
  }
}

function origemPermitida(request, env) {
  const origin = request.headers.get("Origin");

  if (!origin) return true;

  const permitidas = new Set();

  try {
    permitidas.add(new URL(request.url).origin);
  } catch {}

  if (env.SITE_URL) {
    try {
      permitidas.add(new URL(env.SITE_URL).origin);
    } catch {}
  }

  return permitidas.has(origin);
}

function idsFundadores(env) {
  return String(env.YUMI_FOUNDER_IDS || "")
    .split(",")
    .map(id => id.trim())
    .filter(id => /^\d{17,20}$/.test(id));
}

async function autenticar(request, env) {
  try {
    const sessao = await verificarSessao(request, env);
    return sessao?.discord_id ? sessao : null;
  } catch {
    return null;
  }
}

function temPermissao(sessao, permissao) {
  return Array.isArray(sessao?.permissoes) &&
    sessao.permissoes.includes(permissao);
}

function ehFundadorAutorizado(sessao, env) {
  const possuiCargo = Array.isArray(sessao?.cargos) &&
    sessao.cargos.some(cargo =>
      cargo.chave === "fundador" || cargo.role_key === "fundador"
    );

  return possuiCargo &&
    idsFundadores(env).includes(String(sessao.discord_id));
}

async function listar(request, env, sessao) {
  const fundador = ehFundadorAutorizado(sessao, env);

  if (!fundador && !temPermissao(sessao, "roles.request")) {
    return resposta({
      sucesso: false,
      erro: "Você não tem permissão para visualizar solicitações de cargos."
    }, 403);
  }

  const resultado = await env.DB.prepare(`
    SELECT
      id,
      request_type AS tipo,
      role_key,
      request_data,
      status,
      requested_by,
      reviewed_by,
      review_note,
      created_at,
      reviewed_at
    FROM role_change_requests
    WHERE (? = 1 OR requested_by = ?)
    ORDER BY
      CASE WHEN status = 'pendente' THEN 0 ELSE 1 END,
      created_at DESC
    LIMIT ?
  `).bind(
    fundador ? 1 : 0,
    String(sessao.discord_id),
    LIMITE_LISTAGEM
  ).all();

  const pedidos = (resultado.results || []).map(item => {
    let dados = {};

    try {
      dados = JSON.parse(item.request_data || "{}");
    } catch {}

    return {
      id: item.id,
      tipo: item.tipo,
      role_key: item.role_key,
      dados,
      status: item.status,
      requested_by: item.requested_by,
      solicitante: item.requested_by || "Usuário",
      reviewed_by: item.reviewed_by,
      nota: item.review_note,
      criado_em: item.created_at,
      reviewed_at: item.reviewed_at
    };
  });

  return resposta({
    sucesso: true,
    pedidos,
    solicitacoes: pedidos,
    fundador
  });
}

async function solicitar(request, env, sessao) {
  if (!temPermissao(sessao, "roles.request")) {
    return resposta({
      sucesso: false,
      erro: "Você não tem permissão para enviar solicitações de alterações de cargos. Somente Administradores do Site, Desenvolvedores e Fundadores podem solicitar."
    }, 403);
  }

  const dados = await lerJson(request);

  if (!dados) {
    return resposta({ sucesso: false, erro: "Dados inválidos." }, 400);
  }

  const tipo = texto(dados.tipo, 20);
  const role_key = validarChaveCargo(dados.role_key);
  const cargo = tipo === "delete" ? null : normalizarCargo(dados);

  if (!["create", "update", "delete"].includes(tipo)) {
    return resposta({ sucesso: false, erro: "Tipo inválido." }, 400);
  }

  if (!role_key) {
    return resposta({
      sucesso: false,
      erro: "Chave inválida ou cargo protegido."
    }, 400);
  }

  if (tipo !== "delete" && !cargo) {
    return resposta({
      sucesso: false,
      erro: "Dados do cargo inválidos."
    }, 400);
  }

  if (tipo === "delete" && role_key === "admin_site") {
    return resposta({
      sucesso: false,
      erro: "O cargo Administrador do Site não pode ser excluído."
    }, 403);
  }

  if (!validarPermissoesDoCargo(role_key, cargo)) {
    return resposta({
      sucesso: false,
      erro: "A permissão de solicitar alterações só pode ser atribuída a Administrador do Site, Desenvolvedor e Fundador."
    }, 400);
  }

  const existente = await env.DB.prepare(`
    SELECT role_key
    FROM admin_roles
    WHERE role_key = ?
    LIMIT 1
  `).bind(role_key).first();

  if (tipo === "create" && existente) {
    return resposta({ sucesso: false, erro: "Esse cargo já existe." }, 409);
  }

  if (tipo !== "create" && !existente) {
    return resposta({ sucesso: false, erro: "Cargo não encontrado." }, 404);
  }

  const pendente = await env.DB.prepare(`
    SELECT id
    FROM role_change_requests
    WHERE role_key = ? AND status = 'pendente'
    LIMIT 1
  `).bind(role_key).first();

  if (pendente) {
    return resposta({
      sucesso: false,
      erro: "Já existe uma solicitação pendente para esse cargo."
    }, 409);
  }

  try {
    const ator = String(sessao.discord_id);
    const requestData = JSON.stringify(
      tipo === "delete" ? {} : cargo
    );

    await env.DB.batch([
      env.DB.prepare(`
        INSERT INTO role_change_requests (
          request_type,
          role_key,
          request_data,
          requested_by
        )
        VALUES (?, ?, ?, ?)
      `).bind(tipo, role_key, requestData, ator),

      env.DB.prepare(`
        INSERT INTO admin_audit_logs (
          actor_id,
          action,
          target_id,
          details
        )
        SELECT
          ?,
          'role.request.created',
          CAST(id AS TEXT),
          ?
        FROM role_change_requests
        WHERE role_key = ?
          AND requested_by = ?
          AND status = 'pendente'
      `).bind(
        ator,
        JSON.stringify({ tipo, role_key }),
        role_key,
        ator
      )
    ]);

    const pedidoCriado = await env.DB.prepare(`
      SELECT id
      FROM role_change_requests
      WHERE role_key = ?
        AND requested_by = ?
        AND status = 'pendente'
      ORDER BY id DESC
      LIMIT 1
    `).bind(role_key, ator).first();

    return resposta({
      sucesso: true,
      mensagem: "Solicitação enviada para análise de um Fundador.",
      id: pedidoCriado?.id ?? null
    }, 201);

  } catch (erro) {
    const mensagem = String(erro?.message || "").toLowerCase();

    if (
      mensagem.includes("unique") ||
      mensagem.includes("constraint")
    ) {
      return resposta({
        sucesso: false,
        erro: "Já existe uma solicitação pendente para esse cargo."
      }, 409);
    }

    console.error("Erro ao criar solicitação de cargo:", erro);

    return resposta({
      sucesso: false,
      erro: "Não foi possível registrar a solicitação."
    }, 500);
  }
}

function verificarEstado(env, id, status, ator) {
  return env.DB.prepare(`
    INSERT INTO role_change_requests (
      id,
      request_type,
      role_key,
      request_data,
      status,
      requested_by
    )
    SELECT
      COALESCE(
        (SELECT id FROM role_change_requests WHERE id = ?),
        -1
      ),
      'create',
      '__guard__',
      '{}',
      'INVALID',
      '__guard__'
    WHERE NOT EXISTS (
      SELECT 1
      FROM role_change_requests
      WHERE id = ?
        AND status = ?
        AND COALESCE(reviewed_by, '') = ?
    )
  `).bind(id, id, status, ator);
}

async function revisar(request, env, sessao) {
  if (!ehFundadorAutorizado(sessao, env)) {
    return resposta({
      sucesso: false,
      erro: "Apenas fundadores autorizados podem aprovar ou rejeitar solicitações."
    }, 403);
  }

  const dados = await lerJson(request);

  if (!dados) {
    return resposta({ sucesso: false, erro: "Dados inválidos." }, 400);
  }

  const id = Number(dados.id);
  const decisao = texto(dados.decisao, 20);
  const nota = texto(dados.nota, 500);
  const ator = String(sessao.discord_id);

  if (!Number.isSafeInteger(id) || id <= 0) {
    return resposta({ sucesso: false, erro: "Identificador inválido." }, 400);
  }

  if (!["aprovada", "rejeitada"].includes(decisao)) {
    return resposta({ sucesso: false, erro: "Decisão inválida." }, 400);
  }

  const pedido = await env.DB.prepare(`
    SELECT *
    FROM role_change_requests
    WHERE id = ?
    LIMIT 1
  `).bind(id).first();

  if (!pedido) {
    return resposta({ sucesso: false, erro: "Solicitação não encontrada." }, 404);
  }

  if (pedido.status !== "pendente") {
    return resposta({ sucesso: false, erro: "Solicitação já revisada." }, 409);
  }

  if (String(pedido.requested_by) === ator) {
    return resposta({
      sucesso: false,
      erro: "Você não pode revisar sua própria solicitação."
    }, 403);
  }

  const roleKey = validarChaveCargo(pedido.role_key);

  if (!roleKey) {
    return resposta({
      sucesso: false,
      erro: "Chave inválida ou cargo protegido."
    }, 400);
  }

  let propostaOriginal;

  try {
    propostaOriginal = JSON.parse(pedido.request_data || "{}");
  } catch {
    return resposta({ sucesso: false, erro: "Dados corrompidos." }, 400);
  }

  try {
    if (decisao === "rejeitada") {
      await env.DB.batch([
        env.DB.prepare(`
          UPDATE role_change_requests
          SET status = 'rejeitada',
              reviewed_by = ?,
              review_note = ?,
              reviewed_at = CURRENT_TIMESTAMP
          WHERE id = ?
            AND status = 'pendente'
            AND requested_by <> ?
        `).bind(ator, nota, id, ator),

        verificarEstado(env, id, "rejeitada", ator),

        env.DB.prepare(`
          INSERT INTO admin_audit_logs (
            actor_id,
            action,
            target_id,
            details
          )
          VALUES (?, 'role.request.rejected', ?, ?)
        `).bind(
          ator,
          String(id),
          JSON.stringify({ role_key: roleKey, nota })
        )
      ]);

      return resposta({
        sucesso: true,
        mensagem: "Solicitação rejeitada."
      });
    }

    const proposta =
      dados.proposta_revisada &&
      typeof dados.proposta_revisada === "object" &&
      !Array.isArray(dados.proposta_revisada)
        ? dados.proposta_revisada
        : propostaOriginal;

    if (!["create", "update", "delete"].includes(pedido.request_type)) {
      return resposta({ sucesso: false, erro: "Tipo desconhecido." }, 400);
    }

    const cargo = pedido.request_type === "delete"
      ? null
      : normalizarCargo(proposta);

    if (pedido.request_type !== "delete" && !cargo) {
      return resposta({
        sucesso: false,
        erro: "Proposta inválida ou com permissões não permitidas."
      }, 400);
    }

    if (
      pedido.request_type === "delete" &&
      roleKey === "admin_site"
    ) {
      return resposta({
        sucesso: false,
        erro: "O cargo Administrador do Site não pode ser excluído."
      }, 403);
    }

    if (!validarPermissoesDoCargo(roleKey, cargo)) {
      return resposta({
        sucesso: false,
        erro: "A permissão de solicitar alterações só pode ser atribuída a Administrador do Site, Desenvolvedor e Fundador."
      }, 400);
    }

    const comandos = [];

    if (pedido.request_type === "create") {
      comandos.push(env.DB.prepare(`
        INSERT INTO admin_roles (
          role_key,
          display_name,
          description
        )
        SELECT ?, ?, ?
        WHERE EXISTS (
          SELECT 1
          FROM role_change_requests
          WHERE id = ?
            AND status = 'pendente'
            AND requested_by <> ?
        )
      `).bind(
        roleKey,
        cargo.display_name,
        cargo.description,
        id,
        ator
      ));
    }

    if (pedido.request_type === "update") {
      comandos.push(env.DB.prepare(`
        UPDATE admin_roles
        SET display_name = ?,
            description = ?
        WHERE role_key = ?
          AND EXISTS (
            SELECT 1
            FROM role_change_requests
            WHERE id = ?
              AND status = 'pendente'
              AND requested_by <> ?
          )
      `).bind(
        cargo.display_name,
        cargo.description,
        roleKey,
        id,
        ator
      ));
    }

    if (pedido.request_type === "delete") {
      comandos.push(env.DB.prepare(`
        DELETE FROM admin_roles
        WHERE role_key = ?
          AND NOT EXISTS (
            SELECT 1
            FROM admin_user_roles
            WHERE role_key = ?
          )
          AND EXISTS (
            SELECT 1
            FROM role_change_requests
            WHERE id = ?
              AND status = 'pendente'
              AND requested_by <> ?
          )
      `).bind(roleKey, roleKey, id, ator));
    }

    let condicaoCargo;

    if (pedido.request_type === "delete") {
      condicaoCargo = `
        NOT EXISTS (
          SELECT 1 FROM admin_roles WHERE role_key = ?
        )
      `;
    } else {
      condicaoCargo = `
        EXISTS (
          SELECT 1
          FROM admin_roles
          WHERE role_key = ?
            AND display_name = ?
            AND description = ?
        )
      `;
    }

    if (pedido.request_type === "delete") {
      comandos.push(env.DB.prepare(`
        UPDATE role_change_requests
        SET status = 'aprovada',
            reviewed_by = ?,
            review_note = ?,
            reviewed_at = CURRENT_TIMESTAMP
        WHERE id = ?
          AND status = 'pendente'
          AND requested_by <> ?
          AND ${condicaoCargo}
      `).bind(ator, nota, id, ator, roleKey));
    } else {
      comandos.push(env.DB.prepare(`
        UPDATE role_change_requests
        SET status = 'aprovada',
            reviewed_by = ?,
            review_note = ?,
            reviewed_at = CURRENT_TIMESTAMP
        WHERE id = ?
          AND status = 'pendente'
          AND requested_by <> ?
          AND ${condicaoCargo}
      `).bind(
        ator,
        nota,
        id,
        ator,
        roleKey,
        cargo.display_name,
        cargo.description
      ));
    }

    comandos.push(verificarEstado(env, id, "aprovada", ator));

    if (pedido.request_type !== "delete") {
      comandos.push(env.DB.prepare(`
        DELETE FROM admin_role_permissions
        WHERE role_key = ?
          AND EXISTS (
            SELECT 1
            FROM role_change_requests
            WHERE id = ?
              AND status = 'aprovada'
              AND reviewed_by = ?
          )
      `).bind(roleKey, id, ator));

      for (const permissao of cargo.permissions) {
        comandos.push(env.DB.prepare(`
          INSERT INTO admin_role_permissions (
            role_key,
            permission_key
          )
          SELECT ?, ?
          WHERE EXISTS (
            SELECT 1
            FROM role_change_requests
            WHERE id = ?
              AND status = 'aprovada'
              AND reviewed_by = ?
          )
        `).bind(roleKey, permissao, id, ator));
      }
    }

    comandos.push(env.DB.prepare(`
      INSERT INTO admin_audit_logs (
        actor_id,
        action,
        target_id,
        details
      )
      SELECT ?, 'role.request.approved', ?, ?
      WHERE EXISTS (
        SELECT 1
        FROM role_change_requests
        WHERE id = ?
          AND status = 'aprovada'
          AND reviewed_by = ?
      )
    `).bind(
      ator,
      String(id),
      JSON.stringify({
        tipo: pedido.request_type,
        role_key: roleKey,
        nota
      }),
      id,
      ator
    ));

    await env.DB.batch(comandos);

    return resposta({
      sucesso: true,
      mensagem: "Solicitação aprovada e cargo atualizado."
    });

  } catch (erro) {
    console.error("Erro ao revisar solicitação:", erro);

    return resposta({
      sucesso: false,
      erro: "A revisão falhou. A operação foi revertida."
    }, 409);
  }
}

export async function rolesRoute(request, env) {
  if (!origemPermitida(request, env)) {
    return resposta({ sucesso: false, erro: "Origem não permitida." }, 403);
  }

  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204 });
  }

  if (!["GET", "POST"].includes(request.method)) {
    return resposta({ sucesso: false, erro: "Método não permitido." }, 405);
  }

  const sessao = await autenticar(request, env);

  if (!sessao) {
    return resposta({
      sucesso: false,
      erro: "Sessão inválida ou expirada."
    }, 401);
  }

  try {
    if (request.method === "GET") {
      return await listar(request, env, sessao);
    }

    const dados = await lerJson(request);

    if (!dados) {
      return resposta({ sucesso: false, erro: "Dados inválidos." }, 400);
    }

    const novaRequest = new Request(request.url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(dados)
    });

    if (dados.acao === "solicitar") {
      return await solicitar(novaRequest, env, sessao);
    }

    if (dados.acao === "revisar") {
      return await revisar(novaRequest, env, sessao);
    }

    return resposta({ sucesso: false, erro: "Ação desconhecida." }, 400);

  } catch (erro) {
    console.error("Erro ao processar cargos:", erro);

    return resposta({
      sucesso: false,
      erro: "Erro interno ao processar cargos."
    }, 500);
  }
}

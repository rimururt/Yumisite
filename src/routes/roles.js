import { verificarSessao } from "../utils/discord_auth.js";

const CARGOS_PROTEGIDOS = new Set([
  "fundador",
  "desenvolvedor"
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

const TAMANHO_MAXIMO_CORPO = 16000;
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

  if (!/^[a-z][a-z0-9_]{2,39}$/.test(chave)) {
    return null;
  }

  if (CARGOS_PROTEGIDOS.has(chave)) {
    return null;
  }

  return chave;
}

function normalizarCargo(dados) {
  if (!dados || typeof dados !== "object" || Array.isArray(dados)) {
    return null;
  }

  const display_name = texto(dados.display_name, 80);
  const description = texto(dados.description, 500);

  if (!display_name) return null;

  const permissoesRecebidas = Array.isArray(dados.permissions)
    ? dados.permissions
    : [];

  const permissions = [...new Set(
    permissoesRecebidas
      .map((item) => texto(item, 100))
      .filter((item) => PERMISSOES_PERMITIDAS.has(item))
  )];

  return {
    display_name,
    description,
    permissions
  };
}

async function lerJson(request) {
  const tamanho = Number(request.headers.get("content-length") || 0);

  if (tamanho > TAMANHO_MAXIMO_CORPO) {
    return null;
  }

  try {
    const corpo = await request.text();

    if (corpo.length > TAMANHO_MAXIMO_CORPO) {
      return null;
    }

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
    .map((id) => id.trim())
    .filter((id) => /^\d{17,20}$/.test(id));
}

async function autenticar(request, env) {
  try {
    const sessao = await verificarSessao(request, env);

    if (!sessao?.discord_id) {
      return null;
    }

    return sessao;
  } catch {
    return null;
  }
}

function temPermissao(sessao, permissao) {
  return Array.isArray(sessao?.permissoes) &&
    sessao.permissoes.includes(permissao);
}

function ehFundadorAutorizado(sessao, env) {
  const autorizados = idsFundadores(env);

  const possuiCargo = Array.isArray(sessao?.cargos) &&
    sessao.cargos.some((cargo) => cargo.chave === "fundador");

  return possuiCargo && autorizados.includes(String(sessao.discord_id));
}

async function registrarAuditoria(
  env,
  atorId,
  acao,
  alvoId,
  detalhes
) {
  await env.DB.prepare(`
    INSERT INTO admin_audit_logs (
      actor_id,
      action,
      target_id,
      details
    )
    VALUES (?, ?, ?, ?)
  `).bind(
    String(atorId),
    texto(acao, 100),
    alvoId ? String(alvoId) : null,
    JSON.stringify(detalhes ?? {})
  ).run();
}
async function listar(request, env, sessao) {
  const fundador = ehFundadorAutorizado(sessao, env);
  const permissao = temPermissao(sessao, "roles.request");

  if (!fundador && !permissao) {
    return resposta({ sucesso: false, erro: "Sem permissão." }, 403);
  }

  const resultado = await env.DB.prepare(`
    SELECT
      r.id,
      r.request_type AS tipo,
      r.role_key,
      r.request_data,
      r.status,
      r.requested_by,
      r.reviewed_by,
      r.review_note,
      r.created_at,
      r.reviewed_at,
      COALESCE(u.username, r.requested_by) AS solicitante
    FROM role_change_requests r
    LEFT JOIN admin_users u
      ON u.discord_id = r.requested_by
    WHERE (? = 1 OR r.requested_by = ?)
    ORDER BY
      CASE WHEN r.status = 'pendente' THEN 0 ELSE 1 END,
      r.created_at DESC
    LIMIT ?
  `).bind(
    fundador ? 1 : 0,
    String(sessao.discord_id),
    LIMITE_LISTAGEM
  ).all();

  const pedidos = (resultado.results || []).map((item) => {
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
      solicitante: item.solicitante || item.requested_by || "Usuário",
      reviewed_by: item.reviewed_by,
      nota: item.review_note,
      criado_em: item.created_at,
      reviewed_at: item.reviewed_at
    };
  });

  return resposta({
    sucesso: true,
    pedidos,
    fundador
  });
}

async function solicitar(request, env, sessao) {
  if (!temPermissao(sessao, "roles.request")) {
    return resposta({ sucesso: false, erro: "Sem permissão para solicitar alterações." }, 403);
  }

  const dados = await lerJson(request);

  if (!dados) {
    return resposta({ sucesso: false, erro: "Dados inválidos." }, 400);
  }

  const tipo = texto(dados.tipo, 20);
  const role_key = validarChaveCargo(dados.role_key);
  const cargo = normalizarCargo(dados);

  if (!["create", "update", "delete"].includes(tipo)) {
    return resposta({ sucesso: false, erro: "Tipo de solicitação inválido." }, 400);
  }

  if (!role_key) {
    return resposta({ sucesso: false, erro: "Chave de cargo inválida ou protegida." }, 400);
  }

  if (tipo !== "delete" && !cargo) {
    return resposta({ sucesso: false, erro: "Dados do cargo inválidos." }, 400);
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

  if ((tipo === "update" || tipo === "delete") && !existente) {
    return resposta({ sucesso: false, erro: "Cargo não encontrado." }, 404);
  }

  const pendente = await env.DB.prepare(`
    SELECT id
    FROM role_change_requests
    WHERE role_key = ?
      AND status = 'pendente'
    LIMIT 1
  `).bind(role_key).first();

  if (pendente) {
    return resposta({
      sucesso: false,
      erro: "Já existe uma solicitação pendente para esse cargo."
    }, 409);
  }

  const request_data = tipo === "delete"
    ? {}
    : cargo;

  const insercao = await env.DB.prepare(`
    INSERT INTO role_change_requests (
      request_type,
      role_key,
      request_data,
      requested_by
    )
    VALUES (?, ?, ?, ?)
  `).bind(
    tipo,
    role_key,
    JSON.stringify(request_data),
    String(sessao.discord_id)
  ).run();

  const id = insercao.meta?.last_row_id ?? null;

  try {
    await registrarAuditoria(
      env,
      sessao.discord_id,
      "role.request.created",
      id,
      {
        tipo,
        role_key
      }
    );
  } catch {
    // A solicitação permanece registrada mesmo se a auditoria falhar.
  }

  return resposta({
    sucesso: true,
    mensagem: "Solicitação enviada para análise.",
    id
  }, 201);
}
async function revisar(request, env, sessao) {
  if (!ehFundadorAutorizado(sessao, env)) {
    return resposta({ sucesso: false, erro: "Apenas fundadores autorizados podem revisar solicitações." }, 403);
  }

  const dados = await lerJson(request);

  if (!dados) {
    return resposta({ sucesso: false, erro: "Dados inválidos." }, 400);
  }

  const id = Number(dados.id);
  const decisao = texto(dados.decisao, 20);
  const nota = texto(dados.nota, 500);

  if (!Number.isSafeInteger(id) || id <= 0) {
    return resposta({ sucesso: false, erro: "Identificador inválido." }, 400);
  }

  if (!["aprovada", "rejeitada"].includes(decisao)) {
    return resposta({ sucesso: false, erro: "Decisão inválida." }, 400);
  }

  const pedido = await env.DB.prepare(`
    SELECT
      id,
      request_type,
      role_key,
      request_data,
      status,
      requested_by
    FROM role_change_requests
    WHERE id = ?
    LIMIT 1
  `).bind(id).first();

  if (!pedido) {
    return resposta({ sucesso: false, erro: "Solicitação não encontrada." }, 404);
  }

  if (pedido.status !== "pendente") {
    return resposta({ sucesso: false, erro: "Essa solicitação já foi revisada." }, 409);
  }

  if (String(pedido.requested_by) === String(sessao.discord_id)) {
    return resposta({ sucesso: false, erro: "Você não pode revisar sua própria solicitação." }, 403);
  }

  const roleKey = validarChaveCargo(pedido.role_key);

  if (!roleKey) {
    return resposta({ sucesso: false, erro: "Essa solicitação contém uma chave de cargo inválida ou protegida." }, 400);
  }

  let proposta;

  try {
    proposta = JSON.parse(pedido.request_data || "{}");
  } catch {
    return resposta({ sucesso: false, erro: "Os dados da solicitação estão corrompidos." }, 400);
  }

  if (decisao === "rejeitada") {
    const resultado = await env.DB.batch([
      env.DB.prepare(`
        UPDATE role_change_requests
        SET
          status = 'rejeitada',
          reviewed_by = ?,
          review_note = ?,
          reviewed_at = CURRENT_TIMESTAMP
        WHERE id = ?
          AND status = 'pendente'
          AND requested_by <> ?
      `).bind(
        String(sessao.discord_id),
        nota,
        id,
        String(sessao.discord_id)
      ),

      env.DB.prepare(`
        INSERT INTO admin_audit_logs (
          actor_id,
          action,
          target_id,
          details
        )
        SELECT ?, 'role.request.rejected', ?, ?
        WHERE changes() = 1
      `).bind(
        String(sessao.discord_id),
        String(id),
        JSON.stringify({ role_key: roleKey, nota })
      )
    ]);

    if (!resultado[0]?.meta?.changes) {
      return resposta({ sucesso: false, erro: "A solicitação já foi alterada. Atualize a página." }, 409);
    }

    return resposta({
      sucesso: true,
      mensagem: "Solicitação rejeitada."
    });
  }

  const cargo = normalizarCargo(proposta);

  if (pedido.request_type !== "delete" && !cargo) {
    return resposta({ sucesso: false, erro: "A proposta do cargo é inválida." }, 400);
  }

  if (!["create", "update", "delete"].includes(pedido.request_type)) {
    return resposta({ sucesso: false, erro: "Tipo de solicitação desconhecido." }, 400);
  }

  const comandos = [];

  if (pedido.request_type === "create") {
    comandos.push(
      env.DB.prepare(`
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
        String(sessao.discord_id)
      )
    );
  }

  if (pedido.request_type === "update") {
    comandos.push(
      env.DB.prepare(`
        UPDATE admin_roles
        SET
          display_name = ?,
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
        String(sessao.discord_id)
      )
    );
  }

  if (pedido.request_type === "delete") {
    comandos.push(
      env.DB.prepare(`
        DELETE FROM admin_role_permissions
        WHERE role_key = ?
          AND EXISTS (
            SELECT 1
            FROM role_change_requests
            WHERE id = ?
              AND status = 'pendente'
              AND requested_by <> ?
          )
      `).bind(
        roleKey,
        id,
        String(sessao.discord_id)
      )
    );

    comandos.push(
      env.DB.prepare(`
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
      `).bind(
        roleKey,
        roleKey,
        id,
        String(sessao.discord_id)
      )
    );
  }

  comandos.push(
    env.DB.prepare(`
      UPDATE role_change_requests
      SET
        status = 'aprovada',
        reviewed_by = ?,
        review_note = ?,
        reviewed_at = CURRENT_TIMESTAMP
      WHERE id = ?
        AND status = 'pendente'
        AND requested_by <> ?
        AND changes() = 1
    `).bind(
      String(sessao.discord_id),
      nota,
      id,
      String(sessao.discord_id)
    )
  );

  if (pedido.request_type !== "delete") {
    comandos.push(
      env.DB.prepare(`
        DELETE FROM admin_role_permissions
        WHERE role_key = ?
          AND EXISTS (
            SELECT 1
            FROM role_change_requests
            WHERE id = ?
              AND status = 'aprovada'
              AND reviewed_by = ?
          )
      `).bind(
        roleKey,
        id,
        String(sessao.discord_id)
      )
    );

    for (const permissao of cargo.permissions) {
      comandos.push(
        env.DB.prepare(`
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
        `).bind(
          roleKey,
          permissao,
          id,
          String(sessao.discord_id)
        )
      );
    }
  }

  comandos.push(
    env.DB.prepare(`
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
      String(sessao.discord_id),
      String(id),
      JSON.stringify({
        tipo: pedido.request_type,
        role_key: roleKey,
        nota
      }),
      id,
      String(sessao.discord_id)
    )
  );

  try {
    const resultados = await env.DB.batch(comandos);
    const indiceAtualizacao = comandos.length > 0
      ? (pedido.request_type === "delete" ? 2 : 1)
      : -1;

    if (!resultados[indiceAtualizacao]?.meta?.changes) {
      return resposta({
        sucesso: false,
        erro: pedido.request_type === "delete"
          ? "Não foi possível excluir: o cargo pode estar atribuído a integrantes."
          : "Não foi possível aplicar a alteração. Verifique se o cargo já existe ou ainda está disponível."
      }, 409);
    }
  } catch (erro) {
    return resposta({
      sucesso: false,
      erro: "Não foi possível aprovar a solicitação. Nenhuma alteração foi confirmada."
    }, 409);
  }

  return resposta({
    sucesso: true,
    mensagem: "Solicitação aprovada e cargo atualizado."
  });
}
export async function rolesRoute(request, env) {
  if (!origemPermitida(request, env)) {
    return resposta({ sucesso: false, erro: "Origem não permitida." }, 403);
  }

  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204 });
  }

  if (request.method !== "GET" && request.method !== "POST") {
    return resposta({ sucesso: false, erro: "Método não permitido." }, 405);
  }

  const sessao = await autenticar(request, env);

  if (!sessao) {
    return resposta({ sucesso: false, erro: "Sessão inválida ou expirada." }, 401);
  }

  try {
    if (request.method === "GET") {
      return await listar(request, env, sessao);
    }

    const dados = await lerJson(request);

    if (!dados) {
      return resposta({ sucesso: false, erro: "Dados inválidos." }, 400);
    }

    if (dados.acao === "solicitar") {
      return await solicitar(
        new Request(request.url, {
          method: "POST",
          headers: request.headers,
          body: JSON.stringify(dados)
        }),
        env,
        sessao
      );
    }

    if (dados.acao === "revisar") {
      return await revisar(
        new Request(request.url, {
          method: "POST",
          headers: request.headers,
          body: JSON.stringify(dados)
        }),
        env,
        sessao
      );
    }

    return resposta({ sucesso: false, erro: "Ação desconhecida." }, 400);
  } catch (erro) {
    return resposta({
      sucesso: false,
      erro: "Erro interno ao processar cargos."
    }, 500);
  }
}
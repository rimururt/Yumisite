
import { verificarSessao } from "../utils/discord_auth.js";

const ROTA = "/api/admin/roles";
const LIMITE_JSON = 16_000;
const LIMITE_NOTA = 500;

const CARGOS_PROTEGIDOS = new Set([
  "fundador",
  "desenvolvedor",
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
  "roles.request",
]);

function resposta(dados, status = 200) {
  return new Response(JSON.stringify(dados), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

function origemPermitida(request, env) {
  const origem = request.headers.get("Origin");

  if (!origem) return true;

  const permitidas = String(env.SITE_URL || "")
    .split(",")
    .map((item) => item.trim().replace(/\/$/, ""))
    .filter(Boolean);

  const url = new URL(request.url);
  const origemAtual = `${url.protocol}//${url.host}`;

  return origem === origemAtual || permitidas.includes(origem);
}

function ehObjeto(valor) {
  return (
    valor !== null &&
    typeof valor === "object" &&
    !Array.isArray(valor)
  );
}

async function lerJson(request) {
  const tamanho = Number(
    request.headers.get("Content-Length") || 0
  );

  if (tamanho > LIMITE_JSON) {
    return {
      erro: "A solicitação é muito grande.",
    };
  }

  const texto = await request.text();

  if (!texto || texto.length > LIMITE_JSON) {
    return {
      erro: "Conteúdo JSON vazio ou muito grande.",
    };
  }

  try {
    const dados = JSON.parse(texto);

    if (!ehObjeto(dados)) {
      return {
        erro: "O conteúdo enviado precisa ser um objeto JSON.",
      };
    }

    return { dados };
  } catch {
    return {
      erro: "JSON inválido.",
    };
  }
}

function idsFundadores(env) {
  const ids = String(env.YUMI_FOUNDER_IDS || "")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);

  if (
    ids.length !== 2 ||
    ids.some((id) => !/^\d{17,20}$/.test(id)) ||
    new Set(ids).size !== 2
  ) {
    return [];
  }

  return ids;
}

function idFundadorPermitido(usuario, env) {
  return idsFundadores(env).includes(
    String(usuario?.discord_id || "")
  );
}

function ehFundador(usuario) {
  return Array.isArray(usuario?.cargos) &&
    usuario.cargos.some(
      (cargo) => cargo.chave === "fundador"
    );
}

async function autenticar(request, env) {
  try {
    const usuario = await verificarSessao(request, env);

    if (!usuario?.discord_id) {
      return {
        autorizado: false,
        resposta: resposta({
          sucesso: false,
          erro: "Você precisa entrar com sua conta Discord.",
        }, 401),
      };
    }

    return {
      autorizado: true,
      usuario,
    };
  } catch {
    return {
      autorizado: false,
      resposta: resposta({
        sucesso: false,
        erro: "Não foi possível validar sua sessão.",
      }, 401),
    };
  }
}

async function autenticarFundador(request, env) {
  const autenticacao = await autenticar(request, env);

  if (!autenticacao.autorizado) {
    return autenticacao;
  }

  const usuario = autenticacao.usuario;

  if (
    !ehFundador(usuario) ||
    !idFundadorPermitido(usuario, env)
  ) {
    return {
      autorizado: false,
      resposta: resposta({
        sucesso: false,
        erro: "Somente os fundadores autorizados podem revisar solicitações.",
      }, 403),
    };
  }

  return {
    autorizado: true,
    usuario,
  };
}

function validarChaveCargo(roleKey) {
  if (
    typeof roleKey !== "string" ||
    !/^[a-z][a-z0-9_]{2,39}$/.test(roleKey)
  ) {
    return false;
  }

  return !CARGOS_PROTEGIDOS.has(roleKey);
}

function normalizarCargo(dados) {
  if (!ehObjeto(dados)) {
    return {
      erro: "Dados do cargo inválidos.",
    };
  }

  const roleKey = String(dados.role_key || "")
    .trim()
    .toLowerCase();

  const nome = String(dados.display_name || "").trim();
  const descricao = String(dados.description || "").trim();

  if (!validarChaveCargo(roleKey)) {
    return {
      erro: "Identificador inválido ou protegido.",
    };
  }

  if (nome.length < 2 || nome.length > 60) {
    return {
      erro: "O nome do cargo deve ter entre 2 e 60 caracteres.",
    };
  }

  if (descricao.length > 300) {
    return {
      erro: "A descrição pode ter no máximo 300 caracteres.",
    };
  }

  if (
    !Array.isArray(dados.permissions) ||
    dados.permissions.length > PERMISSOES_PERMITIDAS.size
  ) {
    return {
      erro: "Lista de permissões inválida.",
    };
  }

  const permissoes = dados.permissions;

  if (
    permissoes.some(
      (permissao) =>
        typeof permissao !== "string" ||
        !PERMISSOES_PERMITIDAS.has(permissao)
    )
  ) {
    return {
      erro: "Uma ou mais permissões não são permitidas.",
    };
  }

  if (new Set(permissoes).size !== permissoes.length) {
    return {
      erro: "Existem permissões duplicadas.",
    };
  }

  return {
    cargo: {
      role_key: roleKey,
      display_name: nome,
      description: descricao,
      permissions: permissoes,
    },
  };
}

function validarSolicitacao(dados) {
  const tipo = String(dados.tipo || "").trim();

  if (!["create", "update", "delete"].includes(tipo)) {
    return {
      erro: "Tipo de solicitação inválido.",
    };
  }

  const roleKey = String(dados.role_key || "")
    .trim()
    .toLowerCase();

  if (!validarChaveCargo(roleKey)) {
    return {
      erro: "Identificador inválido ou protegido.",
    };
  }

  if (tipo === "delete") {
    return {
      solicitacao: {
        tipo,
        role_key: roleKey,
      },
    };
  }

  const normalizado = normalizarCargo({
    ...dados,
    role_key: roleKey,
  });

  if (normalizado.erro) {
    return normalizado;
  }

  return {
    solicitacao: {
      tipo,
      role_key: roleKey,
      ...normalizado.cargo,
    },
  };
}

async function registrarAuditoria(
  env,
  actorId,
  action,
  targetId,
  details
) {
  await env.DB.prepare(`
    INSERT INTO admin_audit_logs
      (actor_id, action, target_id, details)
    VALUES (?, ?, ?, ?)
  `).bind(
    String(actorId),
    String(action),
    targetId ? String(targetId) : null,
    JSON.stringify(details || {})
  ).run();
}

async function solicitar(env, usuario, dados) {
  if (
    !Array.isArray(usuario.permissoes) ||
    !usuario.permissoes.includes("roles.request")
  ) {
    return resposta({
      sucesso: false,
      erro: "Você não tem permissão para solicitar alterações de cargos.",
    }, 403);
  }

  const validacao = validarSolicitacao(dados);

  if (validacao.erro) {
    return resposta({
      sucesso: false,
      erro: validacao.erro,
    }, 400);
  }

  const solicitacao = validacao.solicitacao;

  const existente = await env.DB.prepare(`
    SELECT role_key
    FROM admin_roles
    WHERE role_key = ?
    LIMIT 1
  `).bind(solicitacao.role_key).first();

  if (
    solicitacao.tipo === "create" &&
    existente
  ) {
    return resposta({
      sucesso: false,
      erro: "Esse cargo já existe.",
    }, 409);
  }

  if (
    solicitacao.tipo !== "create" &&
    !existente
  ) {
    return resposta({
      sucesso: false,
      erro: "O cargo informado não existe.",
    }, 404);
  }

  const pendente = await env.DB.prepare(`
    SELECT id
    FROM role_change_requests
    WHERE role_key = ?
      AND status = 'pending'
    LIMIT 1
  `).bind(solicitacao.role_key).first();

  if (pendente) {
    return resposta({
      sucesso: false,
      erro: "Já existe uma solicitação pendente para esse cargo.",
    }, 409);
  }

  const requestData = JSON.stringify(solicitacao);

  const resultado = await env.DB.prepare(`
    INSERT INTO role_change_requests (
      request_type,
      role_key,
      request_data,
      status,
      requested_by
    )
    VALUES (?, ?, ?, 'pending', ?)
  `).bind(
    solicitacao.tipo,
    solicitacao.role_key,
    requestData,
    String(usuario.discord_id)
  ).run();

  const id = resultado.meta?.last_row_id;

  if (!id) {
    return resposta({
      sucesso: false,
      erro: "Não foi possível registrar a solicitação.",
    }, 500);
  }

  try {
    await registrarAuditoria(
      env,
      usuario.discord_id,
      "role.request",
      id,
      {
        role_key: solicitacao.role_key,
        tipo: solicitacao.tipo,
      }
    );
  } catch {
    // A solicitação permanece registrada.
  }

  return resposta({
    sucesso: true,
    mensagem: "Solicitação enviada para análise dos fundadores.",
    id,
  }, 201);
}

async function listar(env, usuario) {
  const fundador =
    ehFundador(usuario) &&
    idFundadorPermitido(usuario, env);

  const podeSolicitar =
    Array.isArray(usuario.permissoes) &&
    usuario.permissoes.includes("roles.request");

  if (!fundador && !podeSolicitar) {
    return resposta({
      sucesso: false,
      erro: "Você não tem permissão para visualizar solicitações.",
    }, 403);
  }

  let consulta;

  if (fundador) {
    consulta = env.DB.prepare(`
      SELECT
        r.id,
        r.request_type,
        r.role_key,
        r.request_data,
        r.status,
        r.requested_by,
        r.reviewed_by,
        r.review_note,
        r.created_at,
        r.reviewed_at,
        u.username AS requester_name
      FROM role_change_requests r
      LEFT JOIN admin_users u
        ON u.discord_id = r.requested_by
      ORDER BY r.created_at DESC
      LIMIT 100
    `);
  } else {
    consulta = env.DB.prepare(`
      SELECT
        r.id,
        r.request_type,
        r.role_key,
        r.request_data,
        r.status,
        r.requested_by,
        r.reviewed_by,
        r.review_note,
        r.created_at,
        r.reviewed_at,
        u.username AS requester_name
      FROM role_change_requests r
      LEFT JOIN admin_users u
        ON u.discord_id = r.requested_by
      WHERE r.requested_by = ?
      ORDER BY r.created_at DESC
      LIMIT 100
    `).bind(String(usuario.discord_id));
  }

  const resultado = await consulta.all();

  const solicitacoes = (resultado.results || []).map((item) => {
    let requestData = {};

    try {
      requestData = JSON.parse(item.request_data || "{}");
    } catch {
      requestData = {};
    }

    return {
      id: item.id,
      tipo: item.request_type,
      role_key: item.role_key,
      dados: requestData,
      status: item.status,
      requested_by: item.requested_by,
      requester_name: item.requester_name || "Usuário",
      reviewed_by: item.reviewed_by,
      review_note: item.review_note,
      created_at: item.created_at,
      reviewed_at: item.reviewed_at,
    };
  });

  return resposta({
    sucesso: true,
    solicitacoes,
  });
}

async function revisar(env, usuario, dados) {
  const id = Number(dados.id);
  const decisao = String(dados.decisao || "").trim();
  const nota = String(dados.nota || "").trim();

  if (!Number.isSafeInteger(id) || id <= 0) {
    return resposta({
      sucesso: false,
      erro: "Identificador da solicitação inválido.",
    }, 400);
  }

  if (!["aprovar", "rejeitar"].includes(decisao)) {
    return resposta({
      sucesso: false,
      erro: "Decisão inválida.",
    }, 400);
  }

  if (nota.length > LIMITE_NOTA) {
    return resposta({
      sucesso: false,
      erro: `A nota pode ter no máximo ${LIMITE_NOTA} caracteres.`,
    }, 400);
  }

  const solicitacao = await env.DB.prepare(`
    SELECT *
    FROM role_change_requests
    WHERE id = ?
    LIMIT 1
  `).bind(id).first();

  if (!solicitacao) {
    return resposta({
      sucesso: false,
      erro: "Solicitação não encontrada.",
    }, 404);
  }

  if (solicitacao.status !== "pending") {
    return resposta({
      sucesso: false,
      erro: "Essa solicitação já foi analisada.",
    }, 409);
  }

  if (
    String(solicitacao.requested_by) ===
    String(usuario.discord_id)
  ) {
    return resposta({
      sucesso: false,
      erro: "Você não pode revisar sua própria solicitação.",
    }, 403);
  }

  if (CARGOS_PROTEGIDOS.has(solicitacao.role_key)) {
    return resposta({
      sucesso: false,
      erro: "Esse cargo é protegido e não pode ser alterado por solicitações.",
    }, 403);
  }

  let proposta;

  try {
    proposta = JSON.parse(solicitacao.request_data || "{}");
  } catch {
    return resposta({
      sucesso: false,
      erro: "Os dados dessa solicitação estão inválidos.",
    }, 400);
  }

  if (
    proposta.role_key !== solicitacao.role_key ||
    proposta.tipo !== solicitacao.request_type
  ) {
    return resposta({
      sucesso: false,
      erro: "Os dados da solicitação não correspondem ao registro.",
    }, 400);
  }

  if (decisao === "rejeitar") {
    const resultado = await env.DB.prepare(`
      UPDATE role_change_requests
      SET
        status = 'rejected',
        reviewed_by = ?,
        review_note = ?,
        reviewed_at = CURRENT_TIMESTAMP
      WHERE id = ?
        AND status = 'pending'
    `).bind(
      String(usuario.discord_id),
      nota || null,
      id
    ).run();

    if (resultado.meta?.changes !== 1) {
      return resposta({
        sucesso: false,
        erro: "A solicitação já foi alterada. Atualize a página.",
      }, 409);
    }

    try {
      await registrarAuditoria(
        env,
        usuario.discord_id,
        "role.request.rejected",
        id,
        {
          role_key: solicitacao.role_key,
          tipo: solicitacao.request_type,
          solicitante: solicitacao.requested_by,
          nota,
        }
      );
    } catch {
      // A decisão já foi registrada.
    }

    return resposta({
      sucesso: true,
      mensagem: "Solicitação rejeitada.",
    });
  }

  if (solicitacao.request_type !== "delete") {
    const revisada = dados.proposta_revisada === undefined
      ? proposta
      : dados.proposta_revisada;

    const validacao = normalizarCargo({
      ...revisada,
      role_key: solicitacao.role_key,
    });

    if (validacao.erro) {
      return resposta({
        sucesso: false,
        erro: validacao.erro,
      }, 400);
    }

    proposta = {
      tipo: solicitacao.request_type,
      ...validacao.cargo,
    };
  } else if (dados.proposta_revisada !== undefined) {
    return resposta({
      sucesso: false,
      erro: "Solicitações de exclusão não aceitam alterações na proposta.",
    }, 400);
  }

  const existe = await env.DB.prepare(`
    SELECT role_key
    FROM admin_roles
    WHERE role_key = ?
    LIMIT 1
  `).bind(solicitacao.role_key).first();

  if (
    solicitacao.request_type === "create" &&
    existe
  ) {
    return resposta({
      sucesso: false,
      erro: "O cargo já existe. A solicitação não pode ser aprovada.",
    }, 409);
  }

  if (
    ["update", "delete"].includes(solicitacao.request_type) &&
    !existe
  ) {
    return resposta({
      sucesso: false,
      erro: "O cargo não existe mais.",
    }, 409);
  }

  if (solicitacao.request_type === "delete") {
    const atribuido = await env.DB.prepare(`
      SELECT discord_id
      FROM admin_user_roles
      WHERE role_key = ?
      LIMIT 1
    `).bind(solicitacao.role_key).first();

    if (atribuido) {
      return resposta({
        sucesso: false,
        erro: "Não é possível excluir um cargo que ainda possui integrantes.",
      }, 409);
    }
  }

  const comandos = [];

  comandos.push(
    env.DB.prepare(`
      UPDATE role_change_requests
      SET
        status = 'approved',
        reviewed_by = ?,
        review_note = ?,
        reviewed_at = CURRENT_TIMESTAMP
      WHERE id = ?
        AND status = 'pending'
    `).bind(
      String(usuario.discord_id),
      nota || null,
      id
    )
  );

  if (solicitacao.request_type === "create") {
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
            AND status = 'approved'
            AND reviewed_by = ?
        )
      `).bind(
        proposta.role_key,
        proposta.display_name,
        proposta.description,
        id,
        String(usuario.discord_id)
      )
    );
  }

  if (solicitacao.request_type === "update") {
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
              AND status = 'approved'
              AND reviewed_by = ?
          )
      `).bind(
        proposta.display_name,
        proposta.description,
        proposta.role_key,
        id,
        String(usuario.discord_id)
      )
    );

    comandos.push(
      env.DB.prepare(`
        DELETE FROM admin_role_permissions
        WHERE role_key = ?
          AND EXISTS (
            SELECT 1
            FROM role_change_requests
            WHERE id = ?
              AND status = 'approved'
              AND reviewed_by = ?
          )
      `).bind(
        proposta.role_key,
        id,
        String(usuario.discord_id)
      )
    );
  }

  if (
    ["create", "update"].includes(solicitacao.request_type)
  ) {
    for (const permissao of proposta.permissions) {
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
              AND status = 'approved'
              AND reviewed_by = ?
          )
        `).bind(
          proposta.role_key,
          permissao,
          id,
          String(usuario.discord_id)
        )
      );
    }
  }

  if (solicitacao.request_type === "delete") {
    comandos.push(
      env.DB.prepare(`
        DELETE FROM admin_role_permissions
        WHERE role_key = ?
          AND EXISTS (
            SELECT 1
            FROM role_change_requests
            WHERE id = ?
              AND status = 'approved'
              AND reviewed_by = ?
          )
      `).bind(
        solicitacao.role_key,
        id,
        String(usuario.discord_id)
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
              AND status = 'approved'
              AND reviewed_by = ?
          )
      `).bind(
        solicitacao.role_key,
        solicitacao.role_key,
        id,
        String(usuario.discord_id)
      )
    );
  }

  comandos.push(
    env.DB.prepare(`
      INSERT INTO admin_audit_logs (
        actor_id,
        action,
        target_id,
        details
      )
      SELECT ?, ?, ?, ?
      WHERE EXISTS (
        SELECT 1
        FROM role_change_requests
        WHERE id = ?
          AND status = 'approved'
          AND reviewed_by = ?
      )
    `).bind(
      String(usuario.discord_id),
      "role.request.approved",
      String(id),
      JSON.stringify({
        role_key: solicitacao.role_key,
        tipo: solicitacao.request_type,
        solicitante: solicitacao.requested_by,
        proposta,
      }),
      id,
      String(usuario.discord_id)
    )
  );

  try {
    const resultados = await env.DB.batch(comandos);

    if (resultados?.[0]?.meta?.changes !== 1) {
      return resposta({
        sucesso: false,
        erro: "A solicitação já foi alterada. Atualize a página.",
      }, 409);
    }

    return resposta({
      sucesso: true,
      mensagem: "Solicitação aprovada e alteração aplicada.",
    });
  } catch (erro) {
    console.error("Erro ao revisar solicitação de cargo:", erro);

    return resposta({
      sucesso: false,
      erro: "Não foi possível aplicar a alteração. Verifique se o cargo ainda está disponível.",
    }, 409);
  }
}

export async function rolesRoute(request, env) {
  const url = new URL(request.url);

  if (url.pathname !== ROTA) {
    return resposta({
      sucesso: false,
      erro: "Rota não encontrada.",
    }, 404);
  }

  if (!["GET", "POST"].includes(request.method)) {
    return resposta({
      sucesso: false,
      erro: "Método não permitido.",
    }, 405);
  }

  if (!origemPermitida(request, env)) {
    return resposta({
      sucesso: false,
      erro: "Origem não permitida.",
    }, 403);
  }

  if (request.method === "GET") {
    const autenticacao = await autenticar(request, env);

    if (!autenticacao.autorizado) {
      return autenticacao.resposta;
    }

    try {
      return await listar(env, autenticacao.usuario);
    } catch (erro) {
      console.error("Erro ao listar solicitações:", erro);

      return resposta({
        sucesso: false,
        erro: "Não foi possível carregar as solicitações.",
      }, 500);
    }
  }

  const conteudo = await lerJson(request);

  if (conteudo.erro) {
    return resposta({
      sucesso: false,
      erro: conteudo.erro,
    }, 400);
  }

  const dados = conteudo.dados;
  const acao = String(dados.acao || "").trim();

  if (acao === "solicitar") {
    const autenticacao = await autenticar(request, env);

    if (!autenticacao.autorizado) {
      return autenticacao.resposta;
    }

    try {
      return await solicitar(
        env,
        autenticacao.usuario,
        dados
      );
    } catch (erro) {
      console.error("Erro ao criar solicitação:", erro);

      return resposta({
        sucesso: false,
        erro: "Não foi possível registrar a solicitação.",
      }, 500);
    }
  }

  if (acao === "revisar") {
    const autenticacao = await autenticarFundador(request, env);

    if (!autenticacao.autorizado) {
      return autenticacao.resposta;
    }

    try {
      return await revisar(
        env,
        autenticacao.usuario,
        dados
      );
    } catch (erro) {
      console.error("Erro ao revisar solicitação:", erro);

      return resposta({
        sucesso: false,
        erro: "Não foi possível revisar a solicitação.",
      }, 500);
    }
  }

  return resposta({
    sucesso: false,
    erro: "Ação não reconhecida.",
  }, 400);
}

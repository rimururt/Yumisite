
// YUMISITE — GERENCIAMENTO E SOLICITAÇÃO DE CARGOS

import { verificarSessao } from "../utils/discord_auth.js";

const ROTA = "/api/admin/roles";
const LIMITE_JSON = 16 * 1024;
const LIMITE_NOTA = 500;

const CARGOS_PROTEGIDOS = new Set([
  "fundador",
  "desenvolvedor"
]);

// Permissões que podem ser solicitadas.
// Permissões de gestão e controle crítico ficam bloqueadas.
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
  "technical.manage"
]);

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
  try {
    return request.headers.get("Origin") ===
      new URL(request.url).origin;
  } catch {
    return false;
  }
}

function ehObjeto(valor) {
  return valor !== null &&
    typeof valor === "object" &&
    !Array.isArray(valor);
}

async function lerJson(request) {
  const tipo = request.headers.get("Content-Type") || "";

  if (!tipo.toLowerCase().includes("application/json")) {
    return {
      erro: "Envie os dados em formato JSON.",
      status: 415
    };
  }

  const leitor = request.body?.getReader();

  if (!leitor) {
    return {
      erro: "Corpo da solicitação vazio.",
      status: 400
    };
  }

  let tamanho = 0;
  let conteudo = "";
  const decoder = new TextDecoder();

  try {
    while (true) {
      const { done, value } = await leitor.read();

      if (done) break;

      tamanho += value.byteLength;

      if (tamanho > LIMITE_JSON) {
        await leitor.cancel();

        return {
          erro: "Solicitação muito grande.",
          status: 413
        };
      }

      conteudo += decoder.decode(value, {
        stream: true
      });
    }

    conteudo += decoder.decode();

    const dados = JSON.parse(conteudo);

    if (!ehObjeto(dados)) {
      return {
        erro: "Dados inválidos.",
        status: 400
      };
    }

    return { dados };

  } catch {
    return {
      erro: "JSON inválido.",
      status: 400
    };
  }
}

function idFundadorPermitido(env, discordId) {
  const valor = env?.YUMI_FOUNDER_IDS;

  if (typeof valor !== "string") return false;

  const ids = valor.split(",")
    .map(id => id.trim())
    .filter(Boolean);

  if (
    ids.length !== 2 ||
    new Set(ids).size !== 2 ||
    ids.some(id => !/^\d{17,20}$/.test(id))
  ) {
    return false;
  }

  return ids.includes(String(discordId || ""));
}

function ehFundador(usuario) {
  return Array.isArray(usuario?.cargos) &&
    usuario.cargos.some(cargo =>
      cargo.chave === "fundador"
    );
}

async function autenticar(request, env) {
  const usuario = await verificarSessao(request, env);

  if (!usuario) {
    return {
      autorizado: false,
      response: resposta({
        sucesso: false,
        erro: "Entre com sua conta Discord para continuar."
      }, 401)
    };
  }

  return {
    autorizado: true,
    usuario
  };
}

async function autenticarFundador(request, env) {
  const acesso = await autenticar(request, env);

  if (!acesso.autorizado) return acesso;

  const valor = env?.YUMI_FOUNDER_IDS;

  const ids = typeof valor === "string"
    ? valor.split(",").map(id => id.trim()).filter(Boolean)
    : [];

  if (
    ids.length !== 2 ||
    new Set(ids).size !== 2 ||
    ids.some(id => !/^\d{17,20}$/.test(id))
  ) {
    console.error(
      "YUMI_FOUNDER_IDS ausente ou inválida."
    );

    return {
      autorizado: false,
      response: resposta({
        sucesso: false,
        erro: "A proteção dos Fundadores não está configurada corretamente."
      }, 503)
    };
  }

  if (
    !ehFundador(acesso.usuario) ||
    !idFundadorPermitido(
      env,
      acesso.usuario.discord_id
    )
  ) {
    return {
      autorizado: false,
      response: resposta({
        sucesso: false,
        erro: "Somente Fundadores autorizados podem revisar solicitações."
      }, 403)
    };
  }

  return acesso;
}

function validarChaveCargo(chave) {
  return (
    typeof chave === "string" &&
    /^[a-z][a-z0-9_]{2,39}$/.test(chave) &&
    !CARGOS_PROTEGIDOS.has(chave)
  );
}

function normalizarCargo(dados) {
  if (!ehObjeto(dados)) return null;

  const roleKey = dados.role_key;
  const displayName = dados.display_name;
  const description = dados.description ?? "";
  const permissions = dados.permissions;

  if (!validarChaveCargo(roleKey)) return null;

  if (
    typeof displayName !== "string" ||
    !displayName.trim() ||
    displayName.trim().length > 60
  ) return null;

  if (
    typeof description !== "string" ||
    description.length > 300
  ) return null;

  if (
    !Array.isArray(permissions) ||
    permissions.length > PERMISSOES_PERMITIDAS.size
  ) return null;

  const unicas = [...new Set(permissions)];

  if (
    unicas.length !== permissions.length ||
    unicas.some(permissao =>
      typeof permissao !== "string" ||
      !PERMISSOES_PERMITIDAS.has(permissao)
    )
  ) return null;

  return {
    role_key: roleKey,
    display_name: displayName.trim(),
    description: description.trim(),
    permissions: unicas
  };
}

function validarSolicitacao(dados) {
  const tipo = dados.tipo;

  if (!["create", "update", "delete"].includes(tipo)) {
    return null;
  }

  if (!validarChaveCargo(dados.role_key)) {
    return null;
  }

  if (tipo === "delete") {
    return {
      tipo,
      role_key: dados.role_key
    };
  }

  const cargo = normalizarCargo({
    ...dados,
    role_key: dados.role_key
  });

  if (!cargo) return null;

  return {
    tipo,
    ...cargo
  };
}

async function registrarAuditoria(
  env,
  autor,
  acao,
  alvo,
  detalhes
) {
  return env.DB.prepare(`
    INSERT INTO admin_audit_logs (
      actor_id,
      action,
      target_id,
      details
    ) VALUES (?, ?, ?, ?)
  `).bind(
    autor,
    acao,
    String(alvo),
    JSON.stringify(detalhes)
  );
}

// ADMINISTRADORES ENVIAM SOLICITAÇÕES

async function solicitar(request, env, usuario) {
  if (!origemPermitida(request)) {
    return resposta({
      sucesso: false,
      erro: "Origem não autorizada."
    }, 403);
  }

  if (
    !Array.isArray(usuario.permissoes) ||
    !usuario.permissoes.includes("roles.request")
  ) {
    return resposta({
      sucesso: false,
      erro: "Sua conta não pode solicitar alterações de cargos."
    }, 403);
  }

  const leitura = await lerJson(request);

  if (leitura.erro) {
    return resposta({
      sucesso: false,
      erro: leitura.erro
    }, leitura.status);
  }

  const dados = validarSolicitacao(leitura.dados);

  if (!dados) {
    return resposta({
      sucesso: false,
      erro: "Os dados do cargo são inválidos ou contêm permissões não permitidas."
    }, 400);
  }

  try {
    const existente = await env.DB.prepare(`
      SELECT role_key
      FROM admin_roles
      WHERE role_key = ?
      LIMIT 1
    `).bind(dados.role_key).first();

    if (
      dados.tipo === "create" &&
      existente
    ) {
      return resposta({
        sucesso: false,
        erro: "Já existe um cargo com essa identificação."
      }, 409);
    }

    if (
      ["update", "delete"].includes(dados.tipo) &&
      !existente
    ) {
      return resposta({
        sucesso: false,
        erro: "O cargo informado não existe."
      }, 404);
    }

    const pendente = await env.DB.prepare(`
      SELECT id
      FROM role_change_requests
      WHERE role_key = ?
        AND status = 'pendente'
      LIMIT 1
    `).bind(dados.role_key).first();

    if (pendente) {
      return resposta({
        sucesso: false,
        erro: "Já existe uma solicitação pendente para esse cargo."
      }, 409);
    }

    const resultado = await env.DB.prepare(`
      INSERT INTO role_change_requests (
        request_type,
        role_key,
        request_data,
        requested_by
      ) VALUES (?, ?, ?, ?)
    `).bind(
      dados.tipo,
      dados.role_key,
      JSON.stringify(dados),
      usuario.discord_id
    ).run();

    const id = resultado.meta?.last_row_id;

    await registrarAuditoria(
      env,
      usuario.discord_id,
      "role.request.created",
      id,
      {
        tipo: dados.tipo,
        role_key: dados.role_key
      }
    ).run();

    return resposta({
      sucesso: true,
      mensagem: "Solicitação enviada para análise dos Fundadores.",
      id
    }, 201);

  } catch (erro) {
    console.error("Erro ao solicitar alteração de cargo:", erro);

    return resposta({
      sucesso: false,
      erro: "Não foi possível enviar a solicitação."
    }, 500);
  }
}

// CONSULTAR SOLICITAÇÕES

async function listar(request, env, usuario) {
  const fundador =
    ehFundador(usuario) &&
    idFundadorPermitido(env, usuario.discord_id);

  const podeSolicitar =
    Array.isArray(usuario.permissoes) &&
    usuario.permissoes.includes("roles.request");

  if (!fundador && !podeSolicitar) {
    return resposta({
      sucesso: false,
      erro: "Você não possui acesso às solicitações de cargos."
    }, 403);
  }

  try {
    const resultado = fundador
      ? await env.DB.prepare(`
          SELECT
            r.*,
            u.username AS requester_name
          FROM role_change_requests r
          LEFT JOIN admin_users u
            ON u.discord_id = r.requested_by
          ORDER BY
            CASE WHEN r.status = 'pendente' THEN 0 ELSE 1 END,
            r.created_at DESC
          LIMIT 100
        `).all()
      : await env.DB.prepare(`
          SELECT
            r.*,
            u.username AS requester_name
          FROM role_change_requests r
          LEFT JOIN admin_users u
            ON u.discord_id = r.requested_by
          WHERE r.requested_by = ?
          ORDER BY r.created_at DESC
          LIMIT 100
        `).bind(usuario.discord_id).all();

    const solicitacoes = (resultado.results || []).map(item => {
      let dados = null;

      try {
        dados = JSON.parse(item.request_data);
      } catch {
        dados = null;
      }

      return {
        id: item.id,
        tipo: item.request_type,
        role_key: item.role_key,
        dados,
        status: item.status,
        solicitante: item.requester_name || "Usuário",
        solicitante_id: item.requested_by,
        revisor_id: item.reviewed_by,
        nota: item.review_note,
        criado_em: item.created_at,
        revisado_em: item.reviewed_at
      };
    });

    return resposta({
      sucesso: true,
      solicitacoes
    });

  } catch (erro) {
    console.error("Erro ao listar solicitações:", erro);

    return resposta({
      sucesso: false,
      erro: "Não foi possível carregar as solicitações."
    }, 500);
  }
}

// FUNDADORES APROVAM OU REJEITAM

async function revisar(request, env, usuario) {
  if (!origemPermitida(request)) {
    return resposta({
      sucesso: false,
      erro: "Origem não autorizada."
    }, 403);
  }

  const leitura = await lerJson(request);

  if (leitura.erro) {
    return resposta({
      sucesso: false,
      erro: leitura.erro
    }, leitura.status);
  }

  const dados = leitura.dados;
  const id = Number(dados.id);
  const decisao = dados.decisao;
  const nota = dados.nota ?? "";

  if (
    !Number.isSafeInteger(id) ||
    id <= 0 ||
    !["aprovada", "rejeitada"].includes(decisao) ||
    typeof nota !== "string" ||
    nota.length > LIMITE_NOTA
  ) {
    return resposta({
      sucesso: false,
      erro: "Dados de revisão inválidos."
    }, 400);
  }

  try {
    const solicitacao = await env.DB.prepare(`
      SELECT *
      FROM role_change_requests
      WHERE id = ?
      LIMIT 1
    `).bind(id).first();

    if (!solicitacao) {
      return resposta({
        sucesso: false,
        erro: "Solicitação não encontrada."
      }, 404);
    }

    if (solicitacao.status !== "pendente") {
      return resposta({
        sucesso: false,
        erro: "Essa solicitação já foi analisada."
      }, 409);
    }

    if (solicitacao.requested_by === usuario.discord_id) {
      return resposta({
        sucesso: false,
        erro: "Você não pode aprovar ou rejeitar sua própria solicitação."
      }, 403);
    }

    let proposta;

    try {
      proposta = JSON.parse(solicitacao.request_data);
    } catch {
      return resposta({
        sucesso: false,
        erro: "Os dados da solicitação estão corrompidos."
      }, 400);
    }

    // Um Fundador pode ajustar a proposta antes de aprovar.
    if (dados.proposta_revisada !== undefined) {
      if (decisao !== "aprovada") {
        return resposta({
          sucesso: false,
          erro: "Só é possível ajustar uma proposta que será aprovada."
        }, 400);
      }

      if (solicitacao.request_type === "delete") {
        return resposta({
          sucesso: false,
          erro: "Solicitações de exclusão não aceitam uma proposta revisada."
        }, 400);
      }

      proposta = validarSolicitacao({
        ...dados.proposta_revisada,
        tipo: solicitacao.request_type
      });

      if (
        !proposta ||
        proposta.tipo !== solicitacao.request_type ||
        proposta.role_key !== solicitacao.role_key
      ) {
        return resposta({
          sucesso: false,
          erro: "A proposta revisada é inválida."
        }, 400);
      }
    } else {
      proposta = validarSolicitacao(proposta);

      if (
        !proposta ||
        proposta.tipo !== solicitacao.request_type ||
        proposta.role_key !== solicitacao.role_key
      ) {
        return resposta({
          sucesso: false,
          erro: "A proposta original é inválida."
        }, 400);
      }
    }

    if (CARGOS_PROTEGIDOS.has(solicitacao.role_key)) {
      return resposta({
        sucesso: false,
        erro: "Esse cargo é protegido e não pode ser alterado."
      }, 403);
    }

    if (decisao === "aprovada") {
      const cargoExistente = await env.DB.prepare(`
        SELECT role_key
        FROM admin_roles
        WHERE role_key = ?
        LIMIT 1
      `).bind(solicitacao.role_key).first();

      if (
        solicitacao.request_type === "create" &&
        cargoExistente
      ) {
        return resposta({
          sucesso: false,
          erro: "Esse cargo já foi criado por outra operação."
        }, 409);
      }

      if (
        ["update", "delete"].includes(solicitacao.request_type) &&
        !cargoExistente
      ) {
        return resposta({
          sucesso: false,
          erro: "O cargo não existe mais."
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
            erro: "Esse cargo ainda está atribuído a integrantes. Remova as atribuições antes de aprovar a exclusão."
          }, 409);
        }
      }
    }

    const comandos = [];

    // MARCAR A SOLICITAÇÃO COMO ANALISADA.

    comandos.push(
      env.DB.prepare(`
        UPDATE role_change_requests
        SET
          status = ?,
          reviewed_by = ?,
          review_note = ?,
          reviewed_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
        WHERE id = ?
          AND status = 'pendente'
          AND requested_by != ?
      `).bind(
        decisao,
        usuario.discord_id,
        nota.trim(),
        id,
        usuario.discord_id
      )
    );

    // APLICAÇÃO DA PROPOSTA APROVADA.

    if (decisao === "aprovada") {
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
                AND status = 'aprovada'
                AND reviewed_by = ?
            )
          `).bind(
            proposta.role_key,
            proposta.display_name,
            proposta.description,
            id,
            usuario.discord_id
          )
        );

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
                  AND status = 'aprovada'
                  AND reviewed_by = ?
              )
            `).bind(
              proposta.role_key,
              permissao,
              id,
              usuario.discord_id
            )
          );
        }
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
                  AND status = 'aprovada'
                  AND reviewed_by = ?
              )
          `).bind(
            proposta.display_name,
            proposta.description,
            proposta.role_key,
            id,
            usuario.discord_id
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
                  AND status = 'aprovada'
                  AND reviewed_by = ?
              )
          `).bind(
            proposta.role_key,
            id,
            usuario.discord_id
          )
        );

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
                  AND status = 'aprovada'
                  AND reviewed_by = ?
              )
            `).bind(
              proposta.role_key,
              permissao,
              id,
              usuario.discord_id
            )
          );
        }
      }

      if (solicitacao.request_type === "delete") {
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
                  AND status = 'aprovada'
                  AND reviewed_by = ?
              )
          `).bind(
            proposta.role_key,
            proposta.role_key,
            id,
            usuario.discord_id
          )
        );
      }
    }

    comandos.push(
      registrarAuditoria(
        env,
        usuario.discord_id,
        decisao === "aprovada"
          ? "role.request.approved"
          : "role.request.rejected",
        id,
        {
          role_key: solicitacao.role_key,
          tipo: solicitacao.request_type,
          solicitante: solicitacao.requested_by,
          nota: nota.trim(),
          proposta
        }
      )
    );

    const resultados = await env.DB.batch(comandos);

    if (resultados?.[0]?.meta?.changes !== 1) {
      return resposta({
        sucesso: false,
        erro: "Essa solicitação já foi analisada por outra pessoa."
      }, 409);
    }

    return resposta({
      sucesso: true,
      mensagem: decisao === "aprovada"
        ? "Solicitação aprovada."
        : "Solicitação rejeitada.",
      id,
      status: decisao
    });

  } catch (erro) {
    console.error("Erro ao revisar cargo:", erro);

    return resposta({
      sucesso: false,
      erro: "Não foi possível revisar a solicitação."
    }, 500);
  }
}

// ROTA PRINCIPAL

export async function rolesRoute(request, env) {
  const url = new URL(request.url);

  if (url.pathname !== ROTA) {
    return resposta({
      sucesso: false,
      erro: "Rota não encontrada."
    }, 404);
  }

  if (!env?.DB) {
    return resposta({
      sucesso: false,
      erro: "Banco de dados indisponível."
    }, 503);
  }

  const acesso = await autenticar(request, env);

  if (!acesso.autorizado) {
    return acesso.response;
  }

  if (request.method === "GET") {
    return listar(request, env, acesso.usuario);
  }

  if (request.method !== "POST") {
    return resposta({
      sucesso: false,
      erro: "Método não permitido."
    }, 405);
  }

  const leitura = await lerJson(request);

  if (leitura.erro) {
    return resposta({
      sucesso: false,
      erro: leitura.erro
    }, leitura.status);
  }

  if (leitura.dados.acao === "solicitar") {
    return solicitar(
      new Request(request, {
        body: JSON.stringify(leitura.dados),
        headers: {
          ...Object.fromEntries(request.headers),
          "Content-Type": "application/json"
        }
      }),
      env,
      acesso.usuario
    );
  }

  if (leitura.dados.acao === "revisar") {
    const fundador = await autenticarFundador(
      request,
      env
    );

    if (!fundador.autorizado) {
      return fundador.response;
    }

    return revisar(
      new Request(request, {
        body: JSON.stringify(leitura.dados),
        headers: {
          ...Object.fromEntries(request.headers),
          "Content-Type": "application/json"
        }
      }),
      env,
      fundador.usuario
    );
  }

  return resposta({
    sucesso: false,
    erro: "Ação não reconhecida."
  }, 400);
}

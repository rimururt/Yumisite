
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

// LER JSON COM LIMITE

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

// VALIDAR OBJETO

function dadosValidos(dados) {
  return (
    dados !== null &&
    typeof dados === "object" &&
    !Array.isArray(dados)
  );
}

// VALIDAR ID DISCORD

function idDiscordValido(id) {
  return (
    typeof id === "string" &&
    /^\d{17,20}$/.test(id.trim())
  );
}

// VERIFICAR FUNDADOR

function ehFundador(usuario) {
  return Array.isArray(usuario?.cargos) &&
    usuario.cargos.some(c => c.chave === "fundador");
}

// AUTORIZAR OPERAÇÕES ADMINISTRATIVAS

async function autorizarGerenciamento(request, env) {
  const acesso = await exigirPermissao(
    request,
    env,
    "roles.assign"
  );

  if (!acesso.permitido) {
    return {
      autorizado: false,
      response: acesso.response
    };
  }

  if (!origemPermitida(request)) {
    return {
      autorizado: false,
      response: resposta({
        sucesso: false,
        erro: "Origem não autorizada."
      }, 403)
    };
  }

  if (!ehFundador(acesso.usuario)) {
    return {
      autorizado: false,
      response: resposta({
        sucesso: false,
        erro: "Somente Fundadores podem gerenciar cargos e integrantes."
      }, 403)
    };
  }

  const tipo = request.headers.get("Content-Type") || "";

  const mime = tipo
    .toLowerCase()
    .split(";")[0]
    .trim();

  if (mime !== "application/json") {
    return {
      autorizado: false,
      response: resposta({
        sucesso: false,
        erro: "O conteúdo precisa ser JSON."
      }, 415)
    };
  }

  const leitura = await lerJsonLimitado(request);

  if (leitura.erro) {
    return {
      autorizado: false,
      response: resposta({
        sucesso: false,
        erro: leitura.erro
      }, leitura.status)
    };
  }

  if (!dadosValidos(leitura.dados)) {
    return {
      autorizado: false,
      response: resposta({
        sucesso: false,
        erro: "Dados inválidos."
      }, 400)
    };
  }

  return {
    autorizado: true,
    usuario: acesso.usuario,
    dados: leitura.dados
  };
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
  const acesso = await autorizarGerenciamento(
    request,
    env
  );

  if (!acesso.autorizado) {
    return acesso.response;
  }

  const dados = acesso.dados;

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

  if (!idDiscordValido(discordId)) {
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

  if (CARGOS_PROTEGIDOS.has(roleKey)) {
    return resposta({
      sucesso: false,
      erro: "Esse cargo é protegido."
    }, 403);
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

    const existente = await env.DB.prepare(`
      SELECT discord_id, username, active
      FROM admin_users
      WHERE discord_id = ?
      LIMIT 1
    `).bind(discordId).first();

    if (existente && existente.active !== 1) {
      return resposta({
        sucesso: false,
        erro: "Essa conta está desativada. Reative-a antes de atribuir cargos."
      }, 409);
    }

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
        `).bind(username, discordId)
      );
    }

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

    const resultados = await env.DB.batch(operacoes);

    if (resultados?.[indiceCargo]?.meta?.changes !== 1) {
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
    console.error("Erro ao adicionar integrante:", erro);

    return resposta({
      sucesso: false,
      erro: "Não foi possível concluir a operação."
    }, 500);
  }
}

// ALTERAR STATUS DO INTEGRANTE

async function alterarStatus(request, env) {
  const acesso = await autorizarGerenciamento(
    request,
    env
  );

  if (!acesso.autorizado) {
    return acesso.response;
  }

  const dados = acesso.dados;

  if (
    !idDiscordValido(dados.discord_id) ||
    typeof dados.active !== "boolean"
  ) {
    return resposta({
      sucesso: false,
      erro: "Informe um ID Discord válido e um status booleano."
    }, 400);
  }

  const discordId = dados.discord_id.trim();
  const ativo = dados.active ? 1 : 0;

  try {
    const resultado = await env.DB.batch([
      env.DB.prepare(`
        UPDATE admin_users
        SET active = ?
        WHERE discord_id = ?
          AND active != ?
          AND (
            ? = 1
            OR NOT EXISTS (
              SELECT 1
              FROM admin_user_roles
              WHERE discord_id = ?
                AND role_key IN ('fundador', 'desenvolvedor')
            )
          )
      `).bind(
        ativo,
        discordId,
        ativo,
        ativo,
        discordId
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
        acesso.usuario.discord_id,
        ativo
          ? "team.user_activated"
          : "team.user_deactivated",
        discordId,
        JSON.stringify({
          active: ativo
        })
      )
    ]);

    if (resultado?.[0]?.meta?.changes !== 1) {
      const alvo = await env.DB.prepare(`
        SELECT discord_id, active
        FROM admin_users
        WHERE discord_id = ?
        LIMIT 1
      `).bind(discordId).first();

      if (!alvo) {
        return resposta({
          sucesso: false,
          erro: "Integrante não encontrado."
        }, 404);
      }

      if (!ativo) {
        return resposta({
          sucesso: false,
          erro: "Não é permitido desativar integrantes com cargo protegido ou que já estejam desativados."
        }, 403);
      }

      return resposta({
        sucesso: false,
        erro: "O integrante já está ativo."
      }, 409);
    }

    return resposta({
      sucesso: true,
      mensagem: ativo
        ? "Integrante ativado."
        : "Integrante desativado."
    });

  } catch (erro) {
    console.error("Erro ao alterar status:", erro);

    return resposta({
      sucesso: false,
      erro: "Não foi possível alterar o status."
    }, 500);
  }
}

// REMOVER INTEGRANTE

async function removerIntegrante(request, env) {
  const acesso = await autorizarGerenciamento(
    request,
    env
  );

  if (!acesso.autorizado) {
    return acesso.response;
  }

  const dados = acesso.dados;

  if (!idDiscordValido(dados.discord_id)) {
    return resposta({
      sucesso: false,
      erro: "ID Discord inválido."
    }, 400);
  }

  const discordId = dados.discord_id.trim();

  try {
    const resultado = await env.DB.batch([
      env.DB.prepare(`
        UPDATE admin_users
        SET active = 0
        WHERE discord_id = ?
          AND active = 1
          AND NOT EXISTS (
            SELECT 1
            FROM admin_user_roles
            WHERE discord_id = ?
              AND role_key IN ('fundador', 'desenvolvedor')
          )
      `).bind(discordId, discordId),

      env.DB.prepare(`
        INSERT INTO admin_audit_logs (
          actor_id,
          action,
          target_id,
          details
        )
        SELECT ?, 'team.member_removed', ?, ?
        WHERE changes() = 1
      `).bind(
        acesso.usuario.discord_id,
        discordId,
        JSON.stringify({
          motivo: "Remoção da equipe",
          metodo: "desativacao"
        })
      )
    ]);

    if (resultado?.[0]?.meta?.changes !== 1) {
      const alvo = await env.DB.prepare(`
        SELECT discord_id, active
        FROM admin_users
        WHERE discord_id = ?
        LIMIT 1
      `).bind(discordId).first();

      if (!alvo) {
        return resposta({
          sucesso: false,
          erro: "Integrante não encontrado."
        }, 404);
      }

      return resposta({
        sucesso: false,
        erro: "Não é permitido remover integrantes com cargos protegidos ou já desativados."
      }, 403);
    }

    return resposta({
      sucesso: true,
      mensagem: "Integrante removido da equipe. Os cargos foram preservados no banco."
    });

  } catch (erro) {
    console.error("Erro ao remover integrante:", erro);

    return resposta({
      sucesso: false,
      erro: "Não foi possível remover o integrante."
    }, 500);
  }
}

// REMOVER CARGO

async function removerCargo(request, env) {
  const acesso = await autorizarGerenciamento(
    request,
    env
  );

  if (!acesso.autorizado) {
    return acesso.response;
  }

  const dados = acesso.dados;

  if (
    !idDiscordValido(dados.discord_id) ||
    typeof dados.role_key !== "string"
  ) {
    return resposta({
      sucesso: false,
      erro: "Informe o ID Discord e o cargo."
    }, 400);
  }

  const discordId = dados.discord_id.trim();
  const roleKey = dados.role_key.trim();

  if (!roleKey || roleKey.length > 50) {
    return resposta({
      sucesso: false,
      erro: "Cargo inválido."
    }, 400);
  }

  if (CARGOS_PROTEGIDOS.has(roleKey)) {
    return resposta({
      sucesso: false,
      erro: "Esse cargo é protegido e não pode ser removido."
    }, 403);
  }

  try {
    const resultado = await env.DB.batch([
      env.DB.prepare(`
        DELETE FROM admin_user_roles
        WHERE discord_id = ?
          AND role_key = ?
          AND (
            SELECT COUNT(*)
            FROM admin_user_roles
            WHERE discord_id = ?
          ) > 1
      `).bind(
        discordId,
        roleKey,
        discordId
      ),

      env.DB.prepare(`
        INSERT INTO admin_audit_logs (
          actor_id,
          action,
          target_id,
          details
        )
        SELECT ?, 'team.role_removed', ?, ?
        WHERE changes() = 1
      `).bind(
        acesso.usuario.discord_id,
        discordId,
        JSON.stringify({
          role_key: roleKey
        })
      )
    ]);

    if (resultado?.[0]?.meta?.changes !== 1) {
      const cargo = await env.DB.prepare(`
        SELECT role_key
        FROM admin_user_roles
        WHERE discord_id = ?
          AND role_key = ?
        LIMIT 1
      `).bind(discordId, roleKey).first();

      if (!cargo) {
        return resposta({
          sucesso: false,
          erro: "O integrante não possui esse cargo."
        }, 404);
      }

      return resposta({
        sucesso: false,
        erro: "Não é possível remover o último cargo de um integrante."
      }, 409);
    }

    return resposta({
      sucesso: true,
      mensagem: "Cargo removido com sucesso."
    });

  } catch (erro) {
    console.error("Erro ao remover cargo:", erro);

    return resposta({
      sucesso: false,
      erro: "Não foi possível remover o cargo."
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

  if (request.method === "PATCH") {
    return alterarStatus(request, env);
  }

  if (request.method === "DELETE") {
    // Com role_key, remove somente o cargo.
    // Sem role_key, remove o integrante da equipe.

    let leitura;

    const acesso = await autorizarGerenciamento(
      request,
      env
    );

    if (!acesso.autorizado) {
      return acesso.response;
    }

    leitura = acesso.dados;

    // Repassa os dados já validados para a operação.
    const requestInterno = new Request(request.url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Origin": new URL(request.url).origin
      },
      body: JSON.stringify(leitura)
    });

    if (typeof leitura.role_key === "string") {
      return removerCargoInterno(
        requestInterno,
        env,
        acesso.usuario,
        leitura
      );
    }

    return removerIntegranteInterno(
      requestInterno,
      env,
      acesso.usuario,
      leitura
    );
  }

  return resposta({
    sucesso: false,
    erro: "Método não permitido."
  }, 405);
}

// OPERAÇÕES INTERNAS DE DELETE

async function removerIntegranteInterno(
  request,
  env,
  usuario,
  dados
) {
  if (!idDiscordValido(dados.discord_id)) {
    return resposta({
      sucesso: false,
      erro: "ID Discord inválido."
    }, 400);
  }

  const discordId = dados.discord_id.trim();

  try {
    const resultado = await env.DB.batch([
      env.DB.prepare(`
        UPDATE admin_users
        SET active = 0
        WHERE discord_id = ?
          AND active = 1
          AND NOT EXISTS (
            SELECT 1
            FROM admin_user_roles
            WHERE discord_id = ?
              AND role_key IN ('fundador', 'desenvolvedor')
          )
      `).bind(discordId, discordId),

      env.DB.prepare(`
        INSERT INTO admin_audit_logs (
          actor_id, action, target_id, details
        )
        SELECT ?, 'team.member_removed', ?, ?
        WHERE changes() = 1
      `).bind(
        usuario.discord_id,
        discordId,
        JSON.stringify({
          metodo: "desativacao"
        })
      )
    ]);

    if (resultado?.[0]?.meta?.changes !== 1) {
      return resposta({
        sucesso: false,
        erro: "Integrante inexistente, já desativado ou protegido."
      }, 409);
    }

    return resposta({
      sucesso: true,
      mensagem: "Integrante removido da equipe."
    });

  } catch (erro) {
    console.error("Erro ao remover integrante:", erro);

    return resposta({
      sucesso: false,
      erro: "Não foi possível remover o integrante."
    }, 500);
  }
}

async function removerCargoInterno(
  request,
  env,
  usuario,
  dados
) {
  if (
    !idDiscordValido(dados.discord_id) ||
    typeof dados.role_key !== "string"
  ) {
    return resposta({
      sucesso: false,
      erro: "Dados inválidos."
    }, 400);
  }

  const discordId = dados.discord_id.trim();
  const roleKey = dados.role_key.trim();

  if (
    !roleKey ||
    roleKey.length > 50 ||
    CARGOS_PROTEGIDOS.has(roleKey)
  ) {
    return resposta({
      sucesso: false,
      erro: "Cargo inválido ou protegido."
    }, 403);
  }

  try {
    const resultado = await env.DB.batch([
      env.DB.prepare(`
        DELETE FROM admin_user_roles
        WHERE discord_id = ?
          AND role_key = ?
          AND (
            SELECT COUNT(*)
            FROM admin_user_roles
            WHERE discord_id = ?
          ) > 1
      `).bind(discordId, roleKey, discordId),

      env.DB.prepare(`
        INSERT INTO admin_audit_logs (
          actor_id, action, target_id, details
        )
        SELECT ?, 'team.role_removed', ?, ?
        WHERE changes() = 1
      `).bind(
        usuario.discord_id,
        discordId,
        JSON.stringify({
          role_key: roleKey
        })
      )
    ]);

    if (resultado?.[0]?.meta?.changes !== 1) {
      return resposta({
        sucesso: false,
        erro: "Cargo inexistente ou remoção do último cargo não permitida."
      }, 409);
    }

    return resposta({
      sucesso: true,
      mensagem: "Cargo removido com sucesso."
    });

  } catch (erro) {
    console.error("Erro ao remover cargo:", erro);

    return resposta({
      sucesso: false,
      erro: "Não foi possível remover o cargo."
    }, 500);
  }
}

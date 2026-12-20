
 // YUMISITE — CENTRAL DE ATENDIMENTO

import { exigirPermissao } from "../utils/permissions.js";

const LIMITE_JSON = 16 * 1024;
const LIMITE_MAXIMO = 50;

const PERMISSOES = {
  feedback: "feedback.manage",
  denuncia: "reports.manage",
  suporte: "feedback.manage",
  sugestao: "suggestions.manage"
};

const STATUS_VALIDOS = new Set([
  "aberto",
  "em_analise",
  "aguardando_usuario",
  "resolvido",
  "arquivado"
]);

const PRIORIDADES_VALIDAS = new Set([
  "baixa",
  "normal",
  "alta",
  "urgente"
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
  return request.headers.get("Origin") ===
    new URL(request.url).origin;
}

async function lerJson(request) {
  const tamanho = Number(
    request.headers.get("Content-Length")
  );

  if (Number.isFinite(tamanho) && tamanho > LIMITE_JSON) {
    return {
      erro: "Conteúdo muito grande.",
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
  const decoder = new TextDecoder();

  let conteudo = "";
  let total = 0;

  try {
    while (true) {
      const { done, value } = await leitor.read();

      if (done) break;

      total += value.byteLength;

      if (total > LIMITE_JSON) {
        await leitor.cancel();

        return {
          erro: "Conteúdo muito grande.",
          status: 413
        };
      }

      conteudo += decoder.decode(value, {
        stream: true
      });
    }

    conteudo += decoder.decode();

    const dados = JSON.parse(conteudo);

    if (
      !dados ||
      typeof dados !== "object" ||
      Array.isArray(dados)
    ) {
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

async function verificarAcesso(request, env, permissao) {
  const acesso = await exigirPermissao(
    request,
    env,
    permissao
  );

  if (!acesso.permitido) {
    return {
      permitido: false,
      response: acesso.response
    };
  }

  return {
    permitido: true,
    usuario: acesso.usuario
  };
}

// PERMISSÕES POR CATEGORIA

function permissaoParaCategoria(categoria) {
  return PERMISSOES[categoria] || null;
}

function podeVisualizarCategoria(usuario, categoria) {
  const permissoes = usuario?.permissoes || [];

  if (categoria === "denuncia") {
    return permissoes.includes("reports.view") ||
      permissoes.includes("reports.manage");
  }

  const permissao = permissaoParaCategoria(categoria);

  return Boolean(
    permissao &&
    permissoes.includes(permissao)
  );
}

function podeGerenciarCategoria(usuario, categoria) {
  const permissao = permissaoParaCategoria(categoria);

  return Boolean(
    permissao &&
    usuario?.permissoes?.includes(permissao)
  );
}

function categoriasPermitidas(usuario) {
  return Object.keys(PERMISSOES)
    .filter(categoria =>
      podeVisualizarCategoria(usuario, categoria)
    );
}

// LISTAR ATENDIMENTOS

async function listarAtendimentos(request, env) {
  const acesso = await verificarAcesso(
    request,
    env,
    "panel.access"
  );

  if (!acesso.permitido) {
    return acesso.response;
  }

  const categorias = categoriasPermitidas(
    acesso.usuario
  );

  if (categorias.length === 0) {
    return resposta({
      sucesso: true,
      atendimentos: [],
      total: 0,
      pagina: 1,
      total_paginas: 1
    });
  }

  const url = new URL(request.url);

  const paginaTexto =
    url.searchParams.get("pagina") || "1";

  const limiteTexto =
    url.searchParams.get("limite") || "25";

  if (
    !/^[1-9]\d*$/.test(paginaTexto) ||
    !/^[1-9]\d*$/.test(limiteTexto)
  ) {
    return resposta({
      sucesso: false,
      erro: "Paginação inválida."
    }, 400);
  }

  const pagina = Number(paginaTexto);
  const limite = Number(limiteTexto);

  if (
    !Number.isSafeInteger(pagina) ||
    !Number.isSafeInteger(limite) ||
    limite > LIMITE_MAXIMO
  ) {
    return resposta({
      sucesso: false,
      erro: "Limite de paginação inválido."
    }, 400);
  }

  const categoria =
    url.searchParams.get("categoria");

  const status =
    url.searchParams.get("status");

  if (
    categoria &&
    !categorias.includes(categoria)
  ) {
    return resposta({
      sucesso: false,
      erro: "Categoria não autorizada."
    }, 403);
  }

  if (status && !STATUS_VALIDOS.has(status)) {
    return resposta({
      sucesso: false,
      erro: "Status inválido."
    }, 400);
  }

  try {
    const placeholders = categorias
      .map(() => "?")
      .join(",");

    let condicoes =
      `category IN (${placeholders})`;

    const parametros = [...categorias];

    if (categoria) {
      condicoes += " AND category = ?";
      parametros.push(categoria);
    }

    if (status) {
      condicoes += " AND status = ?";
      parametros.push(status);
    }

    const contagem = await env.DB.prepare(`
      SELECT COUNT(*) AS total
      FROM service_tickets
      WHERE ${condicoes}
    `).bind(...parametros).first();

    const total = Number(contagem?.total || 0);

    const totalPaginas = Math.max(
      1,
      Math.ceil(total / limite)
    );

    const paginaAtual = Math.min(
      pagina,
      totalPaginas
    );

    const deslocamento =
      (paginaAtual - 1) * limite;

    const resultado = await env.DB.prepare(`
      SELECT
        id,
        protocol,
        category,
        title,
        description,
        author_discord_id,
        author_name,
        status,
        priority,
        assigned_to,
        created_at,
        updated_at,
        closed_at
      FROM service_tickets
      WHERE ${condicoes}
      ORDER BY id DESC
      LIMIT ?
      OFFSET ?
    `).bind(
      ...parametros,
      limite,
      deslocamento
    ).all();

    return resposta({
      sucesso: true,
      atendimentos: resultado.results || [],
      total,
      pagina: paginaAtual,
      limite,
      total_paginas: totalPaginas
    });

  } catch (erro) {
    console.error(
      "Erro ao listar atendimentos:",
      erro
    );

    return resposta({
      sucesso: false,
      erro: "Não foi possível consultar os atendimentos."
    }, 500);
  }
}

// LOCALIZAR ATENDIMENTO AUTORIZADO

async function buscarAtendimento(id, env, usuario) {
  const categorias = categoriasPermitidas(usuario);

  if (categorias.length === 0) {
    return null;
  }

  const placeholders = categorias
    .map(() => "?")
    .join(",");

  return await env.DB.prepare(`
    SELECT *
    FROM service_tickets
    WHERE id = ?
      AND category IN (${placeholders})
    LIMIT 1
  `).bind(
    id,
    ...categorias
  ).first();
}

// ALTERAR ATENDIMENTO

async function atualizarAtendimento(request, env, id) {
  const acesso = await verificarAcesso(
    request,
    env,
    "panel.access"
  );

  if (!acesso.permitido) {
    return acesso.response;
  }

  const atendimento = await buscarAtendimento(
    id,
    env,
    acesso.usuario
  );

  if (!atendimento) {
    return resposta({
      sucesso: false,
      erro: "Atendimento não encontrado."
    }, 404);
  }

  if (
    !podeGerenciarCategoria(
      acesso.usuario,
      atendimento.category
    )
  ) {
    return resposta({
      sucesso: false,
      erro: "Você não pode alterar este atendimento."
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

  const camposPermitidos = [
    "status",
    "priority",
    "assigned_to"
  ];

  if (
    Object.keys(dados).length === 0 ||
    Object.keys(dados).some(
      campo => !camposPermitidos.includes(campo)
    )
  ) {
    return resposta({
      sucesso: false,
      erro: "Campos de atualização inválidos."
    }, 400);
  }

  if (
    dados.status !== undefined &&
    !STATUS_VALIDOS.has(dados.status)
  ) {
    return resposta({
      sucesso: false,
      erro: "Status inválido."
    }, 400);
  }

  if (
    dados.priority !== undefined &&
    !PRIORIDADES_VALIDAS.has(dados.priority)
  ) {
    return resposta({
      sucesso: false,
      erro: "Prioridade inválida."
    }, 400);
  }

  if (
    dados.assigned_to !== undefined &&
    dados.assigned_to !== null &&
    (
      typeof dados.assigned_to !== "string" ||
      !/^\d{17,20}$/.test(dados.assigned_to)
    )
  ) {
    return resposta({
      sucesso: false,
      erro: "Responsável inválido."
    }, 400);
  }

  try {
    const status =
      dados.status ?? atendimento.status;

    const prioridade =
      dados.priority ?? atendimento.priority;

    const responsavel =
      dados.assigned_to !== undefined
        ? dados.assigned_to
        : atendimento.assigned_to;

    const fechadoEm = [
      "resolvido",
      "arquivado"
    ].includes(status)
      ? atendimento.closed_at ||
        new Date().toISOString()
      : null;

    await env.DB.batch([
      env.DB.prepare(`
        UPDATE service_tickets
        SET
          status = ?,
          priority = ?,
          assigned_to = ?,
          updated_at = CURRENT_TIMESTAMP,
          closed_at = ?
        WHERE id = ?
      `).bind(
        status,
        prioridade,
        responsavel,
        fechadoEm,
        id
      ),

      env.DB.prepare(`
        INSERT INTO service_ticket_history (
          ticket_id,
          actor_discord_id,
          action,
          details
        ) VALUES (?, ?, 'atendimento.atualizado', ?)
      `).bind(
        id,
        acesso.usuario.discord_id,
        JSON.stringify({
          status,
          priority: prioridade,
          assigned_to: responsavel
        })
      )
    ]);

    return resposta({
      sucesso: true,
      mensagem: "Atendimento atualizado."
    });

  } catch (erro) {
    console.error(
      "Erro ao atualizar atendimento:",
      erro
    );

    return resposta({
      sucesso: false,
      erro: "Não foi possível atualizar o atendimento."
    }, 500);
  }
}

// ADICIONAR MENSAGEM OU OBSERVAÇÃO

async function adicionarMensagem(request, env, id) {
  const acesso = await verificarAcesso(
    request,
    env,
    "panel.access"
  );

  if (!acesso.permitido) {
    return acesso.response;
  }

  const atendimento = await buscarAtendimento(
    id,
    env,
    acesso.usuario
  );

  if (!atendimento) {
    return resposta({
      sucesso: false,
      erro: "Atendimento não encontrado."
    }, 404);
  }

  if (
    !podeGerenciarCategoria(
      acesso.usuario,
      atendimento.category
    )
  ) {
    return resposta({
      sucesso: false,
      erro: "Você não pode responder a este atendimento."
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

  if (
    typeof dados.message !== "string" ||
    !dados.message.trim() ||
    dados.message.trim().length > 5000
  ) {
    return resposta({
      sucesso: false,
      erro: "Mensagem inválida. Use entre 1 e 5000 caracteres."
    }, 400);
  }

  const visibilidade =
    dados.visibility || "publica";

  if (
    !["publica", "interna"].includes(visibilidade)
  ) {
    return resposta({
      sucesso: false,
      erro: "Visibilidade inválida."
    }, 400);
  }

  try {
    await env.DB.batch([
      env.DB.prepare(`
        INSERT INTO service_ticket_messages (
          ticket_id,
          author_discord_id,
          author_name,
          message,
          visibility
        ) VALUES (?, ?, ?, ?, ?)
      `).bind(
        id,
        acesso.usuario.discord_id,
        acesso.usuario.username || "Equipe Yumi",
        dados.message.trim(),
        visibilidade
      ),

      env.DB.prepare(`
        UPDATE service_tickets
        SET updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `).bind(id),

      env.DB.prepare(`
        INSERT INTO service_ticket_history (
          ticket_id,
          actor_discord_id,
          action,
          details
        ) VALUES (?, ?, 'mensagem.adicionada', ?)
      `).bind(
        id,
        acesso.usuario.discord_id,
        JSON.stringify({
          visibility: visibilidade
        })
      )
    ]);

    return resposta({
      sucesso: true,
      mensagem: "Mensagem adicionada."
    }, 201);

  } catch (erro) {
    console.error(
      "Erro ao adicionar mensagem:",
      erro
    );

    return resposta({
      sucesso: false,
      erro: "Não foi possível adicionar a mensagem."
    }, 500);
  }
}

// CONSULTAR DETALHES

async function consultarDetalhes(request, env, id) {
  const acesso = await verificarAcesso(
    request,
    env,
    "panel.access"
  );

  if (!acesso.permitido) {
    return acesso.response;
  }

  const atendimento = await buscarAtendimento(
    id,
    env,
    acesso.usuario
  );

  if (!atendimento) {
    return resposta({
      sucesso: false,
      erro: "Atendimento não encontrado."
    }, 404);
  }

  if (
    !podeVisualizarCategoria(
      acesso.usuario,
      atendimento.category
    )
  ) {
    return resposta({
      sucesso: false,
      erro: "Acesso não autorizado."
    }, 403);
  }

  const podeVerInternas = podeGerenciarCategoria(
    acesso.usuario,
    atendimento.category
  );

  try {
    const [mensagens, historico] = await Promise.all([
      env.DB.prepare(`
        SELECT
          id,
          author_discord_id,
          author_name,
          message,
          visibility,
          created_at
        FROM service_ticket_messages
        WHERE ticket_id = ?
          AND (
            visibility = 'publica'
            OR ? = 1
          )
        ORDER BY id ASC
      `).bind(
        id,
        podeVerInternas ? 1 : 0
      ).all(),

      env.DB.prepare(`
        SELECT
          id,
          actor_discord_id,
          action,
          details,
          created_at
        FROM service_ticket_history
        WHERE ticket_id = ?
        ORDER BY id ASC
      `).bind(id).all()
    ]);

    return resposta({
      sucesso: true,
      atendimento,
      mensagens: mensagens.results || [],
      historico: historico.results || []
    });

  } catch (erro) {
    console.error(
      "Erro ao consultar detalhes:",
      erro
    );

    return resposta({
      sucesso: false,
      erro: "Não foi possível consultar os detalhes."
    }, 500);
  }
}

// ROTA PRINCIPAL

export async function serviceCenterRoute(request, env) {
  const url = new URL(request.url);

  if (!env?.DB) {
    return resposta({
      sucesso: false,
      erro: "Banco de dados indisponível."
    }, 503);
  }

  if (
    url.pathname ===
    "/api/admin/service-center"
  ) {
    if (request.method === "GET") {
      return listarAtendimentos(request, env);
    }

    return resposta({
      sucesso: false,
      erro: "Método não permitido."
    }, 405);
  }

  const mensagens = url.pathname.match(
    /^\/api\/admin\/service-center\/([1-9]\d*)\/messages$/
  );

  if (mensagens) {
    const id = Number(mensagens[1]);

    if (!Number.isSafeInteger(id)) {
      return resposta({
        sucesso: false,
        erro: "Identificador inválido."
      }, 400);
    }

    if (request.method === "POST") {
      if (!origemPermitida(request)) {
        return resposta({
          sucesso: false,
          erro: "Origem não autorizada."
        }, 403);
      }

      return adicionarMensagem(
        request,
        env,
        id
      );
    }

    return resposta({
      sucesso: false,
      erro: "Método não permitido."
    }, 405);
  }

  const detalhes = url.pathname.match(
    /^\/api\/admin\/service-center\/([1-9]\d*)$/
  );

  if (detalhes) {
    const id = Number(detalhes[1]);

    if (!Number.isSafeInteger(id)) {
      return resposta({
        sucesso: false,
        erro: "Identificador inválido."
      }, 400);
    }

    if (request.method === "GET") {
      return consultarDetalhes(
        request,
        env,
        id
      );
    }

    if (request.method === "PATCH") {
      if (!origemPermitida(request)) {
        return resposta({
          sucesso: false,
          erro: "Origem não autorizada."
        }, 403);
      }

      return atualizarAtendimento(
        request,
        env,
        id
      );
    }

    return resposta({
      sucesso: false,
      erro: "Método não permitido."
    }, 405);
  }

  return resposta({
    sucesso: false,
    erro: "Rota não encontrada."
  }, 404);
}

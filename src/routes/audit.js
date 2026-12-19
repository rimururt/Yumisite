
// YUMISITE — AUDITORIA ADMINISTRATIVA

import { exigirPermissao } from "../utils/permissions.js";

const LIMITE_MAXIMO = 50;
const LIMITE_PADRAO = 25;

function resposta(dados, status = 200) {
  return new Response(JSON.stringify(dados), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store"
    }
  });
}

function lerInteiroPositivo(valor, padrao) {
  if (valor === null) return padrao;

  if (!/^[1-9]\d*$/.test(valor)) {
    return null;
  }

  const numero = Number(valor);

  return Number.isSafeInteger(numero)
    ? numero
    : null;
}

async function consultarAuditoria(request, env) {
  const acesso = await exigirPermissao(
    request,
    env,
    "audit.view"
  );

  if (!acesso.permitido) {
    return acesso.response;
  }

  if (!env?.DB) {
    return resposta({
      sucesso: false,
      erro: "Banco de dados indisponível."
    }, 503);
  }

  const url = new URL(request.url);

  const paginaSolicitada = lerInteiroPositivo(
    url.searchParams.get("pagina"),
    1
  );

  const limiteSolicitado = lerInteiroPositivo(
    url.searchParams.get("limite"),
    LIMITE_PADRAO
  );

  if (
    paginaSolicitada === null ||
    limiteSolicitado === null ||
    limiteSolicitado > LIMITE_MAXIMO
  ) {
    return resposta({
      sucesso: false,
      erro: "Parâmetros de paginação inválidos."
    }, 400);
  }

  try {
    const contagem = await env.DB.prepare(`
      SELECT COUNT(*) AS total
      FROM admin_audit_logs
    `).first();

    const total = Number(contagem?.total);

    if (
      !Number.isSafeInteger(total) ||
      total < 0
    ) {
      throw new Error("Contagem de auditoria inválida.");
    }

    const totalPaginas = Math.max(
      1,
      Math.ceil(total / limiteSolicitado)
    );

    const pagina = Math.min(
      paginaSolicitada,
      totalPaginas
    );

    const deslocamento =
      (pagina - 1) * limiteSolicitado;

    const resultado = await env.DB.prepare(`
      SELECT
        id,
        actor_id,
        action,
        target_id,
        details,
        created_at
      FROM admin_audit_logs
      ORDER BY id DESC
      LIMIT ?
      OFFSET ?
    `).bind(
      limiteSolicitado,
      deslocamento
    ).all();

    const registros = (resultado.results || []).map(item => ({
      id: item.id,
      ator_id: item.actor_id,
      acao: item.action,
      alvo_id: item.target_id,
      detalhes: item.details,
      criado_em: item.created_at
    }));

    return resposta({
      sucesso: true,
      total,
      pagina,
      limite: limiteSolicitado,
      total_paginas: totalPaginas,
      registros
    });

  } catch (erro) {
    console.error(
      "Erro ao consultar auditoria administrativa:",
      erro
    );

    return resposta({
      sucesso: false,
      erro: "Não foi possível consultar a auditoria."
    }, 500);
  }
}

export async function auditRoute(request, env) {
  const url = new URL(request.url);

  if (url.pathname !== "/api/admin/audit") {
    return resposta({
      sucesso: false,
      erro: "Rota não encontrada."
    }, 404);
  }

  if (request.method !== "GET") {
    return resposta({
      sucesso: false,
      erro: "Método não permitido."
    }, 405);
  }

  return consultarAuditoria(request, env);
}


// YUMISITE — SISTEMA CENTRAL DE PERMISSÕES

import { verificarSessao } from "./discord_auth.js";

// VERIFICA SE O USUÁRIO POSSUI UMA PERMISSÃO
export async function verificarPermissao(request, env, permissao) {
  try {
    const usuario = await verificarSessao(request, env);

    if (!usuario) {
      return {
        autorizado: false,
        status: 401,
        erro: "Autenticação necessária."
      };
    }

    if (
      !Array.isArray(usuario.permissoes) ||
      !usuario.permissoes.includes(permissao)
    ) {
      return {
        autorizado: false,
        status: 403,
        erro: "Você não possui permissão para realizar esta ação."
      };
    }

    return {
      autorizado: true,
      usuario
    };

  } catch (erro) {
    console.error("Erro ao verificar permissão:", erro);

    return {
      autorizado: false,
      status: 500,
      erro: "Não foi possível verificar as permissões."
    };
  }
}

// PROTEGE UMA ROTA ADMINISTRATIVA
export async function exigirPermissao(request, env, permissao) {
  const resultado = await verificarPermissao(
    request,
    env,
    permissao
  );

  if (!resultado.autorizado) {
    return {
      permitido: false,
      response: new Response(
        JSON.stringify({
          sucesso: false,
          erro: resultado.erro
        }),
        {
          status: resultado.status,
          headers: {
            "Content-Type": "application/json; charset=utf-8",
            "Cache-Control": "no-store"
          }
        }
      )
    };
  }

  return {
    permitido: true,
    usuario: resultado.usuario
  };
}

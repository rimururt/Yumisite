
const COOKIE = "yumi_session";
const STATE_COOKIE = "yumi_oauth_state";
const SESSION_SECONDS = 60 * 60 * 24 * 7;
const CONFIG_KEY = "configuracoes_gerais";
const EQUIPE_KEY = "equipe_administrativa";
const LOG_PREFIX = "log:";

const ID_ANA = "1393606685024587797";
const ID_FUNDADOR_DESENVOLVEDOR = "1552100772466925615";

const FUNDADORES = {
  [ID_ANA]: {
    nome: "Ana Lopes",
    cargo: "Fundadora",
    permissoes: ["todas"],
    protegido: true
  },
  [ID_FUNDADOR_DESENVOLVEDOR]: {
    nome: "Fundador / Desenvolvedor",
    cargo: "Fundador / Desenvolvedor",
    permissoes: ["todas"],
    protegido: true
  }
};

const PERMISSOES_DELEGAVEIS = ["configuracoes", "logs"];
const ID_DISCORD_REGEX = /^\d{17,20}$/;

const APARENCIA_PADRAO = {
  tema: "sakura",
  corPrincipal: "#d66b9e",
  corSecundaria: "#a98bd4",
  logo: "",
  favicon: "",
  banner: "",
  animacoes: true
};

const CONFIG_PADRAO = {
  nome: "Yumi",
  descricao: "Seu bot multifuncional para Discord.",
  discord: "https://discord.gg/npD7aunX6h",
  manutencao: false,
  aparencia: APARENCIA_PADRAO
};

// ======================================================
// CENTRAL DE LOGS
// ======================================================

async function gravarLog(env, dados) {
  if (!env.YUMI_CONFIG) return false;

  try {
    const agora = Date.now();
    const id = crypto.randomUUID();

    const registro = {
      id,
      timestamp: new Date(agora).toISOString(),
      tipo: String(dados.tipo || "sistema").slice(0, 40),
      evento: String(dados.evento || "evento").slice(0, 100),
      origem: String(dados.origem || "site").slice(0, 40),
      usuario_id: String(dados.usuario_id || "").slice(0, 30),
      usuario_nome: String(dados.usuario_nome || "").slice(0, 100),
      guild_id: String(dados.guild_id || "").slice(0, 30),
      guild_nome: String(dados.guild_nome || "").slice(0, 100),
      detalhes: String(dados.detalhes || "").slice(0, 1000)
    };

    const chave = `${LOG_PREFIX}${agora.toString().padStart(13, "0")}:${id}`;

    await env.YUMI_CONFIG.put(
      chave,
      JSON.stringify(registro),
      { expirationTtl: 60 * 60 * 24 * 90 }
    );

    return true;
  } catch (erro) {
    console.error("Erro ao gravar log:", erro);
    return false;
  }
}

async function registrarEventoInterno(request, env) {
  if (!env.YUMI_LOGS_SECRET) {
    return json({ erro: "Autenticação dos logs não configurada." }, 503);
  }

  const autorizacao = request.headers.get("Authorization") || "";
  const esperado = `Bearer ${env.YUMI_LOGS_SECRET}`;

  if (autorizacao !== esperado) {
    return json({ erro: "Não autorizado." }, 401);
  }

  if (!env.YUMI_CONFIG) {
    return json({ erro: "Banco de dados indisponível." }, 503);
  }

  let dados;

  try {
    dados = await request.json();
  } catch {
    return json({ erro: "JSON inválido." }, 400);
  }

  if (
    !dados ||
    typeof dados !== "object" ||
    Array.isArray(dados)
  ) {
    return json({ erro: "Dados inválidos." }, 400);
  }

  const campos = [
    "tipo",
    "evento",
    "origem",
    "usuario_id",
    "usuario_nome",
    "guild_id",
    "guild_nome",
    "detalhes"
  ];

  for (const campo of campos) {
    if (
      dados[campo] !== undefined &&
      typeof dados[campo] !== "string"
    ) {
      return json({ erro: `Campo ${campo} inválido.` }, 400);
    }
  }

  const sucesso = await gravarLog(env, {
    ...dados,
    origem: dados.origem || "bot"
  });

  if (!sucesso) {
    return json({ erro: "Não foi possível registrar o evento." }, 500);
  }

  return json({
    sucesso: true,
    mensagem: "Evento registrado."
  });
}

async function consultarLogs(request, env) {
  const acesso = await exigirPermissao(request, env, "logs");

  if (!acesso.autorizado) {
    return acesso.resposta;
  }

  if (!env.YUMI_CONFIG) {
    return json({ erro: "Banco de dados indisponível." }, 503);
  }

  try {
    const url = new URL(request.url);

    const tipoFiltro = (url.searchParams.get("tipo") || "").slice(0, 40);
    const guildFiltro = (url.searchParams.get("guild_id") || "").slice(0, 30);
    const busca = (url.searchParams.get("busca") || "").toLowerCase().slice(0, 100);

    const limiteSolicitado = Number(url.searchParams.get("limite") || 100);
    const limite = Number.isFinite(limiteSolicitado)
      ? Math.min(Math.max(Math.floor(limiteSolicitado), 1), 100)
      : 100;

    const resultado = await env.YUMI_CONFIG.list({
      prefix: LOG_PREFIX,
      limit: 1000
    });

    const chaves = resultado.keys
      .sort((a, b) => b.name.localeCompare(a.name));

    const registros = await Promise.all(
      chaves.map(async item => {
        try {
          return await env.YUMI_CONFIG.get(item.name, "json");
        } catch {
          return null;
        }
      })
    );

    const filtrados = registros
      .filter(Boolean)
      .filter(log => !tipoFiltro || log.tipo === tipoFiltro)
      .filter(log => !guildFiltro || log.guild_id === guildFiltro)
      .filter(log => {
        if (!busca) return true;

        const texto = [
          log.evento,
          log.tipo,
          log.usuario_nome,
          log.usuario_id,
          log.guild_nome,
          log.guild_id,
          log.detalhes,
          log.origem
        ].join(" ").toLowerCase();

        return texto.includes(busca);
      })
      .slice(0, limite);

    return json({
      sucesso: true,
      total: filtrados.length,
      limite,
      logs: filtrados,
      proximaPaginaDisponivel: resultado.list_complete === false
    });
  } catch (erro) {
    console.error("Erro ao consultar logs:", erro);

    return json({
      erro: "Não foi possível carregar os registros."
    }, 500);
  }
}

// ======================================================
// EQUIPE
// ======================================================

async function obterEquipe(env) {
  let salvos = {};

  if (env.YUMI_CONFIG) {
    salvos = await env.YUMI_CONFIG.get(EQUIPE_KEY, "json") || {};
  }

  const equipe = {};

  if (salvos && typeof salvos === "object" && !Array.isArray(salvos)) {
    for (const [id, membro] of Object.entries(salvos)) {
      if (
        !ID_DISCORD_REGEX.test(id) ||
        !membro ||
        typeof membro !== "object" ||
        Array.isArray(membro) ||
        FUNDADORES[id]
      ) {
        continue;
      }

      const permissoes = Array.isArray(membro.permissoes)
        ? [...new Set(
            membro.permissoes.filter(p =>
              PERMISSOES_DELEGAVEIS.includes(p)
            )
          )]
        : [];

      equipe[id] = {
        nome: typeof membro.nome === "string"
          ? membro.nome.slice(0, 80)
          : "",
        cargo: "Moderador",
        permissoes,
        protegido: false
      };
    }
  }

  return { ...equipe, ...FUNDADORES };
}

async function obterCargo(userId, env) {
  const equipe = await obterEquipe(env);

  return equipe[userId] || {
    nome: "",
    cargo: "Usuário",
    permissoes: [],
    protegido: false
  };
}

async function salvarEquipe(env, equipe) {
  const membrosSalvos = {};

  for (const [id, membro] of Object.entries(equipe)) {
    if (FUNDADORES[id]) continue;

    membrosSalvos[id] = {
      nome: membro.nome,
      cargo: "Moderador",
      permissoes: membro.permissoes.filter(p =>
        PERMISSOES_DELEGAVEIS.includes(p)
      )
    };
  }

  await env.YUMI_CONFIG.put(
    EQUIPE_KEY,
    JSON.stringify(membrosSalvos)
  );
}

async function exigirFundadora(request, env) {
  if (!env.SESSION_SECRET) {
    return {
      autorizada: false,
      resposta: json({ erro: "Sessão não configurada." }, 503)
    };
  }

  const user = await readSession(request, env.SESSION_SECRET);

  if (!user) {
    return {
      autorizada: false,
      resposta: json({ erro: "Não autenticado." }, 401)
    };
  }

  if (user.id !== ID_ANA) {
    return {
      autorizada: false,
      resposta: json({
        erro: "Somente a Fundadora pode gerenciar a equipe."
      }, 403)
    };
  }

  return { autorizada: true, usuario: user };
}

// ======================================================
// RESPOSTAS E SESSÕES
// ======================================================

function json(data, status = 200) {
  return Response.json(data, {
    status,
    headers: {
      "Cache-Control": "no-store"
    }
  });
}

function base64url(bytes) {
  let binary = "";

  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }

  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function fromBase64url(value) {
  const normalized = value
    .replace(/-/g, "+")
    .replace(/_/g, "/");

  const binary = atob(normalized);

  return Uint8Array.from(
    binary,
    character => character.charCodeAt(0)
  );
}

async function sign(value, secret) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    {
      name: "HMAC",
      hash: "SHA-256"
    },
    false,
    ["sign"]
  );

  const signature = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(value)
  );

  return base64url(new Uint8Array(signature));
}

async function createSession(user, secret) {
  const payload = base64url(
    new TextEncoder().encode(
      JSON.stringify({
        id: user.id,
        username: user.username,
        global_name: user.global_name,
        avatar: user.avatar,
        exp: Math.floor(Date.now() / 1000) + SESSION_SECONDS
      })
    )
  );

  return payload + "." + await sign(payload, secret);
}

function getCookie(request, name) {
  const cookies = request.headers.get("Cookie") || "";

  const item = cookies
    .split(";")
    .map(value => value.trim())
    .find(value => value.startsWith(name + "="));

  return item ? item.slice(name.length + 1) : null;
}

async function readSession(request, secret) {
  const token = getCookie(request, COOKIE);

  if (!token) return null;

  const parts = token.split(".");

  if (parts.length !== 2) return null;

  const [payload, signature] = parts;

  try {
    const key = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(secret),
      {
        name: "HMAC",
        hash: "SHA-256"
      },
      false,
      ["verify"]
    );

    const valid = await crypto.subtle.verify(
      "HMAC",
      key,
      fromBase64url(signature),
      new TextEncoder().encode(payload)
    );

    if (!valid) return null;

    const user = JSON.parse(
      new TextDecoder().decode(fromBase64url(payload))
    );

    if (
      !user.id ||
      !user.exp ||
      user.exp < Math.floor(Date.now() / 1000)
    ) {
      return null;
    }

    return user;
  } catch {
    return null;
  }
}

function cookie(name, value, maxAge, path = "/") {
  return `${name}=${value}; Path=${path}; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
}

async function exigirPermissao(request, env, permissao) {
  if (!env.SESSION_SECRET) {
    return {
      autorizado: false,
      resposta: json({ erro: "Sessão não configurada." }, 503)
    };
  }

  const user = await readSession(request, env.SESSION_SECRET);

  if (!user) {
    return {
      autorizado: false,
      resposta: json({ erro: "Não autenticado." }, 401)
    };
  }

  const acesso = await obterCargo(user.id, env);

  const autorizado =
    acesso.permissoes.includes("todas") ||
    acesso.permissoes.includes(permissao);

  if (!autorizado) {
    return {
      autorizado: false,
      resposta: json({ erro: "Acesso negado." }, 403)
    };
  }

  return {
    autorizado: true,
    usuario: user,
    acesso
  };
}

// ======================================================
// CONFIGURAÇÕES
// ======================================================

async function obterConfiguracoes(env) {
  const salvas = await env.YUMI_CONFIG.get(CONFIG_KEY, "json");

  return {
    ...CONFIG_PADRAO,
    ...(salvas || {}),
    aparencia: {
      ...APARENCIA_PADRAO,
      ...((salvas && salvas.aparencia) || {})
    }
  };
}

function validarUrlImagem(valor, campo) {
  if (typeof valor !== "string" || valor.length > 1000) {
    return `${campo} inválido.`;
  }

  if (!valor.trim()) return null;

  try {
    const url = new URL(valor);

    if (url.protocol !== "https:") {
      return `${campo} precisa utilizar HTTPS.`;
    }

    return null;
  } catch {
    return `${campo} precisa ser uma URL válida.`;
  }
}

function validarConfiguracoes(dados) {
  if (
    !dados ||
    typeof dados !== "object" ||
    Array.isArray(dados)
  ) {
    return "Dados inválidos.";
  }

  if (
    typeof dados.nome !== "string" ||
    !dados.nome.trim() ||
    dados.nome.length > 80
  ) {
    return "Nome inválido. Use até 80 caracteres.";
  }

  if (
    typeof dados.descricao !== "string" ||
    dados.descricao.length > 500
  ) {
    return "Descrição inválida. Use até 500 caracteres.";
  }

  if (
    typeof dados.discord !== "string" ||
    dados.discord.length > 300
  ) {
    return "Link do Discord inválido.";
  }

  if (
    dados.discord &&
    !/^https:\/\/(discord\.gg|discord\.com)\/[^\s]+$/i.test(
      dados.discord
    )
  ) {
    return "Informe um link HTTPS válido do Discord.";
  }

  if (typeof dados.manutencao !== "boolean") {
    return "O campo manutenção precisa ser verdadeiro ou falso.";
  }

  const aparencia = dados.aparencia;

  if (
    !aparencia ||
    typeof aparencia !== "object" ||
    Array.isArray(aparencia)
  ) {
    return "Configurações de aparência inválidas.";
  }

  const temas = ["sakura", "rosa", "lilas", "claro"];

  if (!temas.includes(aparencia.tema)) {
    return "Selecione um tema válido.";
  }

  const cores = [
    aparencia.corPrincipal,
    aparencia.corSecundaria
  ];

  if (
    cores.some(cor =>
      typeof cor !== "string" ||
      !/^#[0-9a-fA-F]{6}$/.test(cor)
    )
  ) {
    return "As cores precisam estar no formato hexadecimal.";
  }

  if (typeof aparencia.animacoes !== "boolean") {
    return "A opção de animações precisa ser verdadeira ou falsa.";
  }

  const erroLogo = validarUrlImagem(aparencia.logo, "Logo");
  if (erroLogo) return erroLogo;

  const erroFavicon = validarUrlImagem(aparencia.favicon, "Favicon");
  if (erroFavicon) return erroFavicon;

  const erroBanner = validarUrlImagem(aparencia.banner, "Banner");
  if (erroBanner) return erroBanner;

  return null;
}

// ======================================================
// WORKER
// ======================================================

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    const redirectUri =
      `${url.origin}/auth/discord/callback`;

    // STATUS
    if (url.pathname === "/api/status") {
      return json({
        online: true,
        projeto: "YumiSite",
        client_id_configurado: Boolean(env.DISCORD_CLIENT_ID),
        secret_configurado: Boolean(env.DISCORD_CLIENT_SECRET),
        sessao_configurada: Boolean(env.SESSION_SECRET),
        logs_secret_configurado: Boolean(env.YUMI_LOGS_SECRET),
        assets_configurado: Boolean(env.ASSETS),
        kv_configurado: Boolean(env.YUMI_CONFIG)
      });
    }

    // RECEBER LOGS DO BOT
    if (url.pathname === "/api/internal/logs") {
      if (request.method !== "POST") {
        return json({ erro: "Método não permitido." }, 405);
      }

      return registrarEventoInterno(request, env);
    }

    // CONSULTAR LOGS DO PAINEL
    if (url.pathname === "/api/admin/logs") {
      if (request.method !== "GET") {
        return json({ erro: "Método não permitido." }, 405);
      }

      return consultarLogs(request, env);
    }

    // CONFIGURAÇÕES PÚBLICAS
    if (url.pathname === "/api/public/configuracoes") {
      if (request.method !== "GET") {
        return json({ erro: "Método não permitido." }, 405);
      }

      if (!env.YUMI_CONFIG) {
        return json({ erro: "Configurações indisponíveis." }, 503);
      }

      try {
        return json({
          sucesso: true,
          configuracoes: await obterConfiguracoes(env)
        });
      } catch {
        return json({
          erro: "Não foi possível carregar as configurações."
        }, 500);
      }
    }

    // INICIAR LOGIN
    if (url.pathname === "/auth/discord") {
      if (!env.DISCORD_CLIENT_ID) {
        return json({ erro: "Client ID não configurado." }, 503);
      }

      const state = crypto.randomUUID();

      const authorize = new URL(
        "https://discord.com/oauth2/authorize"
      );

      authorize.searchParams.set("client_id", env.DISCORD_CLIENT_ID);
      authorize.searchParams.set("redirect_uri", redirectUri);
      authorize.searchParams.set("response_type", "code");
      authorize.searchParams.set("scope", "identify");
      authorize.searchParams.set("state", state);

      return new Response(null, {
        status: 302,
        headers: {
          Location: authorize.toString(),
          "Set-Cookie": cookie(
            STATE_COOKIE,
            state,
            600,
            "/auth/discord/callback"
          ),
          "Cache-Control": "no-store"
        }
      });
    }

    // RETORNO DO LOGIN
    if (url.pathname === "/auth/discord/callback") {
      if (
        !env.DISCORD_CLIENT_ID ||
        !env.DISCORD_CLIENT_SECRET ||
        !env.SESSION_SECRET
      ) {
        return json({
          erro: "Configuração de autenticação incompleta."
        }, 503);
      }

      const code = url.searchParams.get("code");
      const state = url.searchParams.get("state");
      const savedState = getCookie(request, STATE_COOKIE);

      if (
        !code ||
        !state ||
        !savedState ||
        state !== savedState
      ) {
        return json({
          erro: "Validação de acesso falhou."
        }, 400);
      }

      try {
        const tokenResponse = await fetch(
          "https://discord.com/api/oauth2/token",
          {
            method: "POST",
            headers: {
              "Content-Type": "application/x-www-form-urlencoded"
            },
            body: new URLSearchParams({
              client_id: env.DISCORD_CLIENT_ID,
              client_secret: env.DISCORD_CLIENT_SECRET,
              grant_type: "authorization_code",
              code,
              redirect_uri: redirectUri
            })
          }
        );

        if (!tokenResponse.ok) {
          return json({
            erro: "Não foi possível autenticar no Discord."
          }, 401);
        }

        const tokenData = await tokenResponse.json();

        const userResponse = await fetch(
          "https://discord.com/api/users/@me",
          {
            headers: {
              Authorization: `Bearer ${tokenData.access_token}`
            }
          }
        );

        if (!userResponse.ok) {
          return json({
            erro: "Não foi possível identificar a conta."
          }, 401);
        }

        const user = await userResponse.json();

        const session = await createSession(
          user,
          env.SESSION_SECRET
        );

        await gravarLog(env, {
          tipo: "autenticacao",
          evento: "login",
          origem: "site",
          usuario_id: user.id,
          usuario_nome: user.global_name || user.username,
          detalhes: "Login realizado no painel administrativo."
        });

        const headers = new Headers();

        headers.set("Location", "/admin.html");
        headers.set("Cache-Control", "no-store");

        headers.append(
          "Set-Cookie",
          cookie(STATE_COOKIE, "", 0, "/auth/discord/callback")
        );

        headers.append(
          "Set-Cookie",
          cookie(COOKIE, session, SESSION_SECONDS)
        );

        return new Response(null, {
          status: 302,
          headers
        });
      } catch {
        return json({
          erro: "Falha durante a autenticação."
        }, 500);
      }
    }

    // VERIFICAR SESSÃO
    if (url.pathname === "/api/session-check") {
      const token = getCookie(request, COOKIE);

      const user = env.SESSION_SECRET
        ? await readSession(request, env.SESSION_SECRET)
        : null;

      return json({
        cookie_recebido: Boolean(token),
        sessao_valida: Boolean(user),
        segredo_configurado: Boolean(env.SESSION_SECRET)
      });
    }

    // TESTE DE PERMISSÃO
    if (url.pathname === "/api/admin/secure-test") {
      if (request.method !== "GET") {
        return json({ erro: "Método não permitido." }, 405);
      }

      const acesso = await exigirPermissao(
        request,
        env,
        "tecnico"
      );

      if (!acesso.autorizado) {
        return acesso.resposta;
      }

      return json({
        autorizado: true,
        mensagem: "Acesso administrativo autorizado.",
        cargo: acesso.acesso.cargo
      });
    }

    // CONSULTAR E SALVAR CONFIGURAÇÕES
    if (url.pathname === "/api/admin/configuracoes") {
      if (
        request.method !== "GET" &&
        request.method !== "POST"
      ) {
        return json({ erro: "Método não permitido." }, 405);
      }

      const acesso = await exigirPermissao(
        request,
        env,
        "configuracoes"
      );

      if (!acesso.autorizado) {
        return acesso.resposta;
      }

      if (!env.YUMI_CONFIG) {
        return json({
          erro: "KV não está conectado ao Worker."
        }, 503);
      }

      if (request.method === "GET") {
        try {
          return json({
            sucesso: true,
            configuracoes: await obterConfiguracoes(env)
          });
        } catch {
          return json({
            erro: "Não foi possível ler as configurações."
          }, 500);
        }
      }

      let dados;

      try {
        dados = await request.json();
      } catch {
        return json({ erro: "JSON inválido." }, 400);
      }

      try {
        const atuais = await obterConfiguracoes(env);

        const novas = {
          ...atuais,
          nome: dados?.nome ?? atuais.nome,
          descricao: dados?.descricao ?? atuais.descricao,
          discord: dados?.discord ?? atuais.discord,
          manutencao: dados?.manutencao ?? atuais.manutencao,
          aparencia: {
            ...atuais.aparencia,
            ...(dados?.aparencia || {})
          }
        };

        const erro = validarConfiguracoes(novas);

        if (erro) {
          return json({ erro }, 400);
        }

        await env.YUMI_CONFIG.put(
          CONFIG_KEY,
          JSON.stringify(novas)
        );

        await gravarLog(env, {
          tipo: "configuracoes",
          evento: "configuracoes_alteradas",
          origem: "site",
          usuario_id: acesso.usuario.id,
          usuario_nome: acesso.usuario.global_name || acesso.usuario.username,
          detalhes: "As configurações gerais do site foram atualizadas."
        });

        return json({
          sucesso: true,
          mensagem: "Configurações salvas.",
          configuracoes: await obterConfiguracoes(env)
        });
      } catch {
        return json({
          erro: "Não foi possível salvar as configurações."
        }, 500);
      }
    }

    // GERENCIAR EQUIPE
    if (url.pathname === "/api/admin/equipe") {
      if (
        request.method !== "GET" &&
        request.method !== "POST"
      ) {
        return json({ erro: "Método não permitido." }, 405);
      }

      const acessoEquipe = await exigirFundadora(request, env);

      if (!acessoEquipe.autorizada) {
        return acessoEquipe.resposta;
      }

      if (!env.YUMI_CONFIG) {
        return json({
          erro: "KV não está conectado ao Worker."
        }, 503);
      }

      if (request.method === "GET") {
        try {
          const equipe = await obterEquipe(env);

          const membros = Object.entries(equipe).map(([id, membro]) => ({
            id,
            nome: membro.nome || "",
            cargo: membro.cargo,
            permissoes: membro.permissoes,
            protegido: membro.protegido === true
          }));

          return json({
            sucesso: true,
            membros,
            permissoesDisponiveis: PERMISSOES_DELEGAVEIS
          });
        } catch {
          return json({
            erro: "Não foi possível carregar a equipe."
          }, 500);
        }
      }

      let dados;

      try {
        dados = await request.json();
      } catch {
        return json({ erro: "JSON inválido." }, 400);
      }

      const acao = dados?.acao;
      const id = typeof dados?.id === "string"
        ? dados.id.trim()
        : "";

      if (!ID_DISCORD_REGEX.test(id)) {
        return json({
          erro: "Informe um ID de usuário Discord válido (17 a 20 números)."
        }, 400);
      }

      if (FUNDADORES[id]) {
        return json({
          erro: "Os fundadores são protegidos e não podem ser alterados por esta área."
        }, 403);
      }

      try {
        const equipe = await obterEquipe(env);

        if (acao === "remover") {
          if (!equipe[id]) {
            return json({
              erro: "Esse membro não está cadastrado."
            }, 404);
          }

          const membroRemovido = equipe[id];

          delete equipe[id];

          await salvarEquipe(env, equipe);

          await gravarLog(env, {
            tipo: "equipe",
            evento: "membro_removido",
            origem: "site",
            usuario_id: acessoEquipe.usuario.id,
            usuario_nome: acessoEquipe.usuario.global_name || acessoEquipe.usuario.username,
            detalhes: `Membro removido: ${membroRemovido.nome || id} (${id}).`
          });

          return json({
            sucesso: true,
            mensagem: "Membro removido da equipe."
          });
        }

        if (acao !== "salvar") {
          return json({ erro: "Ação inválida." }, 400);
        }

        const nome = typeof dados.nome === "string"
          ? dados.nome.trim()
          : "";

        if (!nome || nome.length > 80) {
          return json({
            erro: "Informe um nome de exibição com até 80 caracteres."
          }, 400);
        }

        if (!Array.isArray(dados.permissoes)) {
          return json({
            erro: "Selecione as permissões do membro."
          }, 400);
        }

        const permissoes = [...new Set(dados.permissoes)];

        if (
          permissoes.length === 0 ||
          permissoes.some(p =>
            !PERMISSOES_DELEGAVEIS.includes(p)
          )
        ) {
          return json({
            erro: "Permissões inválidas. Acesso técnico e acesso total são exclusivos dos fundadores."
          }, 400);
        }

        const jaExistia = Boolean(equipe[id]);

        equipe[id] = {
          nome,
          cargo: "Moderador",
          permissoes,
          protegido: false
        };

        await salvarEquipe(env, equipe);

        await gravarLog(env, {
          tipo: "equipe",
          evento: jaExistia ? "membro_atualizado" : "membro_adicionado",
          origem: "site",
          usuario_id: acessoEquipe.usuario.id,
          usuario_nome: acessoEquipe.usuario.global_name || acessoEquipe.usuario.username,
          detalhes: `${jaExistia ? "Membro atualizado" : "Membro adicionado"}: ${nome} (${id}). Permissões: ${permissoes.join(", ")}.`
        });

        return json({
          sucesso: true,
          mensagem: "Membro da equipe salvo."
        });
      } catch {
        return json({
          erro: "Não foi possível atualizar a equipe."
        }, 500);
      }
    }

    // IDENTIFICAR USUÁRIO E PERMISSÕES
    if (url.pathname === "/api/me") {
      if (!env.SESSION_SECRET) {
        return json({ erro: "Sessão não configurada." }, 503);
      }

      const user = await readSession(request, env.SESSION_SECRET);

      if (!user) {
        return json({
          autenticado: false,
          autorizado: false
        }, 401);
      }

      const acesso = await obterCargo(user.id, env);

      const autorizado =
        acesso.permissoes.includes("todas") ||
        acesso.permissoes.includes("configuracoes") ||
        acesso.permissoes.includes("tecnico") ||
        acesso.permissoes.includes("logs");

      return json({
        autenticado: true,
        autorizado,
        usuario: {
          ...user,
          cargo: acesso.cargo,
          permissoes: acesso.permissoes
        },
        cargo: acesso.cargo,
        permissoes: acesso.permissoes
      });
    }

    // SAIR DO PAINEL
    if (url.pathname === "/auth/logout") {
      const usuario = env.SESSION_SECRET
        ? await readSession(request, env.SESSION_SECRET)
        : null;

      if (usuario) {
        await gravarLog(env, {
          tipo: "autenticacao",
          evento: "logout",
          origem: "site",
          usuario_id: usuario.id,
          usuario_nome: usuario.global_name || usuario.username,
          detalhes: "Sessão encerrada no painel administrativo."
        });
      }

      return new Response(null, {
        status: 302,
        headers: {
          Location: "/admin.html",
          "Set-Cookie": cookie(COOKIE, "", 0),
          "Cache-Control": "no-store"
        }
      });
    }

    // ARQUIVOS DO SITE
    if (!env.ASSETS) {
      return json({
        erro: "Arquivos estáticos não configurados."
      }, 503);
    }

    return env.ASSETS.fetch(request);
  }
};

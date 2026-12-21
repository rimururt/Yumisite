
// YUMISITE — SISTEMA DE APROVAÇÕES

const API_AUTH = "/api/auth/me";
const API_LOGIN = "/api/auth/discord";
const API_LOGOUT = "/api/auth/logout";
const API_APPROVALS = "/api/admin/site-approvals";

const elements = {
  loginStatus: document.getElementById("approvalLoginStatus"),
  login: document.getElementById("approvalLogin"),
  logout: document.getElementById("approvalLogout"),
  user: document.getElementById("approvalUser"),
  content: document.getElementById("approvalContent"),
  refresh: document.getElementById("refreshApprovals"),
  status: document.getElementById("approvalStatus"),
  list: document.getElementById("approvalList")
};

let usuarioAtual = null;
let carregando = false;

function mostrarMensagem(elemento, mensagem, tipo = "") {
  if (!elemento) return;

  elemento.textContent = mensagem;
  elemento.dataset.type = tipo;
}

async function requisicao(url, opcoes = {}) {
  const resposta = await fetch(url, {
    credentials: "same-origin",
    cache: "no-store",
    ...opcoes,
    headers: {
      ...(opcoes.headers || {})
    }
  });

  let dados;

  try {
    dados = await resposta.json();
  } catch {
    throw new Error("O servidor retornou uma resposta inválida.");
  }

  if (!resposta.ok || dados.sucesso === false) {
    const erro = new Error(
      dados.erro || `Erro na solicitação (${resposta.status}).`
    );

    erro.status = resposta.status;
    throw erro;
  }

  return dados;
}

// VERIFICAÇÃO DO CARGO DE FUNDADOR

function ehFundador(usuario) {
  return Array.isArray(usuario?.cargos) &&
    usuario.cargos.some(cargo => {
      if (typeof cargo === "string") {
        return cargo === "fundador";
      }

      return cargo?.chave === "fundador" ||
        cargo?.role_key === "fundador";
    });
}

function formatarData(data) {
  if (!data) return "Data não informada";

  const valor = new Date(data);

  if (Number.isNaN(valor.getTime())) {
    return data;
  }

  return valor.toLocaleString("pt-BR", {
    dateStyle: "short",
    timeStyle: "short"
  });
}

function criarElemento(tag, classe, texto) {
  const elemento = document.createElement(tag);

  if (classe) elemento.className = classe;
  if (texto !== undefined) elemento.textContent = texto;

  return elemento;
}

function mostrarAcessoNegado() {
  elements.content.hidden = true;
  elements.logout.hidden = false;
  elements.user.hidden = false;

  mostrarMensagem(
    elements.loginStatus,
    "Sua conta não possui o cargo de Fundador. Esta área é exclusiva dos fundadores.",
    "error"
  );
}

function mostrarErroAPI(erro) {
  if (erro.status === 401) {
    mostrarMensagem(
      elements.status,
      "Sua sessão expirou. Entre novamente com o Discord.",
      "error"
    );
    return;
  }

  if (erro.status === 403) {
    mostrarMensagem(
      elements.status,
      "Acesso negado. Somente fundadores autorizados podem revisar solicitações.",
      "error"
    );
    return;
  }

  mostrarMensagem(
    elements.status,
    erro.message || "Não foi possível carregar as solicitações.",
    "error"
  );
}

// CONFIGURAÇÕES

function criarCampoAlteracao(rotulo, valor) {
  const paragrafo = criarElemento("p");
  const titulo = criarElemento("strong", "", `${rotulo}: `);

  const conteudo = document.createTextNode(
    valor === null || valor === undefined || valor === ""
      ? "Vazio"
      : String(valor)
  );

  paragrafo.append(titulo, conteudo);

  return paragrafo;
}

function montarConfiguracoes(dados) {
  const container = criarElemento("div", "approval-data");

  container.appendChild(
    criarElemento("h4", "", "Alterações nas configurações do site")
  );

  const configuracoes = dados.configuracoes || {};

  const campos = [
    ["Título principal", "hero_title"],
    ["Descrição principal", "hero_description"],
    ["Título sobre", "about_title"],
    ["Descrição sobre", "about_description"]
  ];

  for (const [rotulo, chave] of campos) {
    container.appendChild(
      criarCampoAlteracao(rotulo, configuracoes[chave])
    );
  }

  return container;
}

// RECURSOS

function montarRecursos(dados) {
  const container = criarElemento("div", "approval-data");

  container.appendChild(
    criarElemento("h4", "", "Alterações nos recursos do site")
  );

  const recursos = Array.isArray(dados.recursos)
    ? dados.recursos
    : [];

  if (recursos.length === 0) {
    container.appendChild(
      criarElemento("p", "", "A lista de recursos está vazia.")
    );

    return container;
  }

  recursos.forEach((recurso, indice) => {
    const item = criarElemento("div", "approval-resource");

    item.appendChild(
      criarElemento(
        "strong",
        "",
        recurso.title || `Recurso ${indice + 1}`
      )
    );

    item.appendChild(
      criarElemento(
        "p",
        "",
        recurso.description || "Sem descrição."
      )
    );

    item.appendChild(
      criarElemento(
        "small",
        "",
        `Identificador: ${recurso.id || "Não informado"}`
      )
    );

    container.appendChild(item);
  });

  return container;
}

// IMAGENS E BANNERS

function montarImagens(dados) {
  const container = criarElemento("div", "approval-data");

  container.appendChild(
    criarElemento("h4", "", "Imagens e banners propostos")
  );

  const imagens = Array.isArray(dados.imagens)
    ? dados.imagens
    : [];

  if (imagens.length === 0) {
    container.appendChild(
      criarElemento("p", "", "A lista de imagens está vazia.")
    );

    return container;
  }

  imagens.forEach((imagem, indice) => {
    const item = criarElemento("div", "approval-resource");

    const titulo = criarElemento(
      "strong",
      "",
      imagem.title || `Imagem ${indice + 1}`
    );

    item.appendChild(titulo);

    item.appendChild(
      criarElemento(
        "p",
        "",
        imagem.description || "Sem descrição."
      )
    );

    const caminhoValido =
      typeof imagem.image_url === "string" &&
      /^\/images\/[A-Za-z0-9][A-Za-z0-9._-]{0,120}\.(png|jpe?g|webp|gif)$/i.test(imagem.image_url) &&
      !imagem.image_url.includes("..");

    if (caminhoValido) {
      const imagemPreview = document.createElement("img");

      imagemPreview.src = imagem.image_url;
      imagemPreview.alt = imagem.title || "Imagem enviada para aprovação";
      imagemPreview.loading = "lazy";
      imagemPreview.decoding = "async";

      imagemPreview.style.display = "block";
      imagemPreview.style.width = "100%";
      imagemPreview.style.maxWidth = "520px";
      imagemPreview.style.maxHeight = "280px";
      imagemPreview.style.objectFit = "contain";
      imagemPreview.style.margin = "12px 0";
      imagemPreview.style.borderRadius = "12px";
      imagemPreview.style.background = "#fff";

      imagemPreview.addEventListener("error", () => {
        imagemPreview.replaceWith(
          criarElemento(
            "p",
            "",
            "Não foi possível carregar esta imagem. Verifique se o arquivo existe no site."
          )
        );
      }, { once: true });

      item.appendChild(imagemPreview);

      item.appendChild(
        criarElemento(
          "small",
          "",
          `Arquivo: ${imagem.image_url}`
        )
      );
    } else {
      item.appendChild(
        criarElemento(
          "p",
          "",
          "Caminho da imagem inválido. Não aprove esta solicitação."
        )
      );
    }

    container.appendChild(item);
  });

  return container;
}

// IDENTIFICAR O TIPO DA SOLICITAÇÃO

function montarDados(solicitacao) {
  if (solicitacao.tipo === "site_settings") {
    return montarConfiguracoes(solicitacao.dados || {});
  }

  if (solicitacao.tipo === "resources") {
    return montarRecursos(solicitacao.dados || {});
  }

  if (solicitacao.tipo === "images") {
    return montarImagens(solicitacao.dados || {});
  }

  const container = criarElemento("div", "approval-data");

  container.appendChild(
    criarElemento("h4", "", "Dados da solicitação")
  );

  container.appendChild(
    criarElemento(
      "p",
      "",
      "Tipo de alteração não reconhecido. Não aprove esta solicitação."
    )
  );

  return container;
}

function nomeTipo(tipo) {
  const nomes = {
    site_settings: "Configurações do site",
    resources: "Recursos",
    images: "Imagens e banners"
  };

  return nomes[tipo] || "Tipo desconhecido";
}

// CARTÃO DA SOLICITAÇÃO

function criarSolicitacao(solicitacao) {
  const card = criarElemento("article", "approval-card");

  const cabecalho = criarElemento("div", "approval-card-header");

  const titulo = criarElemento(
    "h3",
    "",
    `Solicitação #${solicitacao.id}`
  );

  const tipo = criarElemento(
    "span",
    "approval-type",
    nomeTipo(solicitacao.tipo)
  );

  cabecalho.append(titulo, tipo);
  card.appendChild(cabecalho);

  const meta = criarElemento("div", "approval-meta");

  meta.appendChild(
    criarElemento(
      "p",
      "",
      `Enviado por: ${solicitacao.enviado_por || "Não identificado"}`
    )
  );

  meta.appendChild(
    criarElemento(
      "p",
      "",
      `Enviado em: ${formatarData(solicitacao.criado_em)}`
    )
  );

  card.appendChild(meta);
  card.appendChild(montarDados(solicitacao));

  const nota = document.createElement("textarea");

  nota.className = "approval-note";
  nota.maxLength = 500;
  nota.placeholder = "Observação da decisão (opcional)...";

  nota.setAttribute(
    "aria-label",
    `Observação da solicitação ${solicitacao.id}`
  );

  card.appendChild(nota);

  const acoes = criarElemento("div", "approval-actions");

  const aprovar = criarElemento(
    "button",
    "botao botao-principal",
    "✓ Aprovar"
  );

  aprovar.type = "button";

  const rejeitar = criarElemento(
    "button",
    "botao",
    "✕ Rejeitar"
  );

  rejeitar.type = "button";

  aprovar.addEventListener("click", () => {
    decidirSolicitacao(
      solicitacao.id,
      "aprovada",
      nota,
      acoes
    );
  });

  rejeitar.addEventListener("click", () => {
    decidirSolicitacao(
      solicitacao.id,
      "rejeitada",
      nota,
      acoes
    );
  });

  acoes.append(aprovar, rejeitar);
  card.appendChild(acoes);

  return card;
}

// CARREGAR SOLICITAÇÕES

async function carregarSolicitacoes() {
  if (
    carregando ||
    !usuarioAtual ||
    !ehFundador(usuarioAtual)
  ) {
    return;
  }

  carregando = true;
  elements.refresh.disabled = true;
  elements.list.replaceChildren();

  mostrarMensagem(
    elements.status,
    "Carregando solicitações..."
  );

  try {
    const dados = await requisicao(API_APPROVALS);

    const solicitacoes = Array.isArray(dados.solicitacoes)
      ? dados.solicitacoes
      : [];

    if (solicitacoes.length === 0) {
      mostrarMensagem(
        elements.status,
        "Tudo em dia! Não existem solicitações pendentes.",
        "success"
      );

      elements.list.appendChild(
        criarElemento(
          "div",
          "approval-empty",
          "🌸 Nenhuma alteração aguardando aprovação."
        )
      );

      return;
    }

    mostrarMensagem(
      elements.status,
      `${solicitacoes.length} solicitação(ões) aguardando análise.`
    );

    solicitacoes.forEach(solicitacao => {
      elements.list.appendChild(
        criarSolicitacao(solicitacao)
      );
    });

  } catch (erro) {
    mostrarErroAPI(erro);

  } finally {
    carregando = false;
    elements.refresh.disabled = false;
  }
}

// APROVAR OU REJEITAR

async function decidirSolicitacao(
  id,
  decisao,
  campoNota,
  container
) {
  if (!usuarioAtual || !ehFundador(usuarioAtual)) {
    mostrarMensagem(
      elements.status,
      "Apenas fundadores podem realizar esta ação.",
      "error"
    );

    return;
  }

  const botoes = container.querySelectorAll("button");

  botoes.forEach(botao => {
    botao.disabled = true;
  });

  mostrarMensagem(
    elements.status,
    decisao === "aprovada"
      ? `Aprovando solicitação #${id}...`
      : `Rejeitando solicitação #${id}...`
  );

  try {
    const dados = await requisicao(API_APPROVALS, {
      method: "POST",

      headers: {
        "Content-Type": "application/json"
      },

      body: JSON.stringify({
        id,
        decisao,
        nota: campoNota.value.trim()
      })
    });

    mostrarMensagem(
      elements.status,
      dados.mensagem ||
        (
          decisao === "aprovada"
            ? "Solicitação aprovada."
            : "Solicitação rejeitada."
        ),
      "success"
    );

    await carregarSolicitacoes();

  } catch (erro) {
    mostrarErroAPI(erro);

    botoes.forEach(botao => {
      botao.disabled = false;
    });
  }
}

// AUTENTICAÇÃO

async function verificarConta() {
  elements.content.hidden = true;
  elements.login.hidden = true;
  elements.logout.hidden = true;
  elements.user.hidden = true;

  mostrarMensagem(elements.loginStatus, "Verificando sua conta...");

  try {
    const dados = await requisicao(API_AUTH);

    if (!dados.autenticado || !dados.usuario) {
      usuarioAtual = null;

      mostrarMensagem(
        elements.loginStatus,
        "Entre com sua conta Discord para continuar."
      );

      elements.login.hidden = false;
      return;
    }

    usuarioAtual = dados.usuario;

    elements.user.textContent =
      `Conectado como ${usuarioAtual.nome || usuarioAtual.username || "usuário"}`;

    elements.user.hidden = false;
    elements.logout.hidden = false;

    if (!ehFundador(usuarioAtual)) {
      mostrarAcessoNegado();
      return;
    }

    mostrarMensagem(
      elements.loginStatus,
      "Acesso de fundador confirmado.",
      "success"
    );

    elements.content.hidden = false;

    await carregarSolicitacoes();

  } catch (erro) {
    mostrarMensagem(
      elements.loginStatus,
      erro.message || "Não foi possível verificar sua conta.",
      "error"
    );

    elements.login.hidden = true;
  }
}

elements.login.addEventListener("click", () => {
  window.location.assign(API_LOGIN);
});

elements.logout.addEventListener("click", async () => {
  elements.logout.disabled = true;

  try {
    await requisicao(API_LOGOUT, {
      method: "POST",

      headers: {
        "Content-Type": "application/json"
      },

      body: JSON.stringify({})
    });

    window.location.reload();

  } catch (erro) {
    mostrarMensagem(
      elements.loginStatus,
      erro.message || "Não foi possível sair da conta.",
      "error"
    );

    elements.logout.disabled = false;
  }
});

elements.refresh.addEventListener(
  "click",
  carregarSolicitacoes
);

verificarConta();


 // YUMISITE — EDITOR DE IMAGENS E BANNERS

const ROTA = "/api/admin/site-images";
const LIMITE = 30;

export function inicializarImagens({
  elementos,
  aoExpirarSessao
}) {
  const {
    imagesPanel,
    imagesStatus,
    imagesList,
    addImage,
    saveImages
  } = elementos;

  let autorizado = false;
  let carregando = false;
  let salvando = false;
  let contador = 0;

  function informar(mensagem) {
    if (imagesStatus) {
      imagesStatus.textContent = mensagem;
    }
  }

  function bloquear(valor) {
    if (addImage) addImage.disabled = valor;
    if (saveImages) saveImages.disabled = valor;

    imagesList?.querySelectorAll("input, textarea, button")
      .forEach(elemento => {
        elemento.disabled = valor;
      });
  }

  async function lerJSON(resposta) {
    try {
      return await resposta.json();
    } catch {
      return null;
    }
  }

  function tratarAutorizacao(status) {
    if (status === 401 || status === 403) {
      autorizado = false;
      bloquear(true);

      informar(
        status === 401
          ? "Sua sessão expirou. Entre novamente."
          : "Você não possui permissão para gerenciar imagens."
      );

      if (status === 401) aoExpirarSessao?.();

      return true;
    }

    return false;
  }

  function elemento(tag, classe, texto) {
    const item = document.createElement(tag);

    if (classe) item.className = classe;
    if (texto !== undefined) item.textContent = texto;

    return item;
  }

  function obterImagens() {
    return Array.from(
      imagesList.querySelectorAll("[data-image-id]")
    ).map(card => ({
      id: card.dataset.imageId,
      title: card.querySelector(".image-title").value.trim(),
      description: card.querySelector(".image-description").value.trim(),
      image_url: card.querySelector(".image-url").value.trim()
    }));
  }

  function atualizarNumeracao() {
    imagesList.querySelectorAll("[data-image-id]")
      .forEach((card, indice) => {
        card.querySelector("h3").textContent = `Imagem ${indice + 1}`;
      });
  }

  function atualizarPrevia(card) {
    const endereco = card.querySelector(".image-url").value.trim();
    const previa = card.querySelector(".image-preview");

    previa.replaceChildren();

    if (!endereco) {
      previa.textContent = "A prévia aparecerá aqui.";
      return;
    }

    if (!/^\/images\/[A-Za-z0-9][A-Za-z0-9._-]{0,120}\.(png|jpe?g|webp|gif)$/i.test(endereco) || endereco.includes("..")) {
      previa.textContent = "Informe um caminho local válido.";
      return;
    }

    const imagem = document.createElement("img");
    imagem.src = endereco;
    imagem.alt = "Prévia da imagem cadastrada";
    imagem.loading = "lazy";

    imagem.addEventListener("error", () => {
      previa.textContent = "Não foi possível carregar esta imagem. Confira o arquivo no GitHub.";
    });

    previa.appendChild(imagem);
  }

  function renderizar(imagens) {
    imagesList.replaceChildren();

    imagens.forEach((imagem, indice) => {
      const card = elemento("article", "admin-card image-item");
      card.dataset.imageId = imagem.id;

      const titulo = elemento("h3", "", `Imagem ${indice + 1}`);

      const labelNome = elemento("label", "", "Nome da imagem");
      const nome = elemento("input", "image-title");
      nome.type = "text";
      nome.maxLength = 80;
      nome.value = imagem.title || "";

      const labelDescricao = elemento("label", "", "Descrição");
      const descricao = elemento("textarea", "image-description");
      descricao.rows = 3;
      descricao.maxLength = 300;
      descricao.value = imagem.description || "";

      const labelEndereco = elemento("label", "", "Caminho da imagem");
      const endereco = elemento("input", "image-url");
      endereco.type = "text";
      endereco.placeholder = "/images/banner.webp";
      endereco.value = imagem.image_url || "";
      endereco.maxLength = 140;

      const previa = elemento("div", "image-preview");
      previa.setAttribute("aria-live", "polite");

      endereco.addEventListener("input", () => {
        atualizarPrevia(card);
      });

      const acoes = elemento("div", "resource-actions");

      const subir = elemento("button", "botao", "↑ Subir");
      subir.type = "button";
      subir.addEventListener("click", () => mover(indice, -1));

      const descer = elemento("button", "botao", "↓ Descer");
      descer.type = "button";
      descer.addEventListener("click", () => mover(indice, 1));

      const remover = elemento("button", "botao", "Remover");
      remover.type = "button";
      remover.addEventListener("click", () => {
        card.remove();
        atualizarNumeracao();
        informar("Imagem removida da edição. Envie as alterações para aprovação.");
      });

      acoes.append(subir, descer, remover);

      card.append(
        titulo,
        labelNome,
        nome,
        labelDescricao,
        descricao,
        labelEndereco,
        endereco,
        previa,
        acoes
      );

      imagesList.appendChild(card);
      atualizarPrevia(card);
    });

    bloquear(!autorizado || carregando || salvando);
  }

  function mover(indice, direcao) {
    const imagens = obterImagens();
    const destino = indice + direcao;

    if (destino < 0 || destino >= imagens.length) return;

    [imagens[indice], imagens[destino]] =
      [imagens[destino], imagens[indice]];

    renderizar(imagens);
    informar("Ordem alterada. Envie as alterações para aprovação.");
  }

  function adicionar() {
    if (!autorizado || carregando || salvando) return;

    const imagens = obterImagens();

    if (imagens.length >= LIMITE) {
      informar(`O limite é de ${LIMITE} imagens.`);
      return;
    }

    contador++;

    imagens.push({
      id: `imagem-${Date.now()}-${contador}`,
      title: "Nova imagem",
      description: "",
      image_url: ""
    });

    renderizar(imagens);
    informar("Imagem adicionada. Preencha os campos.");
  }

  async function carregar() {
    if (!autorizado || carregando) return;

    carregando = true;
    bloquear(true);
    informar("Carregando imagens...");

    try {
      const resposta = await fetch(ROTA, {
        method: "GET",
        credentials: "same-origin",
        cache: "no-store",
        signal: AbortSignal.timeout(10000)
      });

      const dados = await lerJSON(resposta);

      if (tratarAutorizacao(resposta.status)) return;

      if (!resposta.ok || dados?.sucesso !== true) {
        throw new Error(dados?.erro || "Não foi possível carregar as imagens.");
      }

      renderizar(Array.isArray(dados.imagens) ? dados.imagens : []);

      informar(
        dados.imagens?.length
          ? "Imagens publicadas carregadas. Você pode preparar novas alterações."
          : "Nenhuma imagem cadastrada ainda. Adicione a primeira."
      );

    } catch (erro) {
      console.error("Erro ao carregar imagens:", erro);
      informar(erro.message || "Erro ao carregar imagens.");

    } finally {
      carregando = false;
      bloquear(!autorizado);
    }
  }

  async function salvar() {
    if (!autorizado || carregando || salvando) return;

    const imagens = obterImagens();
    const ids = new Set();

    if (imagens.length > LIMITE) {
      informar(`O limite é de ${LIMITE} imagens.`);
      return;
    }

    for (const imagem of imagens) {
      if (!imagem.id || ids.has(imagem.id)) {
        informar("Existem identificadores inválidos ou repetidos.");
        return;
      }

      ids.add(imagem.id);

      if (!imagem.title || imagem.title.length > 80) {
        informar("Preencha os nomes das imagens.");
        return;
      }

      if (imagem.description.length > 300) {
        informar("Uma descrição ultrapassou 300 caracteres.");
        return;
      }

      if (
        !/^\/images\/[A-Za-z0-9][A-Za-z0-9._-]{0,120}\.(png|jpe?g|webp|gif)$/i.test(imagem.image_url) ||
        imagem.image_url.includes("..")
      ) {
        informar("Use um caminho válido, como /images/banner.webp.");
        return;
      }
    }

    salvando = true;
    bloquear(true);
    informar("Enviando imagens para aprovação dos fundadores...");

    try {
      const resposta = await fetch(ROTA, {
        method: "PUT",
        credentials: "same-origin",
        cache: "no-store",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ imagens }),
        signal: AbortSignal.timeout(10000)
      });

      const dados = await lerJSON(resposta);

      if (tratarAutorizacao(resposta.status)) return;

      if (!resposta.ok || dados?.sucesso !== true) {
        throw new Error(dados?.erro || "Não foi possível enviar as imagens.");
      }

      informar("Solicitação enviada! Aguarde a aprovação de um fundador.");

    } catch (erro) {
      console.error("Erro ao enviar imagens:", erro);
      informar(erro.message || "Erro ao enviar imagens.");

    } finally {
      salvando = false;
      bloquear(!autorizado);
    }
  }

  addImage?.addEventListener("click", adicionar);
  saveImages?.addEventListener("click", salvar);

  return {
    configurar() {
      autorizado = true;
      bloquear(false);
      carregar();
    },

    invalidar() {
      autorizado = false;
      bloquear(true);
      informar("Entre novamente para acessar o editor de imagens.");
    }
  };
}

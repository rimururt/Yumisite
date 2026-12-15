
// =====================================
// YUMI SITE — GERENCIAMENTO DA EQUIPE
// =====================================

window.YumiState = window.YumiState || {
  usuarioAtual: null,
  membroEditando: null,
  logsCarregados: []
};

// =====================================
// CARREGAR EQUIPE
// =====================================

window.carregarEquipe = async function () {
  try {
    const dados = await window.requisicao("/api/admin/equipe");
    const membros = dados.membros || [];
    const lista = document.getElementById("listaEquipe");

    if (!lista) return;

    lista.innerHTML = "";

    if (!membros.length) {
      lista.innerHTML = "<p>Nenhum membro adicional cadastrado.</p>";
      return;
    }

    membros.forEach(membro => {
      const elemento = document.createElement("div");
      elemento.className = "membro";

      const nome = window.escapar(membro.nome || "Sem nome");
      const cargo = window.escapar(membro.cargo || "Moderador");
      const id = window.escapar(membro.id || "");
      const permissoes = window.escapar(
        (membro.permissoes || []).join(", ") || "Nenhuma"
      );

      elemento.innerHTML = `
        <div>
          <strong>${nome} ${membro.protegido ? "👑" : ""}</strong>
          <small>${cargo} • ID: ${id}</small><br>
          <small>Permissões: ${permissoes}</small>
        </div>

        <div class="membro-acoes">
          ${membro.protegido ? "" : `
            <button class="botao secundario" data-editar="${id}">
              Editar
            </button>

            <button class="botao perigo" data-remover="${id}">
              Remover
            </button>
          `}
        </div>
      `;

      lista.appendChild(elemento);
    });

    lista.querySelectorAll("[data-editar]").forEach(botao => {
      botao.addEventListener("click", () => {
        const membro = membros.find(
          item => String(item.id) === botao.dataset.editar
        );

        if (membro) {
          window.editarMembro(membro);
        }
      });
    });

    lista.querySelectorAll("[data-remover]").forEach(botao => {
      botao.addEventListener("click", () => {
        window.removerMembro(botao.dataset.remover);
      });
    });

  } catch (erro) {
    console.error("Erro ao carregar equipe:", erro);
    window.mostrarAviso(
      "Erro ao carregar equipe: " + erro.message,
      "erro"
    );
  }
};

// =====================================
// EDITAR MEMBRO
// =====================================

window.editarMembro = function (membro) {
  window.YumiState.membroEditando = membro.id;

  document.getElementById("equipeId").value = membro.id;
  document.getElementById("equipeId").disabled = true;

  document.getElementById("equipeNome").value =
    membro.nome || "";

  document.querySelectorAll('input[name="permissao"]').forEach(campo => {
    campo.checked = (membro.permissoes || []).includes(campo.value);
  });

  document.getElementById("botaoEquipe").textContent =
    "Salvar alterações";

  document.getElementById("cancelarEdicao")
    .classList.remove("oculto");

  document.getElementById("cardEquipe").scrollIntoView({
    behavior: "smooth"
  });
};

// =====================================
// CANCELAR EDIÇÃO
// =====================================

window.cancelarEdicao = function () {
  window.YumiState.membroEditando = null;

  document.getElementById("formEquipe").reset();
  document.getElementById("equipeId").disabled = false;

  document.getElementById("botaoEquipe").textContent =
    "Adicionar à equipe";

  document.getElementById("cancelarEdicao")
    .classList.add("oculto");
};

// =====================================
// SALVAR MEMBRO
// =====================================

const formularioEquipe = document.getElementById("formEquipe");

if (formularioEquipe) {
  formularioEquipe.addEventListener("submit", async evento => {
    evento.preventDefault();

    const id = document.getElementById("equipeId").value.trim();
    const nome = document.getElementById("equipeNome").value.trim();

    const permissoes = Array.from(
      document.querySelectorAll('input[name="permissao"]:checked')
    ).map(campo => campo.value);

    if (!/^\d{17,20}$/.test(id)) {
      window.mostrarAviso(
        "Informe um ID Discord válido.",
        "erro"
      );
      return;
    }

    if (!nome) {
      window.mostrarAviso(
        "Informe o nome do membro.",
        "erro"
      );
      return;
    }

    const estavaEditando =
      window.YumiState.membroEditando !== null;

    try {
      await window.requisicao("/api/admin/equipe", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          acao: "salvar",
          id,
          nome,
          permissoes
        })
      });

      window.mostrarAviso(
        estavaEditando
          ? "Membro atualizado!"
          : "Membro adicionado à equipe!"
      );

      window.cancelarEdicao();
      await window.carregarEquipe();

    } catch (erro) {
      window.mostrarAviso(
        "Erro ao salvar membro: " + erro.message,
        "erro"
      );
    }
  });
}

// =====================================
// REMOVER MEMBRO
// =====================================

window.removerMembro = async function (id) {
  if (!confirm(
    "Tem certeza de que deseja remover este membro da equipe?"
  )) {
    return;
  }

  try {
    await window.requisicao("/api/admin/equipe", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        acao: "remover",
        id
      })
    });

    window.mostrarAviso("Membro removido da equipe.");

    await window.carregarEquipe();

  } catch (erro) {
    window.mostrarAviso(
      "Erro ao remover membro: " + erro.message,
      "erro"
    );
  }
};
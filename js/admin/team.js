// =====================================
// YUMISITE — GERENCIAMENTO DA EQUIPE
// =====================================

import { requisicao, mostrarAviso, escapar } from "./api.js";

let membroEditando = null;

export async function carregarEquipe() {
  try {
    const dados = await requisicao("/api/admin/equipe");
    const membros = dados.membros || [];

    const lista = document.getElementById("listaEquipe");
    if (!lista) return;

    lista.replaceChildren();

    if (!membros.length) {
      lista.textContent = "Nenhum membro adicional cadastrado.";
      return;
    }

    membros.forEach(membro => {
      const elemento = document.createElement("div");
      elemento.className = "membro";

      const nome = escapar(membro.nome || "Sem nome");
      const cargo = escapar(membro.cargo || "Moderador");
      const id = escapar(membro.id || "");
      const permissoes = escapar(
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
            <button class="botao secundario" data-editar="${id}">Editar</button>
            <button class="botao perigo" data-remover="${id}">Remover</button>
          `}
        </div>
      `;

      lista.appendChild(elemento);
    });

    lista.querySelectorAll("[data-editar]").forEach(botao => {
      botao.addEventListener("click", () => {
        const membro = membros.find(
          item => item.id === botao.dataset.editar
        );

        if (membro) editarMembro(membro);
      });
    });

    lista.querySelectorAll("[data-remover]").forEach(botao => {
      botao.addEventListener("click", () => {
        removerMembro(botao.dataset.remover);
      });
    });

  } catch (erro) {
    mostrarAviso("Erro ao carregar equipe: " + erro.message, "erro");
  }
}

function editarMembro(membro) {
  membroEditando = membro.id;

  document.getElementById("equipeId").value = membro.id;
  document.getElementById("equipeId").disabled = true;
  document.getElementById("equipeNome").value = membro.nome || "";

  document.querySelectorAll('input[name="permissao"]').forEach(campo => {
    campo.checked = (membro.permissoes || []).includes(campo.value);
  });

  document.getElementById("botaoEquipe").textContent =
    "Salvar alterações";

  document.getElementById("cancelarEdicao")
    .classList.remove("oculto");

  document.getElementById("cardEquipe")
    .scrollIntoView({ behavior: "smooth" });
}

export function cancelarEdicao() {
  membroEditando = null;

  document.getElementById("formEquipe")?.reset();

  const campoId = document.getElementById("equipeId");
  if (campoId) campoId.disabled = false;

  const botao = document.getElementById("botaoEquipe");
  if (botao) botao.textContent = "Adicionar à equipe";

  document.getElementById("cancelarEdicao")
    ?.classList.add("oculto");
}

async function salvarMembro(evento) {
  evento.preventDefault();

  const id = document.getElementById("equipeId").value.trim();
  const nome = document.getElementById("equipeNome").value.trim();

  const permissoes = Array.from(
    document.querySelectorAll('input[name="permissao"]:checked')
  ).map(campo => campo.value);

  if (!/^\d{17,20}$/.test(id)) {
    mostrarAviso("Informe um ID Discord válido.", "erro");
    return;
  }

  if (!nome) {
    mostrarAviso("Informe o nome do membro.", "erro");
    return;
  }

  if (!permissoes.length) {
    mostrarAviso("Selecione ao menos uma permissão.", "erro");
    return;
  }

  try {
    await requisicao("/api/admin/equipe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        acao: "salvar",
        id,
        nome,
        permissoes
      })
    });

    mostrarAviso(
      membroEditando
        ? "Membro atualizado!"
        : "Membro adicionado à equipe!"
    );

    cancelarEdicao();
    await carregarEquipe();

  } catch (erro) {
    mostrarAviso("Erro ao salvar membro: " + erro.message, "erro");
  }
}

async function removerMembro(id) {
  if (!confirm("Tem certeza de que deseja remover este membro da equipe?")) {
    return;
  }

  try {
    await requisicao("/api/admin/equipe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        acao: "remover",
        id
      })
    });

    mostrarAviso("Membro removido da equipe.");
    await carregarEquipe();

  } catch (erro) {
    mostrarAviso("Erro ao remover membro: " + erro.message, "erro");
  }
}

export function inicializarEquipe() {
  document.getElementById("formEquipe")
    ?.addEventListener("submit", salvarMembro);

}

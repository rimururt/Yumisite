function instalarEstiloAviso() {
  if (document.getElementById("yumi-login-error-style")) {
    return;
  }

  const estilo = document.createElement("style");
  estilo.id = "yumi-login-error-style";

  estilo.textContent = `
    .admin-login #loginStatus[class*="login-"] {
      margin: 16px 0;
      padding: 17px;
      border: 1px solid transparent;
      border-radius: 15px;
      font-size: 14px;
      font-weight: 600;
      line-height: 1.7;
      text-align: left;
      box-shadow: 0 5px 18px rgba(80, 50, 65, .06);
    }

    .admin-login #loginStatus[class*="login-"]::before {
      display: block;
      margin-bottom: 7px;
      font-size: 15px;
      font-weight: 800;
    }

    .login-error {
      background: #fff1f5;
      border-color: #efbfd0 !important;
      color: #a33f65;
    }

    .login-error::before {
      content: "⚠️ Não foi possível concluir";
    }

    .login-denied {
      background: #fff0f4;
      border-color: #efbfd0 !important;
      color: #a33f65;
    }

    .login-denied::before {
      content: "🔒 Acesso não autorizado";
    }

    .login-role {
      background: #fff9e9;
      border-color: #f0d9a8 !important;
      color: #8b681e;
    }

    .login-role::before {
      content: "👤 Cargo não configurado";
    }

    .login-info {
      background: #eff7ff;
      border-color: #c8dff5 !important;
      color: #37658e;
    }

    .login-info::before {
      content: "ℹ️ Informação sobre o acesso";
    }

    .login-connection {
      background: #fff5e9;
      border-color: #f2d2ae !important;
      color: #98602a;
    }

    .login-connection::before {
      content: "📡 Problema de conexão";
    }

    .login-success {
      background: #effaf3;
      border-color: #bfe4ce !important;
      color: #32734b;
    }

    .login-success::before {
      content: "✓ Acesso confirmado";
    }
  `;

  document.head.appendChild(estilo);
}
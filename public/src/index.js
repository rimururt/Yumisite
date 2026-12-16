// YUMISITE — SERVIDOR PRINCIPAL

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/status") {
      return Response.json({
        online: true,
        projeto: "YumiSite",
        mensagem: "Servidor funcionando!"
      });
    }

    return env.ASSETS.fetch(request);
  }
};
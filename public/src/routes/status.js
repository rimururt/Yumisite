// YUMISITE — ROTA DE STATUS

export function statusRoute() {
  return Response.json({
    online: true,
    projeto: "YumiSite",
    mensagem: "Servidor funcionando!"
  });
}
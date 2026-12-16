// API del módulo asistente.
// - POST /api/asistente   { slug?, mensajes: [{ role: 'user'|'assistant', content }] }
//   → 200 { respuesta, acciones }   (acciones: 'agendar', 'whatsapp')
//
// La API key vive en la configuración de la Static Web App (ANTHROPIC_API_KEY); nunca en el repo.
// Opcional: ASISTENTE_MODELO (por defecto claude-haiku-5-5) y ASISTENTE_ORIGENES
// (hosts permitidos separados por coma, p. ej. "demo.sitios.cloud,sitios.cloud").

const { app } = require('@azure/functions');
const { responder } = require('../lib/asistente-nucleo');

function origenPermitido(request) {
  const lista = (process.env.ASISTENTE_ORIGENES || '').split(',').map(s => s.trim()).filter(Boolean);
  if (!lista.length) return true;
  const origen = request.headers.get('origin') || request.headers.get('referer') || '';
  try {
    return lista.includes(new URL(origen).host);
  } catch {
    return false;
  }
}

app.http('asistente', {
  methods: ['POST'],
  authLevel: 'anonymous',
  route: 'asistente',
  handler: async (request, context) => {
    if (!origenPermitido(request)) return { status: 403, jsonBody: { error: 'origen' } };
    let cuerpo;
    try {
      cuerpo = await request.json();
    } catch {
      return { status: 400, jsonBody: { error: 'json' } };
    }
    const ip = (request.headers.get('x-forwarded-for') || request.headers.get('x-client-ip') || '').split(',')[0].trim();
    const { status, cuerpo: salida } = await responder({
      cuerpo,
      ip,
      env: process.env,
      log: m => context.warn(m)
    });
    return { status, jsonBody: salida, headers: { 'Cache-Control': 'no-store' } };
  }
});

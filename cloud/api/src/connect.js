// Starts one live session. The key, model, instructions and tools stay here; the browser only sends its connection offer and the code from its link.
import { app } from '@azure/functions'
import { timingSafeEqual, createHash } from 'node:crypto'
import profiles from './profiles.json' with { type: 'json' }

const hash = (s) =>
  createHash('sha256')
    .update(String(s ?? ''))
    .digest()
const allowed = (code) =>
  !!process.env.CALLIOPE_ACCESS_CODE &&
  timingSafeEqual(hash(code), hash(process.env.CALLIOPE_ACCESS_CODE))
const recent = [] // starts in the last hour, on this copy of the server
// On Azure these are the names of two deployments, one gpt-live and one GPT.
const VOICE = process.env.CALLIOPE_VOICE_MODEL || 'gpt-live-1.2',
  MIND = process.env.CALLIOPE_MIND_MODEL || 'gpt-6.3-astra'
const no = (status, error) => ({ status, jsonBody: { error }, headers: { 'cache-control': 'no-store' } })

app.http('connect', {
  route: 'connect',
  methods: ['POST'],
  authLevel: 'anonymous',
  handler: async (req, ctx) => {
    if (!allowed(req.headers.get('x-kai-code'))) return no(401, 'code')
    let body
    try {
      body = await req.json()
    } catch {
      return no(400, 'body')
    }
    const p = Object.hasOwn(profiles, body?.profile ?? '') ? profiles[body.profile] : null
    if (!p || typeof body.sdp !== 'string' || !body.sdp.startsWith('v=0') || body.sdp.length > 20000)
      return no(400, 'offer')
    // No await between checking capacity and reserving a start.
    const now = Date.now()
    while (recent.length && now - recent[0] > 3600_000) recent.shift()
    if (recent.length >= 40) return no(429, 'busy')
    recent.push(now)
    const r = await fetch(`${process.env.CALLIOPE_AZURE_ENDPOINT}/openai/v1/live/sessions`, {
      method: 'POST',
      redirect: 'error',
      headers: { 'api-key': process.env.CALLIOPE_AZURE_KEY, 'content-type': 'application/json' },
      signal: AbortSignal.timeout(20000),
      body: JSON.stringify({
        transport: { type: 'webrtc', sdp: body.sdp },
        session: {
          model: VOICE,
          instructions: p.voice,
          audio: { output: { voice: 'marin' } },
          delegation: {
            type: 'responses',
            responses: {
              model: MIND,
              instructions: p.mind,
              reasoning: { effort: process.env.CALLIOPE_EFFORT || 'medium' },
              max_output_tokens: 1500,
              tools: p.tools,
              tool_choice: 'auto',
              parallel_tool_calls: true,
            },
          },
        },
      }),
    }).catch((e) => ({ ok: false, status: 504, text: async () => e.name }))
    if (!r.ok) {
      ctx.error('live session refused', r.status)
      return no(r.status === 429 ? 429 : 502, 'voice')
    }
    const out = await r.json()
    return { jsonBody: { sdp: out.transport.sdp }, headers: { 'cache-control': 'no-store' } }
  },
})

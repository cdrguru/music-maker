// Only in the copy that is put online: a live Kai, when the link carries its code. Without a code the page works as the offline file does.
import { LiveVoice } from '../../live/live.js'
const code = new URLSearchParams(location.hash.slice(1)).get('k')
if (code) globalThis.CALLIOPE_LIVE = (hooks) => new LiveVoice({ code, ...hooks })

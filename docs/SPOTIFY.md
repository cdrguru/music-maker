# Finding a song on Spotify

Built and tested with a stand-in on December 25, 2026, and tested the same day with a real account: it connected, searched, and opened a song in Spotify.

A page of its own, at `/spotify` on your own site: connect a Spotify account, look for a song, open it in Spotify. Nothing plays here.

## Rules

- **Nothing from Spotify may reach Kai or any other model.** [Spotify's terms](https://developer.spotify.com/terms) do not allow it. So the page loads none of Calliope's code, and a unit test holds that. Do not add search results to `context()`, a tool or a prompt. Coding assistants may not be given Spotify content either, so do not paste real results into one.
- No playing, no mixing with Calliope's sound, no voice control. Results are links.
- No scopes. Search reads public information.
- Spotify's black logo stays above the results, unchanged and at least 70 pixels wide, and each link says Listen on Spotify. Its [design page](https://developer.spotify.com/documentation/design) asks for both. The logo is Spotify's trademark and no part of this project's license, so a public copy of the code leaves it out: put the file from that page at `cloud/spotify/logo.svg`. The build stops without it.

## How it works

| Address | What it is |
| --- | --- |
| `https://calliope.example/spotify` | The page |
| `https://calliope.example/spotify/callback` | The redirect URI. The same page, which finishes the sign-in and drops the code from the address bar |

- `cloud/spotify/connect.js` is the sign-in and the search: authorization code with PKCE, so no client secret and no Azure Function. `page.js` is the screen.
- The connection is kept in that browser's local storage. What is searched for and found is not kept.
- `cloud/build.mjs` adds the page, its routes and its own content policy only when `.env` has `CALLIOPE_SPOTIFY_CLIENT_ID`, and it needs `CALLIOPE_SITE`, the address of the site, beside it. Without it the published site is the same as before. The Client ID is not a secret.

## Checks

`node --test tests/unit/spotify.test.mjs`, and `node tests/browser/spotify.mjs`. The second runs the real build behind the `swa` command's local Static Web Apps, in Chrome's and Safari's engines. Spotify is a stand-in, and every other address is blocked.

## Who can use it

Spotify asks for Premium, and allows five people who are on the app's list. Register an app of your own with the redirect URI above, and put its Client ID in `.env`.

## Left to try

1. A real iPhone, from Safari and from the Home Screen icon. The Home Screen copy may not get the sign-in back.
2. Decide where in Calliope the way in goes. For now a person types the address.

Renewing the connection was tested with the real Spotify on December 25, 2026, by marking the saved connection as expired: it renewed once, and the search worked.

The Mac app has **Find a Song on Spotify** in its menu, which opens this page in the usual browser. It needs no sign-in of its own. The public download does not have it, because of the limit of five people.

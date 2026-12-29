# Credits

The [MIT license](LICENSE) covers the code written for this project. The items below belong to other people and keep their own licenses.

## In this repo

| Item | Where | By | License |
| --- | --- | --- | --- |
| Ten instruments and the hall reverb, as WebAssembly, unchanged | `public/vendor/ambient-town/` | [Ambient Town](https://github.com/kieranklaassen/ambient-town), Kieran Klaassen | [MIT](public/vendor/ambient-town/LICENSE) |
| Concert grand piano, 30 recordings, unchanged | `public/parlor/piano/` | [Salamander Grand Piano](https://archive.org/details/SalamanderGrandPianoV3), Alexander Holm. These are the smaller copies published by [Tone.js](https://github.com/Tonejs/audio/tree/master/salamander) | [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) |
| DM Sans | `public/parlor/fonts/DMSans.woff2` | The DM Sans Project Authors | [SIL Open Font License 1.1](public/parlor/fonts/DMSans-OFL.txt) |
| Libre Baskerville | `public/parlor/fonts/LibreBaskerville.woff2` | The Libre Baskerville Project Authors | [SIL Open Font License 1.1](public/parlor/fonts/LibreBaskerville-OFL.txt) |
| Limelight | `public/parlor/fonts/Limelight.woff2` | Sorkin Type Co | [SIL Open Font License 1.1](public/parlor/fonts/Limelight-OFL.txt) |
| Twelve animals, 26 short recordings, trimmed and cleaned | `public/parlor/animals/` | The National Park Service, the U.S. Geological Survey, NOAA, and people on Wikimedia Commons and Freesound. [Each one is listed](public/parlor/animals/README.md) | Public domain or CC0 |
| Three spoken test recordings | `tests/browser/fixtures/` | Made for this project with [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M), a speech model. Synthetic speech | [Apache 2.0 model](https://huggingface.co/hexgrad/Kokoro-82M), project fixtures under MIT |

The web fonts come from Google Fonts. The app icons, diagram and demo take were made for this project. The GIF, video and social preview show the running app. The video uses the instruments above.

## Songs

The [song notes](docs/PARLOR.md#where-the-melodies-come-from) identify the printings used for entries marked Yes. Other links document the older works. The exact edition used for those settings was not recorded. All are old enough to be in the public domain in the United States. The rules differ in other countries.

| Song | Credit | Printed source |
| --- | --- | --- |
| Silent Night | Franz Gruber, 1818 | [1926 hymnal](https://hymnary.org/hymn/MH1926/405) |
| O Holy Night | Adolphe Adam, 1847 | Yes |
| Joy to the World | Lowell Mason, 1836 | Open Hymnal Project |
| Hark! The Herald Angels Sing | Felix Mendelssohn, 1840 | Open Hymnal Project |
| Jingle Bells | James Pierpont, 1857 | [1857 sheet music](https://www.loc.gov/item/2023812429/) |
| Away in a Manger | James Murray, 1887 | [Hymnary](https://hymnary.org/text/away_in_a_manger_no_crib_for_a_bed) |
| Deck the Halls | Welsh carol | [Welsh Melodies, 1862](https://en.wikisource.org/wiki/Talk:Deck_the_Halls) |
| Joyful, Joyful (Ode to Joy) | Beethoven, 1824 | [1930 hymnal](https://hymnary.org/hymn/ICH1930/306) |
| Amazing Grace | New Britain, 1829 | [Newton and New Britain](https://hymnary.org/hymn/OAR2020/279) |
| Twinkle, Twinkle, Little Star | French melody, 1761 | [Jane Taylor, 1806](https://en.wikisource.org/wiki/The_Star_%28Taylor%29) |
| Take Me Out to the Ball Game | Albert Von Tilzer and Jack Norworth, 1908 | Yes |
| Let Me Call You Sweetheart | Leo Friedman and Beth Slater Whitson, 1910 | Yes |
| Danny Boy | Old Irish air, words by Fred Weatherly, 1913 | Yes |
| Auld Lang Syne | Scotch air, words by Robert Burns | Yes |
| Happy Birthday to You | Mildred and Patty Hill | Yes |
| Give My Regards to Broadway | George M. Cohan, 1904 | Yes |
| Someone to Watch Over Me | George and Ira Gershwin, 1926 | Yes |
| Look for the Silver Lining | Jerome Kern and B. G. De Sylva, 1920 | Yes |
| Embraceable You | George and Ira Gershwin, 1930 | Yes |

The chord charts for jamming on well-known songs hold a title, a key, a speed, a feel and chord names. They hold no words and no tunes.

## Used, but not included

- Speech on your own machine is optional. The setup script downloads [faster-whisper](https://github.com/SYSTRAN/faster-whisper) with a Whisper model, and a ZONOS3-Mini voice through mlx-audio. Check their licenses before you publish anything made with them.
- [Playwright](https://playwright.dev) runs the browser tests.
- The Spotify page needs Spotify's logo, which is Spotify's trademark. It is not in this repo. [docs/SPOTIFY.md](docs/SPOTIFY.md) says where to get it.

Names of bands, songs and products belong to their owners. None of them is connected with this project.

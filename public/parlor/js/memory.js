// Reads a memory and turns it into a scene. Pure logic: words in, a plan for the band, a look for the stage, and a plain account of what was said and what was imagined.
// Nothing here claims to know what happened to anyone. What they said is kept apart from what Kai made up.
import { SONGS, find } from './lessons.js'
import { plan, MADE } from './make.js'

// Each scene: words that point to it, the music (Kai's own, never a copy), the look, what Kai imagines, and a song on the program that sits near it.
export const SCENES = {
  pit: {
    title: 'Down in the pit',
    words: /\b(hip ?hop|rap|rapper|trap|crunk|the pit|bass drop|freaknik)\b/g,
    near: null,
    imagined: 'low haze, slow purple light and a beat you feel in your ribs',
    music: {
      style: 'beat',
      bpm: 78,
      chords: 'Am7 Am7 Fmaj7 E7 Am7 Dm7 Fmaj7 E7',
      lead: 'unison_synth',
      backing: 'electric_piano',
      band: {
        drums: ['trap', 0.75, 0.85],
        bass: ['pulse', 0.6, 0.8],
        voices: [null, 0.5, 0.5],
        strings: [null, 0.5, 0.45],
      },
    },
    look: {
      sky: ['#12061f', '#2a0b45', '#07030d'],
      lights: ['#a45cff', '#ff4fa0', '#4d7dff'],
      parts: ['haze', 'beams', 'crowd'],
      energy: 0.8,
    },
  },
  stage: {
    title: 'Curtain up',
    words:
      /\b(broadway|musicals?|show ?tunes?|theat(er|re)|overture|curtain|footlights|west end|cast album)\b/g,
    near: 'Give My Regards to Broadway',
    imagined: 'warm footlights, a painted sky and an overture just beginning',
    music: {
      style: 'jazzy',
      bpm: 118,
      chords: 'C A7 Dm7 G7 C A7 D7 G7 F Fm6 C A7 D7 G7 C C',
      lead: 'concert_grand',
      backing: 'nylon_guitar',
      band: {
        drums: ['brushes', 0.6, 0.6],
        bass: ['two_feel', 0.6, 0.6],
        strings: [null, 0.6, 0.6],
        horns: [null, 0.5, 0.55],
        voices: [null, 0.4, 0.4],
        bells: [null, 0.3, 0.3],
      },
    },
    look: {
      sky: ['#3a0d14', '#7a2a1c', '#1a0608'],
      lights: ['#ffd98a', '#ff9d5c', '#ffe9c4'],
      parts: ['spots', 'bulbs', 'dust'],
      energy: 0.6,
    },
  },
  christmas: {
    title: 'Snow at the window',
    words: /\b(christmas|carols?|santa|snow(y|ing)?|holidays?|december|mistletoe|christmas tree)\b/g,
    near: 'Silent Night',
    imagined: 'snow coming down, a lit tree and a warm room behind you',
    music: { style: 'christmas' },
    look: {
      sky: ['#0c1a34', '#1d3158', '#0a0f1f'],
      lights: ['#ffcf7a', '#ff7a6b', '#7fd6a0'],
      parts: ['stars', 'pines', 'snow'],
      energy: 0.45,
    },
  },
  disco: {
    title: 'Under the mirror ball',
    words: /\b(disco|mirror ?ball|roller ?(rink|skat\w+)|seventies|70s|1970s|funk(y)?|studio 54)\b/g,
    near: null,
    imagined: 'a mirror ball turning, spots of light on every wall and a floor full of friends',
    music: {
      style: 'upbeat',
      bpm: 118,
      chords: 'Am7 D7 Gmaj7 Cmaj7 Am7 D7 Gmaj7 E7',
      lead: 'electric_piano',
      backing: 'steel_guitar',
      band: {
        drums: ['pop', 0.85, 0.75],
        bass: ['pulse', 0.85, 0.7],
        strings: [null, 0.6, 0.6],
        voices: [null, 0.5, 0.45],
      },
    },
    look: {
      sky: ['#2a0a2e', '#5a1a4a', '#0f0412'],
      lights: ['#ffb84f', '#ff6fb0', '#7fd0ff'],
      parts: ['ball', 'haze', 'crowd'],
      energy: 0.75,
    },
  },
  neon: {
    title: 'Neon after dark',
    words: /\b(eighties|80s|1980s|synth(s|wave|esizers?)?|arcade|mtv|new wave|mall|breakfast club)\b/g,
    near: null,
    imagined: 'a neon sunset, a long horizon and synths as wide as the sky',
    music: {
      style: 'upbeat',
      bpm: 112,
      chords: 'Am F C G Am F G G',
      lead: 'unison_synth',
      backing: 'electric_piano',
      band: {
        drums: ['pop', 0.6, 0.8],
        bass: ['pulse', 0.9, 0.7],
        voices: [null, 0.5, 0.5],
        strings: [null, 0.4, 0.4],
      },
    },
    look: {
      sky: ['#150b3a', '#6a1b6e', '#14061f'],
      lights: ['#ff5fa8', '#ffb13d', '#54d8ff'],
      parts: ['stars', 'sun', 'grid'],
      energy: 0.65,
    },
  },
  rock: {
    title: 'Louder than the amps',
    words:
      /\b(rock( and roll)?|grunge|punk|guitar solo|garage band|nineties|90s|1990s|arena|stadium)\b/g,
    near: null,
    imagined: 'amber light, amps humming and a whole room moving together',
    music: {
      style: 'upbeat',
      bpm: 126,
      chords: 'Em C G D Em C G D Am C G D Em C D Em',
      lead: 'steel_guitar',
      backing: 'organ',
      band: { drums: ['pop', 0.8, 0.9], bass: ['pulse', 0.85, 0.8], voices: [null, 0.4, 0.4] },
    },
    look: {
      sky: ['#260a06', '#5c1a0c', '#0d0403'],
      lights: ['#ff8a3c', '#ffd27a', '#ff4a3a'],
      parts: ['haze', 'beams', 'crowd'],
      energy: 0.9,
    },
  },
  metal: {
    title: 'Wall of amps',
    words:
      /\b(metal|thrash|headbang\w*|mosh(ing| ?pits?)?|hard rock|heavy riffs?|crowd ?surf\w*|ozzfest)\b/g,
    near: null,
    imagined: 'a wall of amps, cold white light through the smoke and the whole floor moving as one',
    music: {
      style: 'metal',
      bpm: 138,
      chords: 'Em Em C D Em Em G D Am Am C D Em C D Em',
      lead: 'electric_guitar',
      backing: 'electric_guitar',
      band: { drums: ['metal', 0.9, 1], bass: ['pulse', 0.95, 0.9] },
    },
    look: {
      sky: ['#0a0d14', '#26303f', '#050608'],
      lights: ['#dfeaff', '#7fa4d8', '#ff4a3a'],
      parts: ['haze', 'beams', 'crowd'],
      energy: 1,
    },
  },
  lawn: {
    title: 'Out on the lawn',
    words:
      /\b(jam ?bands?|lawn seats?|the lawn|amphitheat(er|re)|jamming|tie ?dye|bonnaroo|music midtown|parking lot scene|second set)\b/g,
    near: null,
    imagined: 'a warm night on the grass, colored light over the trees and a band in no hurry to stop',
    music: {
      style: 'upbeat',
      bpm: 104,
      chords: 'G F C G G F C D',
      lead: 'concert_grand',
      backing: 'organ',
      band: { drums: ['pop', 0.75, 0.7], bass: ['pulse', 0.85, 0.7], voices: [null, 0.35, 0.35] },
    },
    look: {
      sky: ['#0d1638', '#54306a', '#0a1410'],
      lights: ['#ffb45e', '#58d6b0', '#c77dff'],
      parts: ['stars', 'hills', 'beams', 'crowd'],
      energy: 0.7,
    },
  },
  drift: {
    title: 'Blue hour on the water',
    words:
      /\b(chill(ed)?( ?out)?|downtempo|trip ?hop|deep house|melodic house|chillstep|on the boat|sunset set)\b/g,
    near: null,
    imagined: 'the last light on the water, a slow groove and nobody checking the time',
    music: {
      style: 'beat',
      bpm: 96,
      chords: 'Am7 Dm7 Am7 Em7 Fmaj7 Dm7 Am7 Em7',
      lead: 'flute',
      backing: 'electric_piano',
      band: { drums: ['boom_bap', 0.5, 0.5], bass: ['pulse', 0.6, 0.65], strings: [null, 0.5, 0.45] },
    },
    look: {
      sky: ['#101a4a', '#c2607a', '#0b2a40'],
      lights: ['#ffc08a', '#7ad0ff', '#b79cff'],
      parts: ['stars', 'sun', 'waves', 'dust'],
      energy: 0.35,
    },
  },
  porch: {
    title: 'Porch light',
    words:
      /\b(country|porch|farm|barn|campfire|fireflies|small town|tailgate|honky ?tonk|nashville|bluegrass|folk|cowboy)\b/g,
    near: 'Amazing Grace',
    imagined: 'a porch light, fireflies over the grass and a guitar passed around',
    music: {
      style: 'folk',
      bpm: 100,
      lead: 'steel_guitar',
      backing: 'nylon_guitar',
      band: {
        drums: ['brushes', 0.45, 0.45],
        bass: ['roots', 0.5, 0.55],
        voices: [null, 0.35, 0.35],
        strings: [null, 0.3, 0.3],
      },
    },
    look: {
      sky: ['#0e1c30', '#3a3a4a', '#0a100c'],
      lights: ['#ffd36b', '#c8f07a', '#ffb060'],
      parts: ['stars', 'hills', 'fireflies'],
      energy: 0.4,
    },
  },
  shore: {
    title: 'Salt air',
    words:
      /\b(beach|ocean|island|surf(ing)?|summer|boardwalk|sand|caribbean|reggae|hawaii|bossa|vacation|spring break)\b/g,
    near: 'Look for the Silver Lining',
    imagined: 'a low sun, slow waves and nowhere to be',
    music: { style: 'bossa', bpm: 112 },
    look: {
      sky: ['#2b1b4a', '#e0704a', '#123248'],
      lights: ['#ffd08a', '#ff9a6a', '#8fe0e0'],
      parts: ['sun', 'waves', 'dust'],
      energy: 0.45,
    },
  },
  club: {
    title: 'The last set',
    words: /\b(jazz|swing|lounge|speakeasy|new orleans|harlem|sinatra|big band|cocktails?)\b/g,
    near: 'Embraceable You',
    imagined: 'a small table, a blue spotlight and the last set of the night',
    music: { style: 'jazzy', bpm: 104 },
    look: {
      sky: ['#08142a', '#16325c', '#05080f'],
      lights: ['#7fb4ff', '#ffc27a', '#c9a4ff'],
      parts: ['spots', 'haze', 'dust'],
      energy: 0.45,
    },
  },
  slow: {
    title: 'One slow dance',
    words:
      /\b(slow dance|prom|first dance|wedding|first kiss|fell in love|falling in love|anniversary|homecoming|honeymoon|romantic|soul|motown|r ?(&|and|n) ?b)\b/g,
    near: 'Someone to Watch Over Me',
    imagined: 'lights turned low, paper stars and one long slow song',
    music: {
      style: 'cozy',
      bpm: 72,
      chords: 'Cmaj7 Am7 Dm7 G7 Em7 Am7 Dm7 G7 Fmaj7 Fm6 Em7 A7 Dm7 G7 C C',
      lead: 'electric_piano',
      backing: 'nylon_guitar',
      band: {
        drums: ['ballad', 0.45, 0.45],
        bass: ['roots', 0.5, 0.55],
        strings: [null, 0.6, 0.55],
        voices: [null, 0.45, 0.45],
      },
    },
    look: {
      sky: ['#2a0f2e', '#6a2a4e', '#12060f'],
      lights: ['#ffb0c8', '#ffd9a0', '#c0a0ff'],
      parts: ['stars', 'ball', 'dust'],
      energy: 0.35,
    },
  },
  road: {
    title: 'Windows down',
    words:
      /\b(road ?trip|driving|drive|highway|car|truck|windows down|convertible|freeway|route 66|radio)\b/g,
    near: null,
    imagined: 'an open road, the windows down and the radio up',
    music: {
      style: 'upbeat',
      bpm: 112,
      chords: 'G D Em C G D C C Em C G D C D G G',
      lead: 'steel_guitar',
      backing: 'electric_piano',
      band: {
        drums: ['pop', 0.65, 0.65],
        bass: ['pulse', 0.7, 0.6],
        voices: [null, 0.5, 0.45],
        strings: [null, 0.4, 0.35],
      },
    },
    look: {
      sky: ['#1a1440', '#b0506a', '#0c0a18'],
      lights: ['#ffc27a', '#ff7f8a', '#8fc0ff'],
      parts: ['stars', 'sun', 'road'],
      energy: 0.6,
    },
  },
  home: {
    title: 'The light in the kitchen',
    words:
      /\b(kitchen|grandm\w+|grandp\w+|grandparents?|nana|papa|living room|childhood|sunday|baking|cooking|record player|family|home)\b/g,
    near: 'Amazing Grace',
    imagined: 'a lamp in the window, something on the stove and a record playing',
    music: {
      style: 'cozy',
      bpm: 88,
      band: {
        drums: ['brushes', 0.45, 0.45],
        bass: ['two_feel', 0.5, 0.5],
        strings: [null, 0.5, 0.4],
        voices: [null, 0.3, 0.3],
      },
    },
    look: {
      sky: ['#2a160c', '#6b3a1c', '#120804'],
      lights: ['#ffc870', '#ff9f5a', '#ffe6b8'],
      parts: ['window', 'dust'],
      energy: 0.35,
    },
  },
  chapel: {
    title: 'Every voice at once',
    words: /\b(church|gospel|choir|hymns?|worship|praise|chapel|baptis\w+|cathedral|temple)\b/g,
    near: 'Amazing Grace',
    imagined: 'colored glass, morning light and every voice at once',
    music: {
      style: 'grand',
      bpm: 80,
      chords: 'C F C G Am F C G F C Am D7 F G C C',
      lead: 'choir',
      backing: 'organ',
      band: {
        drums: ['ballad', 0.45, 0.5],
        bass: ['roots', 0.5, 0.55],
        strings: [null, 0.6, 0.55],
        voices: [null, 0.6, 0.55],
      },
    },
    look: {
      sky: ['#1a1030', '#4a2a5a', '#0c0814'],
      lights: ['#ffd27a', '#7fb8ff', '#ff8a9a'],
      parts: ['glass', 'dust'],
      energy: 0.4,
    },
  },
  floor: {
    title: 'Hands up',
    words:
      /\b(club(bing)?|rave|edm|techno|house music|dance floor|nightclub|dj|festival|dancing|party|parties|2010s)\b/g,
    near: null,
    imagined: 'blue light, a big build and every hand in the air',
    music: {
      style: 'beat',
      bpm: 122,
      chords: 'Am7 Fmaj7 C G Am7 Fmaj7 G G',
      lead: 'unison_synth',
      backing: 'electric_piano',
      band: {
        drums: ['pop', 0.9, 0.85],
        bass: ['pulse', 0.95, 0.75],
        voices: [null, 0.5, 0.5],
        strings: [null, 0.5, 0.5],
      },
    },
    look: {
      sky: ['#04142e', '#0a3a6a', '#03060f'],
      lights: ['#48d0ff', '#ff5fd0', '#8f7bff'],
      parts: ['haze', 'beams', 'crowd'],
      energy: 0.9,
    },
  },
  night: {
    title: 'Before you fall asleep',
    words: /\b(lullaby|lullabies|bedtime|baby|asleep|sleep|stars|moon(light)?|nursery)\b/g,
    near: 'Twinkle, Twinkle, Little Star',
    imagined: 'a night light, a sky full of stars and a very soft song',
    music: {
      style: 'lullaby',
      band: { strings: [null, 0.4, 0.4], voices: [null, 0.35, 0.35], bass: ['roots', 0.3, 0.35] },
    },
    look: {
      sky: ['#0a1230', '#24305e', '#070a18'],
      lights: ['#fff0c0', '#b8c8ff', '#ffd9a0'],
      parts: ['stars', 'moon', 'dust'],
      energy: 0.2,
    },
  },
}
// Songs and artists people name at parties. Only names, and the kind of scene each belongs to. No words, tunes or recordings.
// Titles are search hints. The scene provides its own music.
const KNOWN = {
  pit: [
    'Ms. Jackson, OutKast',
    'Hey Ya, OutKast',
    'So Fresh So Clean, OutKast',
    'Rosa Parks, OutKast',
    'Yeah, Usher',
    'Get Low, Lil Jon and the East Side Boyz',
    'Southern Hospitality, Ludacris',
    'Welcome to Atlanta, Jermaine Dupri and Ludacris',
    'Lose Yourself, Eminem',
    'In Da Club, 50 Cent',
    'Juicy, The Notorious B.I.G.',
    'California Love, 2Pac',
    'Still D.R.E., Dr. Dre',
    'Gin and Juice, Snoop Dogg',
    'Hot in Herre, Nelly',
    'Gold Digger, Kanye West',
    'No Diggity, Blackstreet',
    "Rapper's Delight, The Sugarhill Gang",
    'Empire State of Mind, Jay-Z and Alicia Keys',
    'Waterfalls, TLC',
    'No Scrubs, TLC',
    'Southernplayalisticadillacmuzik, OutKast',
    'ATLiens, OutKast',
    '2 of Amerikaz Most Wanted, 2Pac',
    'Changes, 2Pac',
    "Children's Story, Slick Rick",
    'Can I Kick It, A Tribe Called Quest',
    'Electric Relaxation, A Tribe Called Quest',
    'Concrete Schoolyard, Jurassic 5',
    "What's Golden, Jurassic 5",
    'Alphabet Aerobics, Blackalicious',
    'C.R.E.A.M., Wu-Tang Clan',
    'Without Me, Eminem',
    'Love Me, Lil Wayne',
    'Money in the Grave, Drake',
    'Smiley Faces, Gnarls Barkley',
  ],
  stage: [
    'Defying Gravity, Wicked',
    'Popular, Wicked',
    'Memory, Cats',
    'Seasons of Love, Rent',
    'One Day More, Les Miserables',
    'I Dreamed a Dream, Les Miserables',
    'On My Own, Les Miserables',
    'The Phantom of the Opera, Phantom of the Opera',
    'All That Jazz, Chicago',
    "Don't Cry for Me Argentina, Evita",
    'Tomorrow, Annie',
    'Over the Rainbow, The Wizard of Oz',
    'My Shot, Hamilton',
    'What I Did for Love, A Chorus Line',
    'Some Enchanted Evening, South Pacific',
    'My Favorite Things, The Sound of Music',
    'Edelweiss, The Sound of Music',
    'Send in the Clowns, A Little Night Music',
    'Dancing Through Life, Wicked',
    'You Will Be Found, Dear Evan Hansen',
  ],
  christmas: [
    'All I Want for Christmas Is You, Mariah Carey',
    'Last Christmas, Wham!',
    'White Christmas, Bing Crosby',
    'Feliz Navidad, Jose Feliciano',
    "Rockin' Around the Christmas Tree, Brenda Lee",
    'Jingle Bell Rock, Bobby Helms',
    'The Christmas Song, Nat King Cole',
    'Blue Christmas, Elvis Presley',
  ],
  disco: [
    'September, Earth, Wind & Fire',
    'Dancing Queen, ABBA',
    'Mamma Mia, ABBA',
    "Stayin' Alive, Bee Gees",
    'I Will Survive, Gloria Gaynor',
    'Le Freak, Chic',
    'Good Times, Chic',
    'Y.M.C.A., Village People',
    'Superstition, Stevie Wonder',
    'Brick House, Commodores',
    'We Are Family, Sister Sledge',
    "Don't Stop 'Til You Get Enough, Michael Jackson",
    'Last Dance, Donna Summer',
    'Play That Funky Music, Wild Cherry',
  ],
  neon: [
    'Take On Me, a-ha',
    'Sweet Dreams, Eurythmics',
    'Girls Just Want to Have Fun, Cyndi Lauper',
    'Time After Time, Cyndi Lauper',
    'Like a Prayer, Madonna',
    'Billie Jean, Michael Jackson',
    'Thriller, Michael Jackson',
    'Beat It, Michael Jackson',
    'Purple Rain, Prince',
    'When Doves Cry, Prince',
    'Wake Me Up Before You Go-Go, Wham!',
    'Everybody Wants to Rule the World, Tears for Fears',
    "Don't You Forget About Me, Simple Minds",
    'Africa, Toto',
    'In the Air Tonight, Phil Collins',
    'I Wanna Dance with Somebody, Whitney Houston',
    'Never Gonna Give You Up, Rick Astley',
    'Footloose, Kenny Loggins',
    'Jump, Van Halen',
    'The Final Countdown, Europe',
    'Tom Sawyer, Rush',
    'Under Pressure, Queen and David Bowie',
    'We Are the People, Empire of the Sun',
    'Midnight City, M83',
    'Kids, MGMT',
    'Time to Pretend, MGMT',
    'Somebody That I Used to Know, Gotye',
  ],
  rock: [
    "Don't Stop Believin', Journey",
    "Livin' on a Prayer, Bon Jovi",
    'Bohemian Rhapsody, Queen',
    'We Will Rock You, Queen',
    'Hotel California, Eagles',
    'Free Bird, Lynyrd Skynyrd',
    "Sweet Child o' Mine, Guns N' Roses",
    'Smells Like Teen Spirit, Nirvana',
    'Wonderwall, Oasis',
    'Stairway to Heaven, Led Zeppelin',
    'Back in Black, AC/DC',
    'Mr. Brightside, The Killers',
    'Satisfaction, The Rolling Stones',
    'Paint It Black, The Rolling Stones',
    'Dream On, Aerosmith',
    'Pour Some Sugar on Me, Def Leppard',
    'Black, Pearl Jam',
    'Iris, Goo Goo Dolls',
    'Twist and Shout, The Beatles',
    'Come Together, The Beatles',
    'More Than a Feeling, Boston',
    'Even Flow, Pearl Jam',
    'Everlong, Foo Fighters',
    'Under the Bridge, Red Hot Chili Peppers',
    'Black Hole Sun, Soundgarden',
    'Man in the Box, Alice in Chains',
    'Interstate Love Song, Stone Temple Pilots',
    'Bullet with Butterfly Wings, The Smashing Pumpkins',
    'Basket Case, Green Day',
    'All the Small Things, Blink-182',
    'Santeria, Sublime',
    "Say It Ain't So, Weezer",
    'Self Esteem, The Offspring',
    'Sex on Fire, Kings of Leon',
    'Alive, Pearl Jam',
    'Jeremy, Pearl Jam',
    'Best of You, Foo Fighters',
    'Learn to Fly, Foo Fighters',
    'Shine, Collective Soul',
    'The World I Know, Collective Soul',
    'Heavy, Collective Soul',
    'Black Balloon, Goo Goo Dolls',
    'Slide, Goo Goo Dolls',
    'Champagne Supernova, Oasis',
    "Can't Stop, Red Hot Chili Peppers",
    'Scar Tissue, Red Hot Chili Peppers',
    'Plush, Stone Temple Pilots',
    "The Kids Aren't Alright, The Offspring",
    'Glycerine, Bush',
    'Comedown, Bush',
    'Santa Monica, Everclear',
    'Inside Out, Eve 6',
    'Desperately Wanting, Better Than Ezra',
    'Hey Jealousy, Gin Blossoms',
    'Found Out About You, Gin Blossoms',
    'One Headlight, The Wallflowers',
    'No Rain, Blind Melon',
    'Sex and Candy, Marcy Playground',
    'Peaches, The Presidents of the United States of America',
    'Pepper, Butthole Surfers',
    'Every Morning, Sugar Ray',
    "Don't Speak, No Doubt",
    'Hand in My Pocket, Alanis Morissette',
    'Losing My Religion, R.E.M.',
    'You Get What You Give, New Radicals',
    'Save Tonight, Eagle-Eye Cherry',
    'Closing Time, Semisonic',
    'Two Princes, Spin Doctors',
    'Breathe, The Prodigy',
    'Shimmer, Fuel',
    'The Freshmen, The Verve Pipe',
    'Linger, The Cranberries',
    'Zombie, The Cranberries',
    'Mr. Jones, Counting Crows',
    'Round Here, Counting Crows',
    'Lightning Crashes, Live',
    'Amber, 311',
    'Pardon Me, Incubus',
    'Use Somebody, Kings of Leon',
    'Freak, Silverchair',
    'Yellow, Coldplay',
    'Disarm, The Smashing Pumpkins',
    'Far Behind, Candlebox',
    'Drive, Incubus',
  ],
  metal: [
    'Enter Sandman, Metallica',
    'Master of Puppets, Metallica',
    'Nothing Else Matters, Metallica',
    'Sad but True, Metallica',
    'Fade to Black, Metallica',
    'For Whom the Bell Tolls, Metallica',
    'Seek and Destroy, Metallica',
    'Symphony of Destruction, Megadeth',
    'Raining Blood, Slayer',
    'Cowboys from Hell, Pantera',
    'Iron Man, Black Sabbath',
    'War Pigs, Black Sabbath',
    'Crazy Train, Ozzy Osbourne',
    'Ace of Spades, Motorhead',
    'The Trooper, Iron Maiden',
    'Run to the Hills, Iron Maiden',
    'Breaking the Law, Judas Priest',
    'Caught in a Mosh, Anthrax',
    'Freak on a Leash, Korn',
    'Killing in the Name, Rage Against the Machine',
    'Bulls on Parade, Rage Against the Machine',
    'Chop Suey, System of a Down',
    'My Own Summer, Deftones',
    'Schism, Tool',
    'Forty Six and 2, Tool',
    'More Human than Human, White Zombie',
    'Roots Bloody Roots, Sepultura',
    'Du Hast, Rammstein',
    'Wait and Bleed, Slipknot',
    'Break Stuff, Limp Bizkit',
    'Down with the Sickness, Disturbed',
    'March of the Pigs, Nine Inch Nails',
  ],
  road: [
    'Born to Run, Bruce Springsteen',
    'Life Is a Highway, Tom Cochrane',
    'Go Your Own Way, Fleetwood Mac',
    'Dreams, Fleetwood Mac',
    "Free Fallin', Tom Petty",
    'American Pie, Don McLean',
    'Fast Car, Tracy Chapman',
    'Sweet Caroline, Neil Diamond',
    'Brown Eyed Girl, Van Morrison',
    'Semi-Charmed Life, Third Eye Blind',
    'Summer of 69, Bryan Adams',
    'Take It Easy, Eagles',
    'Sweet Home Alabama, Lynyrd Skynyrd',
    'Since U Been Gone, Kelly Clarkson',
    'Piano Man, Billy Joel',
    'Tiny Dancer, Elton John',
    'Running Down a Dream, Tom Petty',
    'American Girl, Tom Petty',
    'Learning to Fly, Tom Petty',
    "How's It Going to Be, Third Eye Blind",
    'Jumper, Third Eye Blind',
    'Pinch Me, Barenaked Ladies',
    'Real World, Matchbox Twenty',
    'Push, Matchbox Twenty',
    'Torn, Natalie Imbruglia',
    'Hey Soul Sister, Train',
    'Drops of Jupiter, Train',
    'Only Wanna Be with You, Hootie and the Blowfish',
    'We Are Young, fun.',
    'Shattered, O.A.R.',
  ],
  porch: [
    'Friends in Low Places, Garth Brooks',
    'Jolene, Dolly Parton',
    '9 to 5, Dolly Parton',
    'Take Me Home Country Roads, John Denver',
    'Ring of Fire, Johnny Cash',
    'Achy Breaky Heart, Billy Ray Cyrus',
    'Love Story, Taylor Swift',
    'Before He Cheats, Carrie Underwood',
    'The Gambler, Kenny Rogers',
    'Crazy, Patsy Cline',
    'Chattahoochee, Alan Jackson',
    'Tennessee Whiskey, Chris Stapleton',
    'Strawberry Wine, Deana Carter',
    'Landslide, Fleetwood Mac',
    'Hallelujah, Leonard Cohen',
    'Dust in a Baggie, Billy Strings',
    'Wait So Long, Trampled by Turtles',
    '24 Frames, Jason Isbell',
    'Shallow, Trisha Yearwood and Garth Brooks',
  ],
  shore: [
    'Three Little Birds, Bob Marley',
    'No Woman No Cry, Bob Marley',
    'One Love, Bob Marley',
    'Margaritaville, Jimmy Buffett',
    'Good Vibrations, The Beach Boys',
    'Kokomo, The Beach Boys',
    "Surfin' U.S.A., The Beach Boys",
    'The Girl from Ipanema, Stan Getz and Astrud Gilberto',
    'Under the Boardwalk, The Drifters',
    'Despacito, Luis Fonsi',
    'Smooth, Santana',
    'La Bamba, Ritchie Valens',
    'Here Comes the Sun, The Beatles',
    'What I Got, Sublime',
    "Doin' Time, Sublime",
    'Who Knows, Protoje',
  ],
  club: [
    'Fly Me to the Moon, Frank Sinatra',
    'My Way, Frank Sinatra',
    'New York New York, Frank Sinatra',
    'What a Wonderful World, Louis Armstrong',
    'Take Five, Dave Brubeck',
    'Feeling Good, Nina Simone',
    'Summertime, Ella Fitzgerald',
    'In the Mood, Glenn Miller',
    'Unforgettable, Nat King Cole',
    'Moon River, Audrey Hepburn',
  ],
  slow: [
    'At Last, Etta James',
    "Let's Stay Together, Al Green",
    'My Girl, The Temptations',
    "Let's Get It On, Marvin Gaye",
    'Unchained Melody, The Righteous Brothers',
    'I Will Always Love You, Whitney Houston',
    'Endless Love, Diana Ross and Lionel Richie',
    'Wonderful Tonight, Eric Clapton',
    "I'll Make Love to You, Boyz II Men",
    'End of the Road, Boyz II Men',
    "Can't Help Falling in Love, Elvis Presley",
    'My Heart Will Go On, Celine Dion',
    'Careless Whisper, George Michael',
    'Stand by Me, Ben E. King',
    'Perfect, Ed Sheeran',
    'Thinking Out Loud, Ed Sheeran',
    'Truly Madly Deeply, Savage Garden',
    'Always Be My Baby, Mariah Carey',
    'Lean on Me, Bill Withers',
    'Respect, Aretha Franklin',
    'Someone Like You, Adele',
    'Kiss from a Rose, Seal',
    "I'll Be, Edwin McCain",
    'Wild Horses, The Sundays',
  ],
  floor: [
    'One More Time, Daft Punk',
    'Around the World, Daft Punk',
    'I Gotta Feeling, The Black Eyed Peas',
    'Poker Face, Lady Gaga',
    'Bad Romance, Lady Gaga',
    'Wake Me Up, Avicii',
    'Levels, Avicii',
    'Titanium, David Guetta',
    'Uptown Funk, Mark Ronson and Bruno Mars',
    'Crazy in Love, Beyonce',
    'Single Ladies, Beyonce',
    'Toxic, Britney Spears',
    'Baby One More Time, Britney Spears',
    'I Want It That Way, Backstreet Boys',
    'Bye Bye Bye, NSYNC',
    'Wannabe, Spice Girls',
    'Macarena, Los del Rio',
    'Firework, Katy Perry',
    'Party in the U.S.A., Miley Cyrus',
    'Umbrella, Rihanna',
    'We Found Love, Rihanna',
    'Shake It Off, Taylor Swift',
    'Blinding Lights, The Weeknd',
    "I'm Good Blue, David Guetta",
    'One Kiss, Calvin Harris and Dua Lipa',
    'Give Me Everything, Pitbull',
    'Tears Dry Tonight, CYRIL',
    'Where You Are, John Summit',
    'Sirius, Hjafri',
    'Atom Bomb, Fluke',
    'Atom Bomb, Daniel Avery',
    'Thank You Not So Bad, Dimitri Vegas and Like Mike and Dido',
  ],
  chapel: ['Oh Happy Day, Edwin Hawkins Singers', 'Amen, The Impressions'],
  lawn: [
    'Fluffhead, Phish',
    'Sample in a Jar, Phish',
    'Waste, Phish',
    'Fee, Phish',
    'Bouncing Around the Room, Phish',
    'Ants Marching, Dave Matthews Band',
    'Crash into Me, Dave Matthews Band',
    'Satellite, Dave Matthews Band',
    "Ain't Life Grand, Widespread Panic",
    'Blue Indian, Widespread Panic',
    "Pickin' Up the Pieces, Widespread Panic",
    'Chilly Water, Widespread Panic',
    'Jellyfish, The String Cheese Incident',
    "Soulshine, Gov't Mule",
    'Jessica, The Allman Brothers',
    "Ramblin' Man, The Allman Brothers",
    'Portal to an Empty Head, The Disco Biscuits',
    'Golden Gate, STS9',
    'Rebubula, moe.',
    'Run-Around, Blues Traveler',
    'Touch of Grey, Grateful Dead',
    'Ripple, Grateful Dead',
  ],
  drift: [
    'Lebanese Blonde, Thievery Corporation',
    'The Richest Man in Babylon, Thievery Corporation',
    'Until the Morning, Thievery Corporation',
    'Do No More, Nora En Pure',
    'Come with Me, Nora En Pure',
    'Teardrop, Massive Attack',
    'Kerala, Bonobo',
    'All I Need, Air',
    'In the Waiting Line, Zero 7',
    'A Moment Apart, ODESZA',
    'Silence, Delerium',
    'Les Nuits, Nightmares on Wax',
    'Skyline, Giulio Cercato',
    'Moments, Nu Aspect',
    'Rise Again, Nora Van Elken',
    'Into the Blue, Luwaks',
    'Extremely Far, Tiikk',
    'Forwards, Tom Day',
    'Your Eyes on Mine, Q2mix',
    'Lifeline, Rafau Etamski',
    'Golden Record, TEEMID',
  ],
}
// How Kai's own band leans for an artist people often name: speed, chords and players in that kind of music. No tune, riff or progression is taken from a song.
const lean = (bpm, chords, lead, backing, drums, bass, more = {}, style) => ({
    ...(style ? { style } : {}),
    bpm,
    chords,
    lead,
    backing,
    band: { drums, bass, ...more },
  }),
  soft = (d, v) => [null, d, v]
export const BANDS = {
  phish: lean(
    112,
    'G F C G Am F C D',
    'concert_grand',
    'organ',
    ['pop', 0.8, 0.7],
    ['pulse', 0.95, 0.75],
  ),
  'dave matthews band': lean(
    106,
    'Am F G Am F G Em G',
    'strings',
    'steel_guitar',
    ['pop', 0.9, 0.75],
    ['pulse', 0.8, 0.7],
    { flute: soft(0.4, 0.45) },
  ),
  'widespread panic': lean(
    98,
    'A G D A A G Em D',
    'steel_guitar',
    'organ',
    ['pop', 0.85, 0.8],
    ['pulse', 0.9, 0.8],
  ),
  'string cheese incident': lean(
    128,
    'G C G D Em C D G',
    'steel_guitar',
    'nylon_guitar',
    ['brushes', 0.8, 0.65],
    ['two_feel', 0.7, 0.65],
    { flute: soft(0.35, 0.4) },
    'folk',
  ),
  'govt mule': lean(
    78,
    'Am7 D7 Am7 D7 C G Am7 E7',
    'electric_guitar',
    'organ',
    ['pop', 0.6, 0.85],
    ['pulse', 0.6, 0.8],
  ),
  outkast: lean(
    96,
    'Dm7 Gm7 Dm7 A7 Bbmaj7 Gm7 Dm7 A7',
    'electric_piano',
    'organ',
    ['boom_bap', 0.9, 0.85],
    ['pulse', 0.9, 0.85],
    { voices: soft(0.45, 0.5) },
  ),
  '2pac': lean(
    92,
    'Em7 Am7 Em7 B7 Cmaj7 Am7 Em7 B7',
    'unison_synth',
    'electric_piano',
    ['boom_bap', 0.75, 0.85],
    ['pulse', 0.7, 0.85],
    { strings: soft(0.45, 0.45) },
  ),
  'jurassic 5': lean(
    98,
    'Am7 D7 Am7 D7 Fmaj7 E7 Am7 E7',
    'electric_piano',
    'nylon_guitar',
    ['boom_bap', 0.95, 0.85],
    ['walking', 0.6, 0.75],
    { voices: soft(0.4, 0.45) },
  ),
  'tom petty': lean(
    114,
    'D G D A Bm G A D',
    'steel_guitar',
    'steel_guitar',
    ['pop', 0.65, 0.7],
    ['pulse', 0.75, 0.65],
    { voices: soft(0.4, 0.4) },
  ),
  oasis: lean(
    82,
    'G D Am C G D C C',
    'electric_guitar',
    'steel_guitar',
    ['pop', 0.7, 0.85],
    ['pulse', 0.8, 0.75],
    { strings: soft(0.55, 0.55) },
  ),
  'pearl jam': lean(
    102,
    'D C G D Em C G A',
    'electric_guitar',
    'steel_guitar',
    ['pop', 0.85, 0.9],
    ['pulse', 0.85, 0.85],
  ),
  'foo fighters': lean(
    152,
    'D Bm G A D Bm Em G',
    'electric_guitar',
    'steel_guitar',
    ['pop', 0.95, 1],
    ['pulse', 1, 0.9],
  ),
  'collective soul': lean(
    94,
    'D C G D Em C G D',
    'electric_guitar',
    'steel_guitar',
    ['pop', 0.7, 0.85],
    ['pulse', 0.75, 0.8],
    { voices: soft(0.55, 0.55) },
  ),
  'goo goo dolls': lean(
    90,
    'G D Em C Am C G D',
    'steel_guitar',
    'nylon_guitar',
    ['pop', 0.6, 0.7],
    ['roots', 0.6, 0.65],
    { strings: soft(0.6, 0.55) },
  ),
  'red hot chili peppers': lean(
    108,
    'Dm7 C G Dm7 F C G A',
    'steel_guitar',
    'organ',
    ['pop', 0.95, 0.85],
    ['pulse', 1, 0.95],
  ),
  'stone temple pilots': lean(
    88,
    'Em G A C Em G D A',
    'electric_guitar',
    'steel_guitar',
    ['pop', 0.75, 0.95],
    ['pulse', 0.75, 0.85],
  ),
  'third eye blind': lean(
    104,
    'C G D Am C G D D',
    'steel_guitar',
    'electric_piano',
    ['pop', 0.8, 0.75],
    ['pulse', 0.8, 0.7],
    { voices: soft(0.5, 0.45) },
  ),
  sublime: lean(
    94,
    'G C D C G C D D',
    'steel_guitar',
    'organ',
    ['boom_bap', 0.7, 0.75],
    ['pulse', 0.9, 0.85],
    {},
    'beat',
  ),
  'thievery corporation': lean(
    90,
    'Dm7 Gm7 Dm7 A7 Dm7 Gm7 Bbmaj7 A7',
    'flute',
    'electric_piano',
    ['boom_bap', 0.6, 0.6],
    ['pulse', 0.75, 0.75],
    { strings: soft(0.5, 0.45), voices: soft(0.35, 0.4) },
  ),
  'nora en pure': lean(
    120,
    'Am7 Fmaj7 Cmaj7 G Am7 Fmaj7 Em7 G',
    'concert_grand',
    'electric_piano',
    ['pop', 0.7, 0.6],
    ['pulse', 0.85, 0.7],
    { strings: soft(0.6, 0.55) },
  ),
}
export const plain = (s) =>
  ` ${String(s)
    .toLowerCase()
    .replace(/[\u2018\u2019']/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()} `
export const KNOW = Object.entries(KNOWN).flatMap(([kind, songs]) => {
  return songs.map((x) => {
    // Artist names can contain commas. Only the first one separates the title.
    const i = x.indexOf(','),
      title = x.slice(0, i).trim(),
      by = x.slice(i + 1).trim()
    return { title, by, kind, t: plain(title), b: plain(by).replace(/^ the /, ' ') }
  })
})
const COMMON = new Set([
  'yeah',
  'crazy',
  'tomorrow',
  'memory',
  'dreams',
  'jump',
  'black',
  'popular',
  'respect',
  'perfect',
  'africa',
  'smooth',
  'levels',
  'toxic',
  'amen',
  'iris',
  'summertime',
  'satisfaction',
  'september',
  'thriller',
  'popular',
  'firework',
  'umbrella',
  'good times',
  'one love',
  'my way',
  'my girl',
  'at last',
  'my shot',
  'on my own',
  'last dance',
  'around the world',
  'love story',
  'moon river',
  'in the mood',
  'iron man',
  'nothing else matters',
  'schism',
  'self esteem',
  'under the bridge',
  'fade to black',
  'waste',
  'fee',
  'satellite',
  'jellyfish',
  'ripple',
  'jessica',
  'silence',
  'teardrop',
  'changes',
  'alive',
  'jeremy',
  'shine',
  'heavy',
  'slide',
  'plush',
  'inside out',
  'peaches',
  'pepper',
  'every morning',
  'closing time',
  'breathe',
  'linger',
  'zombie',
  'round here',
  'amber',
  'freak',
  'yellow',
  'disarm',
  'torn',
  'push',
  'jumper',
  'shattered',
  'love me',
  'kids',
  'give me everything',
  'all i need',
  'come with me',
  'until the morning',
  'who knows',
  'shimmer',
  'hey soul sister',
  'without me',
  'one kiss',
  'pardon me',
  'pinch me',
  'real world',
  'where you are',
  'far behind',
  'golden gate',
  'use somebody',
  'american girl',
  'learning to fly',
  'learn to fly',
  'i ll be',
  'ill be',
  'run around',
  'cant stop',
  'best of you',
  'under pressure',
  'comedown',
  'fee',
  'wild horses',
  'skyline',
  'moments',
  'rise again',
  'into the blue',
  'extremely far',
  'forwards',
  'your eyes on mine',
  'lifeline',
  'golden record',
  'sirius',
  'atom bomb',
  'shallow',
  'drive',
])
// Titles and names the way a microphone tends to write them down.
const HEARD = [
  [/ (inner|into|in a|and her|under|enter the|interest) sandman /g, ' enter sandman '],
  [/ (metal ?lica|metallika|metallic a) /g, ' metallica '],
  [/ (mega ?death) /g, ' megadeth '],
  [/ pan ?terra /g, ' pantera '],
  [/ (dmb|dave mat(thews|hews)( band)?) /g, ' dave matthews band '],
  [/ (wide spread panic) /g, ' widespread panic '],
  [/ (government|govt|gov t) mule /g, ' govt mule '],
  [/ (tupac|two ?pac|2 pac) /g, ' 2pac '],
  [/ jurassic five /g, ' jurassic 5 '],
  [/ (a )?tribe called quest /g, ' a tribe called quest '],
  [/ out ?kast /g, ' outkast '],
  [/ nora (and|in|n|on) pure /g, ' nora en pure '],
  [/ (thievery corp|the ?every corporation) /g, ' thievery corporation '],
  [/ sts ?(9|nine) /g, ' sts9 '],
  [
    / (fish|out ?cast|string cheese|three eleven)(?= (show|concert|song|jam|tour|album|at (the )?(lakewood|tabernacle)))/g,
    (_, x) =>
      ({ fish: ' phish', 'string cheese': ' string cheese incident', 'three eleven': ' 311' })[x] ??
      ' outkast',
  ],
]
// Band names that are also ordinary words count only when the words around them are about music.
const WORDS = [
  'tool',
  'disturbed',
  'sublime',
  'offspring',
  'anthrax',
  'slayer',
  'bush',
  'train',
  'fuel',
  'seal',
  'rush',
  'live',
  'air',
  'fun',
  'moe',
  '311',
  'm83',
  'cyril',
  'incubus',
  'prince',
  'drake',
  'heart',
  'fluke',
]
const about = (n, t) =>
  (new RegExp(` ${n} (show|concert|song|album|tour|gig|cd|at the tabernacle|at lakewood)s? `).test(t) &&
    n !== 'live') ||
  (new RegExp(
    ` (saw|seen|seeing|songs? by|music by|listen(ing)? to|something like|something by|sounds like) ${n} `,
  ).test(t) &&
    n !== 'live' &&
    n !== 'air')
const heard = (t) => HEARD.reduce((s, [a, b]) => s.replace(a, b), t)

const LYRICS = SONGS.flatMap((song) =>
  song.verses.map((v) => ({
    song,
    w: plain(v.replace(/ _/g, '').replace(/- /g, '').replace(/-/g, '')).trim().split(' '),
  })),
)
const run = (a, b) => {
  let best = 0
  for (let i = 0; i < a.length; i++)
    for (let j = 0; j < b.length; j++) {
      let k = 0
      while (a[i + k] !== undefined && a[i + k] === b[j + k]) k++
      if (k > best) best = k
    }
  return best
}
const slips = (a, b) => {
  const d = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    let last = d[0]
    d[0] = i
    for (let j = 1; j <= b.length; j++) {
      const up = d[j]
      d[j] = Math.min(d[j] + 1, d[j - 1] + 1, last + (a[i - 1] === b[j - 1] ? 0 : 1))
      last = up
    }
  }
  return d[b.length]
}
// Which song or artist is meant, and how sure that is, from 0 to 1. "have" is a song on the program, which can really be played.
export function identify(text) {
  const t = heard(plain(text)),
    words = t.trim().split(' ').filter(Boolean)
  if (!words.length) return null
  const mine = find(text),
    full = mine && t.includes(plain(mine.title.split(/[(,]/)[0]))
  if (full) return { have: mine, title: mine.title.split(' (')[0], by: mine.by, sure: 0.97 }
  if (/ an oasis /.test(t)) return null
  let best = null
  const offer = (x, sure) => {
    if (!best || sure > best.sure) best = { title: x.title, by: x.by, kind: x.kind, sure }
  }
  for (const x of KNOW) {
    const alone = t === x.t,
      title = t.includes(x.t),
      by = x.b
        .trim()
        .split(' and ')
        .some((n) => n.length > 2 && t.includes(` ${n.trim()} `)),
      common = COMMON.has(x.t.trim())
    if (title && by) offer(x, 0.98)
    else if (title && (alone || !common)) offer(x, alone && common ? 0.7 : 0.88)
  }
  if (!best && !mine) {
    const row = LYRICS.map((l) => ({ l, n: run(words, l.w) })).sort((a, b) => b.n - a.n)[0]
    if (row.n >= 5 || (row.n >= 3 && row.n / words.length > 0.7))
      return {
        have: row.l.song,
        title: row.l.song.title.split(' (')[0],
        by: row.l.song.by,
        sure: row.n >= 5 ? 0.93 : 0.6,
      }
  }
  if (!best && words.length <= 7)
    for (const x of KNOW) {
      const a = t.trim(),
        b = x.t.trim()
      if (b.length >= 7 && slips(a, b) <= Math.max(1, Math.floor(b.length / 7))) offer(x, 0.6)
    }
  if (!best)
    for (const x of KNOW)
      if (
        x.kind !== 'stage' &&
        x.b
          .trim()
          .split(' and ')
          .some((n) =>
            WORDS.includes(n.trim())
              ? about(n.trim(), t)
              : n.length > 3 &&
                !['chicago', 'europe', 'boston', 'queen', 'chic', 'black', 'journey', 'fire'].includes(
                  n,
                ) &&
                t.includes(` ${n.trim()} `),
          )
      ) {
        best = { title: null, by: x.by, kind: x.kind, sure: 0.92 }
        break
      }
  if (!best && words.length <= 2) {
    const x = KNOW.find((k) => k.b === t)
    if (x) best = { title: null, by: x.by, kind: x.kind, sure: 0.85 }
  }
  if (!best && mine) return { have: mine, title: mine.title.split(' (')[0], by: mine.by, sure: 0.6 }
  return best
}

const AGES = {
  sixteen: 16,
  seventeen: 17,
  eighteen: 18,
  nineteen: 19,
  'twenty one': 21,
  twenty: 20,
  thirteen: 13,
  ten: 10,
}
const CITIES =
  'Atlanta|Dallas|New York|Los Angeles|Chicago|Miami|Tampa|Orlando|Houston|Austin|Nashville|New Orleans|Boston|Philadelphia|Detroit|Seattle|San Francisco|Las Vegas|Memphis|London|Paris|Florida|Georgia|Texas|California|Tennessee|NYU|SMU|UCLA|Savannah|Charlotte|Denver|Brooklyn|Harlem'
const cap = (s) => s.replace(/^./, (c) => c.toUpperCase())
// Only what is in their words. Each is a short phrase that can be shown back to them.
export function facts(text) {
  const s = String(text).replace(/[\u2018\u2019]/g, "'"),
    t = s.toLowerCase(),
    out = {}
  const year = /\b(19[3-9]\d|20[0-3]\d)\b(?!s)/.exec(t),
    dec =
      /\b(early|mid|late)?[ -]?(?:the )?((?:19|20)\d0s|'?[2-9]0s|twenties|thirties|forties|fifties|sixties|seventies|eighties|nineties|two[- ]thousands)\b/.exec(
        t,
      )
  if (year) out.when = year[1]
  else if (dec) out.when = `${dec[1] ? `${dec[1]} ` : 'the '}${dec[2].replace("'", '')}`
  const age =
      /\b(?:i was|when i was|being|age|aged|at|turned|turning) (\d{1,2}|[a-z]+(?: one)?)\b(?! (?:years? ago|o'clock|am|pm))/.exec(
        t,
      ),
    n = age && (+age[1] || AGES[age[1]])
  if (n > 3 && n < 100) out.age = `${n} years old`
  const known = [...s.matchAll(new RegExp(`\\b(${CITIES})\\b`, 'gi'))].map((m) =>
      CITIES.split('|').find((c) => c.toLowerCase() === m[1].toLowerCase()),
    ),
    named = [
      ...s.matchAll(/\b(?:in|at|from|near|outside) ((?:the )?[A-Z][\w.'&]*(?: [A-Z][\w.'&]*)*)/g),
    ].map((m) => m[1])
  const places = [
    ...new Set([
      ...known,
      ...named.filter((p) => !/^(I|The|My|A)$/.test(p) && !known.some((k) => p.includes(k))),
    ]),
  ]
  if (places.length) out.where = places.slice(0, 2).join(' and ')
  const what = [
    [/\bthe pit\b/, 'the pit'],
    [/\bmosh ?pits?\b/, 'a mosh pit'],
    [/\bconcerts?\b/, 'a concert'],
    [/\bprom\b/, 'prom'],
    [/\bwedding\b/, 'a wedding'],
    [/\broad ?trip\b/, 'a road trip'],
    [/\bcollege|university\b/, 'college'],
    [/\bhigh school\b/, 'high school'],
    [/\bchristmas\b/, 'Christmas'],
    [/\bbirthday\b/, 'a birthday'],
    [/\bslow dance\b/, 'a slow dance'],
    [/\bkitchen\b/, 'the kitchen'],
    [/\bchurch\b/, 'church'],
    [/\bbeach\b/, 'the beach'],
    [/\bsummer\b/, 'summer'],
    [/\bbroadway\b/, 'Broadway'],
    [/\bhip[ -]?hop\b/, 'hip-hop'],
  ]
    .filter(([re]) => re.test(t))
    .map(([, x]) => x)
  if (what.length) out.what = what.slice(0, 3)
  const who = [
    ...t.matchAll(
      /\bmy (mom|mother|dad|father|grandma|grandmother|grandpa|grandfather|nana|sister|brother|wife|husband|best friend|friends|family|daughter|son|roommates?)\b/g,
    ),
  ].map((m) => m[1])
  if (who.length) out.who = `your ${[...new Set(who)].slice(0, 2).join(' and ')}`
  const felt = [
    ...t.matchAll(
      /\b(happy|free|young|wild|hazy|energetic|psychedelic|dreamy|safe|in love|calm|peaceful|nostalgic|proud|alive|electric|cozy|warm|magical|bittersweet|sad|carefree|excited|joyful)\b/g,
    ),
  ].map((m) => m[1])
  if (felt.length) out.felt = [...new Set(felt)].slice(0, 3)
  return out
}
const list = (x) => (x.length < 2 ? x.join('') : `${x.slice(0, -1).join(', ')} and ${x.at(-1)}`)

// A memory, read. The same words give the same scene.
export function interpret(text, { seed } = {}) {
  const t = heard(plain(text)),
    guess = identify(text),
    said = facts(text),
    points = {}
  for (const [k, x] of Object.entries(SCENES)) {
    const n = new Set([...t.matchAll(x.words)].map((m) => m[0])).size
    if (n) points[k] = n + (['home', 'floor', 'road'].includes(k) ? -0.25 : 0)
  }
  if (points.metal && points.rock) points.metal += 0.5
  if (guess?.kind) points[guess.kind] = (points[guess.kind] ?? 0) + 2.5 * guess.sure
  if (guess?.have)
    points[
      guess.have.show
        ? 'stage'
        : /night|christmas|jingle|hark|joy to|manger|deck/i.test(guess.have.title)
          ? 'christmas'
          : /twinkle/i.test(guess.have.title)
            ? 'night'
            : /sweetheart|dream a/i.test(guess.have.title)
              ? 'slow'
              : /ball game/i.test(guess.have.title)
                ? 'lawn'
                : /birthday|auld|danny/i.test(guess.have.title)
                  ? 'porch'
                  : 'chapel'
    ] = 5
  const era = /\b(19[789]0|[789]0)s\b|\b(19[789])\d\b/.exec(t)
  if (era && !Object.keys(points).length)
    points[{ 7: 'disco', 8: 'neon', 9: 'rock' }[(era[1] ?? era[2]).replace(/^19/, '')[0]]] = 1
  const ranked = Object.entries(points).sort((a, b) => b[1] - a[1]),
    kind = ranked[0]?.[0] ?? 'road',
    x = SCENES[kind]
  let h = 7
  for (const c of t) h = (h * 31 + c.charCodeAt(0)) % 99991
  const mood = /\b(hazy|psychedelic|dreamy|trippy)\b/.test(t)
    ? 'dreamy'
    : /\b(calm|peaceful|quiet|gentle)\b/.test(t)
      ? 'quiet'
      : null
  const band = guess && !guess.have && BANDS[plain(guess.by).trim().replace(/^the /, '')],
    music = {
      ...plan({
        ...x.music,
        ...(band && kind === guess.kind ? band : {}),
        title: x.title,
        seed: seed ?? 1 + (h % 997),
      }),
    }
  music.band ??= MADE[music.style].band
  const parts = [
    said.what && list(said.what),
    said.where,
    said.when,
    said.age,
    said.who,
    said.felt && list(said.felt),
  ].filter(Boolean)
  const scene = {
    text: String(text).trim(),
    kind,
    title: x.title,
    guess,
    facts: said,
    said: parts,
    imagined: x.imagined,
    near: x.near,
    sure: ranked.length > 0,
    music,
    look: { ...x.look, haze: mood === 'dreamy' ? 1 : 0.5 },
    mood,
  }
  scene.line = opening(scene)
  return scene
}
// What Kai says as it starts: who she thinks it is, how sure she is, and that this is her own music.
export function opening({ guess: g, sure }) {
  if (g?.have)
    return g.sure > 0.9
      ? `That is ${g.title}, and I have it. Here we go.`
      : `Is it ${g.title}? I have that one.`
  if (g?.title)
    return `${g.sure > 0.95 ? `${g.title}, ${from(g)}.` : g.sure > 0.8 ? `I think you mean ${g.title}, ${from(g)}.` : `Could it be ${g.title}, ${from(g)}?`} I don't have that recording, so this is my own music, with that feeling.`
  if (g?.by) return `${g.by}. I don't have their recordings, so this is my own music, with that feeling.`
  return sure
    ? 'Here is how I picture it. The music is my own.'
    : "I don't know that one by name, so I went with a feeling. The music is my own. Add a detail and I will change it."
}
const from = (g) => (g.kind === 'stage' ? `from ${g.by}` : `by ${g.by}`)

// Where the real recording is. A plain search link on Spotify: nothing is sent until the person taps it, and it plays there, never mixed with Kai's music.
export const realOne = (g) =>
  g && !g.have && g.kind !== 'stage' && (g.title || g.by)
    ? {
        text: g.title ? 'Hear the real one on Spotify' : `Hear ${g.by} on Spotify`,
        url: `https://open.spotify.com/search/${encodeURIComponent([g.title, g.by].filter(Boolean).join(' '))}`,
      }
    : null

// Changing a scene. Always worked out from the first version, so the original is never lost.
export const MOODS = { dreamy: 'Dreamier', bigger: 'Bigger', quiet: 'Quieter', bright: 'Brighter' }
export const LIGHTS = {
  gold: ['#ffd98a', '#ffb84f', '#fff0cc'],
  rose: ['#ff9db8', '#ff6f91', '#ffd3c0'],
  purple: ['#b07cff', '#7a5cff', '#ff7ad0'],
  blue: ['#6fb8ff', '#3f7dff', '#a8e4ff'],
  green: ['#8ff0a4', '#3fc98a', '#e4ffb0'],
  red: ['#ff6a5c', '#d82a3c', '#ffb08a'],
}
const keep = (v, a, b) => Math.max(a, Math.min(b, v))
export function remix(base, { mood = null, light = null, energy = null, lead = null } = {}) {
  const m = structuredClone(base.music),
    k = structuredClone(base.look),
    e = energy ?? k.energy
  m.band = structuredClone(m.band ?? {})
  if (mood === 'dreamy') {
    m.bpm = Math.round(m.bpm * 0.88)
    m.lead = m.lead === 'flute' ? 'electric_piano' : 'flute'
    m.band = { ...m.band, strings: [null, 0.6, 0.55], voices: [null, 0.6, 0.55] }
    if (m.band.drums) m.band.drums = ['ballad', 0.4, 0.45]
    k.haze = 1
    k.drift = true
  }
  if (mood === 'bigger') {
    m.band = { ...m.band, strings: [null, 0.7, 0.7], voices: [null, 0.6, 0.65] }
    if (m.band.drums)
      m.band.drums = [
        m.band.drums[0],
        keep(m.band.drums[1] + 0.2, 0, 1),
        keep(m.band.drums[2] + 0.15, 0, 1),
      ]
    else if (m.bpb === 4) m.band.drums = ['pop', 0.6, 0.6]
    k.energy = 1
  }
  if (mood === 'quiet') {
    m.bpm = Math.round(m.bpm * 0.92)
    delete m.band.drums
    delete m.band.bells
    m.lead = m.lead === 'nylon_guitar' ? 'concert_grand' : 'nylon_guitar'
    k.energy = 0.2
  }
  if (mood === 'bright') {
    m.bpm = Math.round(m.bpm * 1.08)
    m.lead = m.lead === 'clarinet' ? 'flute' : 'clarinet'
    m.band = { ...m.band, bells: [null, 0.4, 0.45] }
    k.haze = 0.2
    k.energy = keep(k.energy + 0.2, 0, 1)
  }
  if (lead) m.lead = lead
  if (m.second === m.lead) m.second = m.lead === 'concert_grand' ? 'clarinet' : 'concert_grand'
  if (energy !== null) {
    const f = 0.45 + e
    for (const id of Object.keys(m.band)) {
      const [s, d, v] = m.band[id]
      m.band[id] = [s, +keep(d * f, 0.1, 1).toFixed(3), +keep(v * f, 0.1, 1).toFixed(3)]
    }
    k.energy = e
  }
  if (light && LIGHTS[light]) k.lights = LIGHTS[light]
  m.bpm = keep(m.bpm, 50, 180)
  return { music: m, look: k }
}
// The reading, in two plain sentences.
export const reading = (x) => ({
  said: x.said.length
    ? `You said: ${x.said.join(', ')}.`
    : x.text
      ? `You said: \u201c${x.text.length > 60 ? `${x.text.slice(0, 57).trim()}...` : x.text.replace(/[.!]$/, '') + '.'}\u201d`
      : '',
  imagined: `I imagined ${x.imagined}.`,
})
export const EXAMPLES = [
  'In the pit at a Chicago hip-hop festival',
  'College years in New York, in love with Broadway',
  'Christmas in my grandma\u2019s kitchen',
  'A road trip with the windows down',
  'Our first slow dance',
]
export { cap, list }

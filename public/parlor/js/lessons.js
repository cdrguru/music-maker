// Public domain carols and tunes, in keys that sit under one hand. A lesson lights one key at a time and waits for you.
// Notes are pitch:beats, and z is a rest. A length ending in t counts thirds of a beat, for songs in 12/8. Words line up with the notes, one syllable each, and _ carries the last one on.
const S = (title, by, bpb, bpm, pickup, notes, words, chords, more = {}) => ({
  title,
  by,
  bpb,
  bpm,
  pickup,
  notes,
  words,
  chords,
  ...more,
  verses: [words, ...(more.verses ?? [])],
})
export const SONGS = [
  S(
    'Silent Night',
    'Franz Gruber, 1818',
    3,
    92,
    0,
    'G4:1.5 A4:.5 G4:1 E4:3 G4:1.5 A4:.5 G4:1 E4:3 D5:2 D5:1 B4:3 C5:2 C5:1 G4:3 A4:2 A4:1 C5:1.5 B4:.5 A4:1 G4:1.5 A4:.5 G4:1 E4:3 A4:2 A4:1 C5:1.5 B4:.5 A4:1 G4:1.5 A4:.5 G4:1 E4:3 D5:2 D5:1 F5:1.5 D5:.5 B4:1 C5:3 E5:3 C5:1 G4:1 E4:1 G4:1.5 F4:.5 D4:1 C4:6',
    'Si- _ lent night, ho- _ ly night, all is calm, all is bright. Round yon Vir- _ gin moth- er and Child, ho- ly In- fant so ten- der and mild, sleep in heav- en- ly peace, _ sleep _ in heav- en- ly peace.',
    'C C C C G G C C F F C C F F C C G G C C C G C C',
    {
      icon: 'moon',
      verses: [
        "Si- _ lent night, ho- _ ly night, shep- herds quake at the sight. Glo- ries stream _ from heav- en a- far, heav'n- ly hosts _ sing Al- le- lu- ia; Christ the Sav- ior is born, _ Christ _ the Sav- ior is born.",
        "Si- _ lent night, ho- _ ly night, Son of God, love's pure light. Ra- diant beams _ from Thy ho- ly face, with the dawn _ of re- deem- ing grace, Je- sus, Lord, at Thy birth, _ Je- _ sus, Lord, at Thy birth.",
      ],
    },
  ),
  // Melody from the De La Salle Hymnal, New York, 1913, sung in 12/8.
  S(
    'O Holy Night',
    'Adolphe Adam, 1847',
    4,
    60,
    2,
    'E4:1 E4:2t E4:1t G4:5t G4:1t A4:2t A4:1t F4:2t A4:1t C5:2 G4:2t G4:1t E4:2t D4:1t C4:1 E4:2t F4:1t G4:1 F4:2t D4:1t C4:2 E4:1 E4:2t E4:1t G4:5t G4:1t A4:2t A4:1t F4:2t A4:1t C5:2 G4:2t G4:1t Gb4:2t E4:1t B4:1 G4:2t A4:1t B4:1 C5:2t B4:1t E4:3 z:2t G4:1t G4:1 A4:1 D4:1 G4:1 A4:2t G4:1t C5:2t E4:1t A4:1 G4:2t G4:1t G4:1 A4:1 D4:1 G4:1 A4:2t G4:1t C5:2t E4:1t G4:2 C5:3 B4:2t A4:1t B4:3 z:2t B4:1t D5:8t A4:1t A4:2t A4:1t C5:2 C5:1 z:2t C5:1t E5:2 D5:5t G4:1t C5:3 B4:2t A4:1t G4:8t G4:1t A4:2t G4:1t G4:3 z:2t C5:1t D5:11t G4:1t E5:3 D5:1 C5:5t C5:1t B4:1 C5:2t D5:1t C5:2',
    "O ho- ly night! the stars are bright- ly shin- ing, It is the night of the dear Sav- iour's birth. Long lay the world in sin and er- ror pin- ing, Till He ap- peared and the soul felt its worth. A thrill of hope, the wea- ry world re- joic- es, For yon- der breaks a new and glo- rious morn. Fall on your knees! O hear the an- gel voic- es! O night _ di- vine, O _ night when Christ was born! O night, O ho- ly night, O night di- _ vine!",
    'C/2 F/2 C C/2 G7/2 C C/2 F/2 C/3 B7/1 Em/2 B7/2 Em/3 G7/1 G7 C G7 C Am Em Dm Am C/2 G7/2 C/3 F/1 C/2 G7/2 C G7 C/2 Dm/2 C/2 G7/2 C',
    {
      icon: 'star',
      triplet: true,
      verses: [
        'Led by the light of faith se- rene- ly beam- ing, With glow- ing hearts by His cra- dle we stand. So led by light of a star sweet- ly gleam- ing, Here came the wise men from O- ri- ent land. The King of Kings lay thus in low- ly man- ger, In all our tri- als born to be our friend. He knows our need, To our weak- ness no stran- ger! Be- hold _ your King! Be- _ fore Him low- ly bend! Be- hold your King, your King! Be- fore Him _ bend!',
        "Tru- ly He taught us to love one an- oth- er; His law is love and His gos- pel is peace. Chains shall He break for the slave is our broth- er, And in His name all op- pres- sion shall cease. Sweet hymns of joy in grate- ful cho- rus raise we, Let all with- in us praise His ho- ly name. Christ is the Lord! O praise His name for- ev- er, His pow'r _ and glo- ry _ ev- er- more pro- claim! His pow'r and glo- ry ev- er- more pro- _ claim!",
      ],
    },
  ),
  // From the Open Hymnal Project, 2005 (public domain), one tone lower.
  S(
    'Joy to the World',
    'Lowell Mason, 1836',
    4,
    100,
    0,
    'C5:1 B4:.75 A4:.25 G4:1.5 F4:.5 E4:1 D4:1 C4:1.5 G4:.5 A4:1.5 A4:.5 B4:1.5 B4:.5 C5:1.5 C5:.5 C5:.5 B4:.5 A4:.5 G4:.5 G4:.75 F4:.25 E4:.5 C5:.5 C5:.5 B4:.5 A4:.5 G4:.5 G4:.75 F4:.25 E4:.5 E4:.5 E4:.5 E4:.5 E4:.5 E4:.25 F4:.25 G4:1.5 F4:.25 E4:.25 D4:.5 D4:.5 D4:.5 D4:.25 E4:.25 F4:1.5 E4:.25 D4:.25 C4:.5 C5:1 A4:.5 G4:.75 F4:.25 E4:.5 F4:.5 E4:1 D4:1 C4:4',
    "Joy to the world, the Lord is come! Let earth re- ceive her King; Let ev- _ 'ry _ heart _ _ pre- pare _ Him _ room, _ _ And Heav'n and na- ture _ sing, And _ Heav'n and na- ture _ sing, And _ Heav'n, _ and Heav'n, _ _ and na- ture sing.",
    'C C/1 G/1 C/2 F/2 G/2 C C C C/2 G/2 G7/2 C/2 C/2 C/1 G/1 C/4',
    {
      icon: 'globe',
      verses: [
        'Joy to the earth, the Sa- vior reigns! Let men their songs em- ploy; While fields _ and _ floods, _ _ rocks, hills _ and _ plains _ _ Re- peat the sound- ing _ joy, Re- _ peat the sound- ing _ joy, Re- _ peat, _ re- peat, _ _ the sound- ing joy.',
        'No more let sins and sor- rows grow, Nor thorns in- fest the ground; He comes _ to _ make _ _ His bless- _ ings _ flow _ _ Far as the curse is _ found, Far _ as the curse is _ found, Far _ as, _ far as, _ _ the curse is found.',
        'He rules the world with truth and grace, And makes the na- tions prove The glo- _ ries _ of _ _ His right- _ eous- _ ness, _ _ And won- ders of His _ love, And _ won- ders of His _ love, And _ won- _ ders, won- _ _ ders, of His love.',
      ],
    },
  ),
  S(
    'Hark! The Herald Angels Sing',
    'Felix Mendelssohn, 1840',
    4,
    104,
    0,
    'C4:1 F4:1 F4:1.5 E4:.5 F4:1 A4:1 A4:1 G4:1 C5:1 C5:1 C5:1.5 Bb4:.5 A4:1 G4:1 A4:2 C4:1 F4:1 F4:1.5 E4:.5 F4:1 A4:1 A4:1 G4:1 C5:1 G4:1 G4:1.5 E4:.5 E4:1 D4:1 C4:2 C5:1 C5:1 C5:1 F4:1 Bb4:1 A4:1 A4:1 G4:1 C5:1 C5:1 C5:1 F4:1 Bb4:1 A4:1 A4:1 G4:1 D5:1 D5:1 D5:1 C5:1 Bb4:1 A4:1 Bb4:2 G4:1 A4:.5 Bb4:.5 C5:1.5 F4:.5 F4:1 G4:1 A4:2 D5:1.5 D5:.5 D5:1 C5:1 Bb4:1 A4:1 Bb4:2 G4:1 A4:.5 Bb4:.5 C5:1.5 F4:.5 F4:1 G4:1 F4:2',
    'Hark! The her- ald an- gels sing, _ "Glo- ry to the new- born King; Peace on earth, and mer- cy mild, _ God and sin- ners re- con- ciled!" Joy- ful, all ye na- tions rise, _ Join the tri- umph of the skies; _ With th\'an- gel- ic host pro- claim, "Christ is _ born in Beth- le- hem!" Hark! the her- ald an- gels sing, "Glo- ry _ to the new- born King!"',
    'F F/2 C/2 F/2 Bb/2 C/2 F/2 F Dm/1 F/1 G/2 Am/1 G/1 C/2 C/1 G/1 C/2 C/3 F/1 C7/1 F/1 C/2 C/3 F/1 C7/1 F/1 C/2 Bb Gm/1 D/1 Gm/2 C7/2 F/2 C/2 F/2 Bb Gm/1 D/1 Gm/2 C7/2 F/2 C/2 F/2',
    {
      icon: 'angel',
      verses: [
        "Christ, by high- est Heav'n a- dored; _ Christ the ev- er- last- ing Lord; Late in time, be- hold Him come, _ Off- spring of a vir- gin's womb. Veiled in flesh the God- head see; _ Hail th'in- car- nate De- i- ty, _ Pleased with us in flesh to dwell, Je- sus _ our Em- man- u- el. Hark! the her- ald an- gels sing, \"Glo- ry _ to the new- born King!\"",
        'Hail the heav\'n- ly Prince of Peace! _ Hail the Sun of Right- eous- ness! Light and life to all He brings, _ Ris\'n with heal- ing in His wings. Mild He lays His glo- ry by, _ Born that man no more may die. _ Born to raise the sons of earth, Born to _ give them se- cond birth. Hark! the her- ald an- gels sing, "Glo- ry _ to the new- born King!"',
      ],
    },
  ),
  S(
    'Jingle Bells',
    'James Pierpont, 1857',
    4,
    112,
    0,
    'E4:1 E4:1 E4:2 E4:1 E4:1 E4:2 E4:1 G4:1 C4:1.5 D4:.5 E4:4 F4:1 F4:1 F4:1.5 F4:.5 F4:1 E4:1 E4:1 E4:.5 E4:.5 E4:1 D4:1 D4:1 E4:1 D4:2 G4:2 E4:1 E4:1 E4:2 E4:1 E4:1 E4:2 E4:1 G4:1 C4:1.5 D4:.5 E4:4 F4:1 F4:1 F4:1.5 F4:.5 F4:1 E4:1 E4:1 E4:.5 E4:.5 G4:1 G4:1 F4:1 D4:1 C4:4',
    'Jin- gle bells, jin- gle bells, jin- gle all the way. Oh, what fun it is to ride in a one- horse o- pen sleigh, hey! Jin- gle bells, jin- gle bells, jin- gle all the way. Oh, what fun it is to ride in a one- horse o- pen sleigh.',
    'C C C C F C G G C C C C F C G C',
    { icon: 'bell' },
  ),
  S(
    'Away in a Manger',
    'James Murray, 1887',
    3,
    96,
    1,
    'C5:1 C5:1.5 Bb4:.5 A4:1 A4:1 G4:1 F4:1 F4:1 E4:1 D4:1 C4:2 C4:1 C4:1.5 D4:.5 C4:1 C4:1 G4:1 E4:1 D4:1 C4:1 F4:1 A4:2 C5:1 C5:1.5 Bb4:.5 A4:1 A4:1 G4:1 F4:1 F4:1 E4:1 D4:1 C4:2 C4:1 Bb4:1.5 A4:.5 G4:1 A4:1 G4:1 F4:1 G4:1 D4:1 E4:1 F4:2',
    'A- way in a man- ger, no crib for a bed, the lit- tle Lord Je- sus laid down His sweet head. The stars in the bright sky looked down where He lay, the lit- tle Lord Je- sus a- sleep on the hay.',
    'F F Bb F C C F F F F Bb F C F C F',
    { icon: 'crib' },
  ),
  S(
    'Deck the Halls',
    'Welsh carol',
    4,
    120,
    0,
    'C5:1.5 Bb4:.5 A4:1 G4:1 F4:1 G4:1 A4:1 F4:1 G4:.5 A4:.5 Bb4:.5 G4:.5 A4:1.5 G4:.5 F4:1 E4:1 F4:2 C5:1.5 Bb4:.5 A4:1 G4:1 F4:1 G4:1 A4:1 F4:1 G4:.5 A4:.5 Bb4:.5 G4:.5 A4:1.5 G4:.5 F4:1 E4:1 F4:2 G4:1.5 A4:.5 Bb4:1 G4:1 A4:1.5 Bb4:.5 C5:1 G4:1 A4:.5 B4:.5 C5:1 D5:.5 E5:.5 F5:1 E5:1 D5:1 C5:2 C5:1.5 Bb4:.5 A4:1 G4:1 F4:1 G4:1 A4:1 F4:1 D5:.5 D5:.5 D5:.5 D5:.5 C5:1.5 Bb4:.5 A4:1 G4:1 F4:2',
    "Deck the halls with boughs of hol- ly, fa la la la la, la la la la. 'Tis the sea- son to be jol- ly, fa la la la la, la la la la. Don we now our gay ap- par- el, fa la la, la la la, la la la. Troll the an- cient Yule- tide car- ol, fa la la la la, la la la la.",
    'F F C F F F C F C F F C F F Bb F',
    { icon: 'holly' },
  ),
  S(
    'Joyful, Joyful (Ode to Joy)',
    'Beethoven, 1824',
    4,
    108,
    0,
    'B4:1 B4:1 C5:1 D5:1 D5:1 C5:1 B4:1 A4:1 G4:1 G4:1 A4:1 B4:1 B4:1.5 A4:.5 A4:2 B4:1 B4:1 C5:1 D5:1 D5:1 C5:1 B4:1 A4:1 G4:1 G4:1 A4:1 B4:1 A4:1.5 G4:.5 G4:2 A4:1 A4:1 B4:1 G4:1 A4:1 B4:.5 C5:.5 B4:1 G4:1 A4:1 B4:.5 C5:.5 B4:1 A4:1 G4:1 A4:1 D4:2 B4:1 B4:1 C5:1 D5:1 D5:1 C5:1 B4:1 A4:1 G4:1 G4:1 A4:1 B4:1 A4:1.5 G4:.5 G4:2',
    "Joy- ful, joy- ful, we a- dore Thee, God of glo- ry, Lord of love. Hearts un- fold like flow'rs be- fore Thee, op'n- ing to the sun a- bove. Melt the clouds of sin and _ sad- ness, drive the _ dark of doubt a- way. Giv- er of im- mor- tal glad- ness, fill us with the light of day.",
    'G D G D G D G G D G D D G D G G',
    { icon: 'sun' },
  ),
  S(
    'Amazing Grace',
    'New Britain, 1829',
    3,
    84,
    1,
    'C4:1 F4:2 A4:.5 F4:.5 A4:2 G4:1 F4:2 D4:1 C4:2 C4:1 F4:2 A4:.5 F4:.5 A4:2 G4:1 C5:5 A4:1 C5:2 A4:.5 F4:.5 A4:2 G4:1 F4:2 D4:1 C4:2 C4:1 F4:2 A4:.5 F4:.5 A4:2 G4:1 F4:5',
    'A- maz- ing _ grace, how sweet the sound that saved a _ wretch like me. I once was _ lost, but now am found, was blind, but _ now I see.',
    'F F Bb F F F C C F F Bb F F C F F',
    { icon: 'heart' },
  ),
  S(
    'Twinkle, Twinkle, Little Star',
    'French melody, 1761',
    4,
    100,
    0,
    'C4:1 C4:1 G4:1 G4:1 A4:1 A4:1 G4:2 F4:1 F4:1 E4:1 E4:1 D4:1 D4:1 C4:2 G4:1 G4:1 F4:1 F4:1 E4:1 E4:1 D4:2 G4:1 G4:1 F4:1 F4:1 E4:1 E4:1 D4:2 C4:1 C4:1 G4:1 G4:1 A4:1 A4:1 G4:2 F4:1 F4:1 E4:1 E4:1 D4:1 D4:1 C4:2',
    'Twin- kle, twin- kle, lit- tle star, how I won- der what you are. Up a- bove the world so high, like a dia- mond in the sky. Twin- kle, twin- kle, lit- tle star, how I won- der what you are.',
    'C F/2 C/2 F/2 C/2 G/2 C/2 C/2 F/2 C/2 G/2 C/2 F/2 C/2 G/2 C F/2 C/2 F/2 C/2 G/2 C/2',
    { icon: 'twinkle' },
  ),
  // For the other eleven months. The ones marked day belong to one day of the year, so they are there to ask for and are not offered. Each was copied note by note from an old printed score; docs/PARLOR.md names them.
  S(
    'Take Me Out to the Ball Game',
    'Albert Von Tilzer and Jack Norworth, 1908',
    3,
    160,
    0,
    'D4:2 D5:1 B4:1 A4:1 Gb4:1 A4:3 E4:3 D4:2 D5:1 B4:1 A4:1 Gb4:1 A4:5 z:1 B4:1 Bb4:1 B4:1 Gb4:1 G4:1 A4:1 B4:2 G4:1 E4:3 B4:2 B4:1 B4:1 Db5:1 D5:1 E5:1 Db5:1 B4:1 A4:1 Gb4:1 E4:1 D4:2 D5:1 B4:1 A4:1 Gb4:1 A4:3 E4:2 E4:1 D4:2 E4:1 Gb4:1 G4:1 A4:1 B4:4 B4:1 Db5:1 D5:3 D5:3 D5:1 Db5:1 B4:1 A4:1 Ab4:1 A4:1 B4:3 Db5:3 D5:4 z:2',
    "Take me out to the ball game, Take me out with the crowd. Buy me some pea- nuts and crack- er jack, I don't care if I nev- er get back, Let me root, root, root for the home team, If they don't win it's a shame. For it's one, two, three strikes, you're out, at the old ball game.",
    'D D A7 A7 D D A7 A7 B7 B7 Em Em E7 E7 A7 A7 D D A7 A7 D D/2 D7/1 G G Em7 Bb7 D/2 G/1 D E7 A7 D D',
    { icon: 'ball', lined: true },
  ),
  S(
    'Let Me Call You Sweetheart',
    'Leo Friedman and Beth Slater Whitson, 1910',
    3,
    104,
    0,
    'D4:2 F4:1 Bb4:2 C5:1 D5:1 F4:2 E4:2 F4:1 G4:3 G4:3 G4:5 z:1 A4:2 Ab4:1 A4:2 Bb4:1 C5:1 A4:2 G4:2 A4:1 F4:3 F4:3 F4:5 z:1 D4:2 F4:1 Bb4:2 C5:1 D5:1 F4:2 E4:2 F4:1 G4:3 G4:3 C5:5 z:1 C5:2 Bb4:1 A4:2 Bb4:1 D5:1 F4:2 Eb5:2 D5:1 G4:3 A4:3 Bb4:4 z:2',
    'Let me call you "Sweet- heart" I\'m in love with you. Let me hear you whis- per that you love me too. Keep the love- light glow- ing In your eyes so true. Let me call you "Sweet- heart" I\'m in love with you.',
    'Bb Bb Bb C#dim7/2 Bb/1 Eb G7 C7 C7 F7 F7 F7 F7/2 A7/1 Bb Bdim7 F7 F7 Bb Bb Bb C#dim7/2 Bb/1 Eb G7 C7 C7 Eb C#dim7 Bb Eb/2 G7/1 C7 F7 Bb Bb',
    { icon: 'rose', lined: true },
  ),
  S(
    'Danny Boy',
    'Old Irish air, words Fred Weatherly, 1913',
    4,
    66,
    1.5,
    'B3:.5 C4:.5 D4:.5 E4:1.5 D4:.5 E4:.5 A4:.5 G4:.5 E4:.5 D4:.5 C4:.5 A3:1.5 C4:.5 E4:.5 F4:.5 G4:1.5 A4:.5 G4:.5 E4:.5 C4:.5 E4:.5 D4:2.5 B3:.5 C4:.5 D4:.5 E4:1.5 D4:.5 E4:.5 A4:.5 G4:.5 E4:.5 D4:.5 C4:.5 A3:1.5 B3:.5 C4:.5 D4:.5 E4:1.5 F4:.5 E4:.5 D4:.5 C4:.5 D4:.5 C4:2.5 G4:.5 A4:.5 B4:.5 C5:1.5 B4:.5 B4:.5 A4:.5 G4:.5 A4:.5 G4:.5 E4:.5 C4:1.5 G4:.5 A4:.5 B4:.5 C5:1.5 B4:.5 B4:.5 A4:.5 G4:.5 E4:.5 D4:2.5 G4:.5 G4:.5 G4:.5 E5:1.5 D5:.5 D5:.5 C5:.5 A4:.5 C5:.5 G4:.5 E4:.5 C4:1.5 B3:.5 C4:.5 D4:.5 E4:.5 A4:.5 G4:.5 E4:.5 D4:.5 C4:.5 A3:.5 B3:.5 C4:2.5',
    "Oh, Dan- ny Boy, the pipes, the pipes are call- _ ing From glen to glen, and down the moun- tain side, The sum- mer's gone, and all the ros- es fall- _ ing, It's you, it's you must go, and I must bide. But come ye back when sum- mer's in the mea- _ dow, Or when the val- ley's hushed and white with snow, It's I'll be here in sun- shine or in sha- _ dow, Oh, Dan- ny boy, oh, Dan- ny boy, I love you so!",
    'C F C/2 Am/2 G7 C/3 C7/1 F C/2 G7/2 C C/2 F/2 C/3 G7/1 C/2 F/1 C/1 G7 C/1 C7/1 F/2 C/2 F/1 D7/1 C/2 Dm/1 G7/1 C',
    {
      icon: 'hills',
      lined: true,
      verses: [
        "But when ye come, and all the flow'rs are dy- _ ing, If I am dead, as dead I well may be, Ye'll come and find the place where I am ly- _ ing, And kneel and say an A- ve there for me; And I shall hear, though soft you tread a- bove _ me, And all my grave will warm- er, sweet- er be, For you will bend and tell me that you love _ me, And I shall sleep in peace un- til you come to me!",
      ],
    },
  ),
  S(
    'Auld Lang Syne',
    'Scotch air, words Robert Burns',
    4,
    92,
    1,
    'C4:1 F4:1.5 F4:.5 F4:1 A4:1 G4:1.5 F4:.5 G4:1 A4:1 F4:1.5 F4:.5 A4:1 C5:1 D5:3 D5:1 C5:1.5 A4:.5 A4:1 F4:1 G4:1.5 F4:.5 G4:1 A4:1 F4:1.5 D4:.5 D4:1 C4:1 F4:3 D5:1 C5:1.5 A4:.5 A4:1 F4:1 G4:1.5 F4:.5 G4:1 D5:1 C5:1.5 A4:.5 A4:1 C5:1 D5:3 F5:1 C5:1.5 A4:.5 A4:1 F4:1 G4:1.5 F4:.5 G4:1 A4:.5 G4:.5 F4:1.5 D4:.5 D4:1 C4:1 F4:3',
    "Should auld ac- quaint- ance be for- got, And nev- er bro't to mind? Should auld ac- quaint- ance be for- got, And days of auld lang syne? For auld _ lang _ syne, my dear, For auld _ lang _ syne; We'll tak' a cup o' kind- ness yet For _ auld _ lang _ syne.",
    'F C7 F Bb F C7 Dm/2 Bb/1 C7/1 F/3 Bb/1 F C7 F Bb F C7/3 A7/1 Dm/2 Bb/1 C7/1 F',
    {
      icon: 'cup',
      day: true,
      lined: true,
      verses: [
        "And here's a hand, my trust- y frien', And gie's a hand o' thine; We'll tak' a cup o' kind- ness yet, For auld _ lang _ syne. For auld _ lang _ syne, my dear, For auld _ lang _ syne; We'll tak' a cup o' kind- ness yet For _ auld _ lang _ syne.",
      ],
    },
  ),
  // The print says "dear children". birthday.js puts a name there instead.
  S(
    'Happy Birthday to You',
    'Mildred and Patty Hill',
    3,
    104,
    1,
    'D4:.5 D4:.5 E4:1 D4:1 G4:1 Gb4:2 D4:.5 D4:.5 E4:1 D4:1 A4:1 G4:2 D4:.5 D4:.5 D5:1 B4:1 G4:1 Gb4:1 E4:1 C5:.5 C5:.5 B4:1 G4:1 A4:1 G4:2',
    'Hap- py birth- day to you, Hap- py birth- day to you, Hap- py birth- day, dear chil- dren, Hap- py birth- day to you!',
    'G D7 D7 G G C/2 D7/1 G/2 D7/1 G',
    { icon: 'cake', day: true },
  ),
  // The chorus, read from the printed song (Richmond, New York, 1918). Two of its 2/4 bars make one bar here.
  S(
    'Give My Regards to Broadway',
    'George M. Cohan, 1904',
    4,
    108,
    0,
    'G4:.5 A4:1 B4:.5 C5:1 D5:1 C5:2 B4:1.5 G4:.5 A4:.5 A4:.5 A4:.5 A4:.5 B4:1 B4:1 G4:4 G4:.5 A4:1 B4:.5 C5:1 A4:1 B4:1 C5:1 D5:.5 B4:.5 A4:.5 G4:.5 C5:1 A4:1 B4:1 C5:1 D5:2.5 z:1.5 G4:.5 A4:1 B4:.5 C5:1 D5:1 C5:2 B4:1.5 G4:.5 A4:.5 A4:.5 A4:.5 A4:.5 B4:1 B4:1 G4:3.5 z:.5 E5:.5 Db5:1 A4:.5 F5:1 E5:1 D5:1 Db5:1 D5:.5 C5:.5 D5:.5 C5:.5 E5:1.5 C5:.5 C5:1 D5:1 C5:4',
    "Give my re- gards to Broad- way, re- mem- ber me to Her- ald Square; Tell all the gang at For- ty-- Sec- ond Street that I will soon be there. Whis- per of how I'm yearn- ing to min- gle with the old time throng; Give my re- gards to old Broad- way, and say that I'll be there ere long.",
    'C Fm6/2 G7/2 G7 C/2 G7/2 C/3 Cm6/1 G/1 D7/1 G/2 D7 G7 C Fm6/2 G7/2 G7 C A7/2 Dm/1 A7/1 Dm/1 A7/1 F/1 Fm6/1 C/2 D7/1 G7/1 C',
    { icon: 'lights', show: true },
  ),
  // The refrain, read from the first edition (Harms, New York, 1926), in its own key. Words by Ira Gershwin.
  S(
    'Someone to Watch Over Me',
    'George Gershwin, 1926',
    4,
    88,
    0,
    'z:1 Eb4:.75 F4:.25 G4:.75 Bb4:.25 C5:.75 Eb5:.25 F5:.5 F5:1 Eb5:.5 D5:2 Eb5:.5 Eb5:1 D5:.5 C5:2 D5:.5 D5:1 C5:.5 Bb4:2 z:1 C5:1 Bb4:1 Ab4:1 Eb5:2 Eb4:.5 F4:1.5 G4:6 F4:2 z:1 Eb4:.75 F4:.25 G4:.75 Bb4:.25 C5:.75 Eb5:.25 F5:.5 F5:1 Eb5:.5 D5:2 Eb5:.5 Eb5:1 D5:.5 C5:2 D5:.5 D5:1 C5:.5 Bb4:2 z:1 C5:1 Bb4:1 Ab4:1 Eb5:2 Eb4:.5 F4:1.5 Eb4:5 F4:1 G4:1 Bb4:1 D5:1 Eb5:1 D5:1 Eb5:1 F5:1 Eb5:2 D5:1 F5:1 Eb5:2 D5:1 F5:1 Eb5:2 C5:1 Eb5:1 D5:2 C5:1 Eb5:1 D5:2 B4:1 G4:6 F4:2 z:1 Eb4:.75 F4:.25 G4:.75 Bb4:.25 C5:.75 Eb5:.25 F5:.5 F5:1 Eb5:.5 D5:2 Eb5:.5 Eb5:1 D5:.5 C5:2 D5:.5 D5:1 C5:.5 Bb4:2 z:1 C5:1 Bb4:1 Ab4:1 Eb5:2 Eb4:.5 F4:1.5 Eb4:8',
    "There's a some- bod- y I'm long- ing to see. I hope that he turns out to be some- one who'll watch o- ver me. _ I'm a lit- tle lamb who's lost in the wood. I know I could al- ways be good to one who'll watch o- ver me. Al- though he may not be the man some girls think of as hand- some, to my heart he car- ries the key. _ Won't you tell him please to put on some speed, fol- low my lead, oh, how I need some- one to watch o- ver me.",
    'Eb/3 Eb7/1 Ab6/2 Bdim7/2 Eb/2 Adim7/2 Bb7/2 Edim7/2 Fm7 Am7b5/2 Bb7/2 Eb/2 G7/2 Ab/2 Bb7/2 Eb/3 Eb7/1 Ab6/2 Bdim7/2 Eb/2 Adim7/2 Bb7/2 Edim7/2 Fm7 Am7b5/2 Bb7/2 Eb/1 Eb7/1 Ab/1 Bb7/1 Eb Ab Ab/3 Bdim7/1 Ab/3 Bdim7/1 Eb Am7b5/2 D7/2 G7 C/2 C7/2 F7/2 Bb7/2 Eb/3 Eb7/1 Ab6/2 Bdim7/2 Eb/2 Adim7/2 Bb7/2 Edim7/2 Fm7 Am7b5/2 Bb7/2 Eb/1 Eb7/1 Ab/1 Abm6/1 Eb',
    { icon: 'lamp', show: true },
  ),
  // The refrain, read from the printed song (T. B. Harms, New York, 1920), in its own key. Words by B. G. De Sylva.
  S(
    'Look for the Silver Lining',
    'Jerome Kern, 1920',
    4,
    116,
    0,
    'G4:2 G4:3 Ab4:1 F4:1 G4:1 Eb4:2 Eb4:3 F4:1 G4:1 Ab4:1 Bb4:2 Bb4:2 Eb5:1 D5:2 C5:1 Bb4:5 Eb4:1 F4:1 G4:1 Ab4:2 Ab4:3 C4:1 D4:1 F4:1 Bb4:2 Bb4:3 G4:1 Bb4:1 C5:1 Eb5:1.5 z:.5 Eb5:4 D5:2 Bb4:1.5 C5:.5 Bb4:1.5 C5:.5 Bb4:1.5 C5:.5 Ab4:1.5 Bb4:.5 G4:2 G4:3 Ab4:1 F4:1 G4:1 Eb4:2 Eb4:3 F4:1 G4:1 Ab4:1 Bb4:2 Bb4:2 Bb4:1 Ab4:2 G4:1 C5:5 C5:1 B4:1 C5:1 F5:2 D5:3 Eb5:1 C5:1 D5:1 Bb4:2 Bb4:3 G4:1 D5:1 C5:1 Ab4:2 Ab4:2 Ab4:.5 Bb4:.5 G4:2 F4:1 Eb4:8',
    "Look for the sil- ver lin- ing when- e'er a cloud ap- pears in the blue. Re- mem- ber some- where the sun is shin- ing, and so the right thing to do is make it shine for you. A heart full of joy and glad- ness will al- ways ban- ish sad- ness and strife, so al- ways look for the sil- ver lin- ing, and try to find the sun- ny side of life.",
    'Eb Bb7 Eb Eb Eb Ab Eb Eb Fm7/2 Bb7/2 Bb7 Eb Eb Cm F7 Bb7 Eb/2 Bb7/2 Eb Bb7 Eb Eb Eb7 Eb7 Ab Ab F7 F7 Eb Eb Abm6 Bb7 Eb Eb',
    { icon: 'cloud', show: true },
  ),
  // Both refrains, with the chords printed above them, from the song as published (New World Music, New York, 1930). Words by Ira Gershwin.
  S(
    'Embraceable You',
    'George Gershwin, 1930',
    4,
    104,
    0,
    'z:1 E4:1 Gb4:1 G4:1 z:1 E4:1 Gb4:1 G4:1 A4:.5 z:1 D4:.5 D4:1 D4:5 z:1 A4:1 B4:1 C5:1 z:1 A4:1 B4:1 C5:1 D5:.5 z:1 G4:.5 G4:1 G4:5 B4:1 G4:1 A4:1 G4:1 B4:1 G4:1 A4:1 G4:1 B4:.5 z:1 Gb4:.5 Gb4:1 Gb4:5 A4:1 Gb4:1 G4:1 Gb4:1 G4:1 A4:1 B4:1 Db5:1 D5:.5 z:1 D4:.5 D4:1 D4:5 z:1 E4:1 Gb4:1 G4:1 z:1 E4:1 Gb4:1 G4:1 A4:.5 z:1 D4:.5 D4:1 D4:5 z:1 A4:1 B4:1 C5:1 z:1 A4:1 B4:1 C5:1 D5:.5 z:1 G4:.5 G4:1 G4:5 z:1 D5:1 C5:1 B4:1 C5:1 B4:1 A4:1 B4:1 z:1 G4:.5 G4:.5 G4:.5 G4:.5 G4:.5 G4:.5 G4:.5 G4:.5 B4:3 z:1 B4:1 C5:1 D5:1 Eb5:.5 z:1 G4:.5 Gb4:2 G4:8',
    "Em- brace me, my sweet em- brace- a- ble you! Em- brace me, you ir- re- place- a- ble you! Just one look at you, my heart grew tip- sy in me; you and you a- lone bring out the gyp- sy in me. I love all the man- y charms a- bout you; a- bove all I want my arms a- bout you. Don't be a naugh- ty ba- by, come to pa- pa, come to pa- pa, do! My sweet em- brace- a- ble you!",
    'G C#dim7 D7/2 C/2 Fm6/2 D7/2 Am F7/2 D7/2 G/2 D7sus4/2 G Em/2 Em7/2 Em6/2 F#7/2 Bm/2 Bbaug/2 D/2 E7/2 D/2 D#dim7/2 A7 D/2 G/1 D7/1 G/3 D7/1 G C#dim7 D7/2 C/2 Fm6/2 D7/2 Am F7/2 D7/2 G7/2 D7sus4/2 Bbm6/2 G7/2 C Am6/2 B7/2 Em/3 Gaug/1 G/1 Em6/3 G Cm6/2 D/2 G G',
    {
      icon: 'rings',
      show: true,
      verses: [
        "Em- brace me, my sweet em- brace- a- ble you! Em- brace me, you ir- re- place- a- ble you! In your arms I find love so de- lect- a- ble, dear; I'm a- fraid it is- n't quite re- spect- a- ble, dear. But hang it! Come on, let's glo- ri- fy love! Ding dang it! You'll shout, 'En- core!' if I love. Don't be a naugh- ty pa- pa, come to ba- by, come to ba- by, do! My sweet em- brace- a- ble you!",
      ],
    },
  ),
]
const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }
const tidy = (b) => Math.round(b * 48) / 48
export function melody(song, verse = 0, shift = 0) {
  const words = song.verses[verse % song.verses.length].split(' '),
    out = []
  let at = song.pickup ? -song.pickup : 0
  for (const x of song.notes.split(' ')) {
    const [, l, f, o, d, t] = /^([A-Gz])(b?)(\d?):([\d.]+)(t?)$/.exec(x),
      dur = t ? +d / 3 : +d
    if (l !== 'z') {
      const w = words[out.length]
      out.push({
        pitch: 12 * (+o + 1) + PC[l] - (f ? 1 : 0) + shift,
        start: tidy(at),
        dur,
        word: w === '_' ? '' : w,
      })
    }
    at += dur
  }
  return out
}
// A score that starts every line with a capital keeps its own lines. One too long for a phone is cut at a comma.
const NOT_A_LINE = /^"?(I(?!')|Me|Danny|Boy|Ave|Sweetheart"?)\b/
function printed(words) {
  const rows = []
  for (const w of words)
    (rows.length && (rows.at(-1).length === 1 || !/^"?[A-Z]/.test(w.text) || NOT_A_LINE.test(w.text))
      ? rows.at(-1)
      : rows[rows.push([]) - 1]
    ).push(w)
  return rows.flatMap((r) => {
    const cut = r.length > 11 ? r.findLastIndex((w, i) => i < r.length - 1 && /,$/.test(w.text)) + 1 : 0
    return cut ? [r.slice(0, cut), r.slice(cut)] : [r]
  })
}
// The words of a verse in lines to sing from. Each word knows the notes it is sung on.
export function lines(song, verse = 0) {
  const words = [],
    out = [[]]
  let open = false
  melody(song, verse).forEach((n, i) => {
    if (!n.word) {
      if (words.length) words.at(-1).to = i
      return
    }
    const text = n.word.replace(/-$/, '').replace(/\u00a0/g, ' ')
    if (open) {
      words.at(-1).text += text
      words.at(-1).to = i
    } else words.push({ text, from: i, to: i })
    open = /-$/.test(n.word)
  })
  if (song.lined) return printed(words)
  for (const w of words) {
    const row = out.at(-1)
    row.push(w)
    if (/[.!?;:]["']?$/.test(w.text) || (/,["']?$/.test(w.text) && row.length >= 4) || row.length >= 10)
      out.push([])
  }
  // One word alone, like "dear.", stays with the line it finishes.
  return out
    .filter((r) => r.length)
    .reduce((all, r) => {
      if (r.length === 1 && /,["']?$/.test(all.at(-1)?.at(-1).text ?? '')) all.at(-1).push(...r)
      else all.push(r)
      return all
    }, [])
}
// The song as the band plays it: two bars of introduction, then a verse. The introduction comes round again between verses.
export const INTRO = 2,
  NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B']
export const passes = (song) => Math.max(2, song.verses.length)
export function arranged(song) {
  const chords = chart(song),
    home = chords.at(-1).name,
    root = PC[home[0]] - (home[1] === 'b' ? 1 : 0)
  return {
    chords: [
      { name: home, beats: song.bpb },
      { name: `${NAMES[(root + 7) % 12]}7`, beats: song.bpb },
      ...chords,
    ],
    tune: melody(song).map((n, i) => ({
      id: `m${i}`,
      pitch: n.pitch,
      start: n.start + INTRO * song.bpb,
      dur: n.dur,
      vel: 78,
    })),
    intro: INTRO,
    passes: passes(song),
    triplet: !!song.triplet,
  }
}
export const chart = (song) =>
  song.chords.split(' ').map((c) => {
    const [name, beats] = c.split('/')
    return { name, beats: beats ? +beats : song.bpb }
  })
export const find = (text) => {
  const t = text.toLowerCase().replace(/[^a-z ]/g, '')
  return (
    SONGS.find((s) =>
      t.includes(
        s.title
          .toLowerCase()
          .split(/[(,]/)[0]
          .replace(/[^a-z ]/g, '')
          .trim(),
      ),
    ) ??
    SONGS.find((s) =>
      ({
        'Silent Night': /silent/,
        'O Holy Night': /holy night|o holy|cantique/,
        'Joy to the World': /joy to the/,
        'Hark! The Herald Angels Sing': /\bhark|herald/,
        'Jingle Bells': /jingle/,
        'Away in a Manger': /manger/,
        'Deck the Halls': /deck/,
        'Joyful, Joyful (Ode to Joy)': /ode to joy|joyful|beethoven/,
        'Amazing Grace': /amazing/,
        'Twinkle, Twinkle, Little Star': /twinkle/,
        'Give My Regards to Broadway': /\bregards\b|cohan/,
        'Someone to Watch Over Me': /watch(ing)? over me/,
        'Look for the Silver Lining': /silver lining/,
        'Embraceable You': /embrac/,
        'Happy Birthday to You': /happy birthday|birthday song/,
        'Auld Lang Syne': /\b(auld|old) lang\b|\blang (syne|sign|zine)\b/,
        'Let Me Call You Sweetheart': /call you sweetheart/,
        'Take Me Out to the Ball Game': /out to the ball|ball ?game song/,
        'Danny Boy': /danny boy|londonderry/,
      })[s.title].test(t),
    ) ??
    null
  )
}

// Several titles in one breath, in the order they were said.
export const findAll = (text) =>
  String(text)
    .split(/[,.;!?]+|\b(?:and then|then|and|followed by|after that|next)\b/i)
    .map((x) => (x?.trim() ? find(x) : null))
    .reduce((all, s) => (s && !all.includes(s) ? [...all, s] : all), [])
// Songs asked for all together, by the name a request uses for them.
export const CAROLS = SONGS.filter(
  (s) => !s.show && !/^(Joyful|Amazing|Twinkle|Take Me|Let Me|Danny|Auld|Happy|Dream)/.test(s.title),
)
// Carols lead the program from Thanksgiving, the fourth Thursday of November, to January 6. The rest of the year they come last.
export const carolTime = (d = new Date()) => {
  const m = d.getMonth(),
    n = d.getDate()
  return (
    m === 11 ||
    (m === 0 && n <= 6) ||
    (m === 10 && n >= 22 + ((11 - new Date(d.getFullYear(), 10, 1).getDay()) % 7))
  )
}
export const OTHERS = SONGS.filter((s) => !CAROLS.includes(s)),
  program = (d) => (carolTime(d) ? [...CAROLS, ...OTHERS] : [...OTHERS, ...CAROLS])
// What comes after a song, round and round. The ones for one day of the year are passed over.
export const after = (title, all = program()) => {
  const i = all.findIndex((s) => s.title === title)
  return [...all.slice(i + 1), ...all.slice(0, i + 1)].find((s) => !s.day)
}
// The song the curtain opens on the first time: one everybody can sing, with a short way in.
export const opener = (d) => find(carolTime(d) ? 'Jingle Bells' : 'Amazing Grace')
export const ROWS = {
  'all the carols': CAROLS,
  'all the Broadway songs': SONGS.filter((s) => s.show),
  get 'every song'() {
    return program()
  },
}

// Waits for each note in turn. Any octave counts, so it works on a big piano or a row of computer keys.
export class Lesson {
  constructor(song) {
    Object.assign(this, { song, notes: melody(song), i: 0, misses: 0, shift: 0 })
  }
  // The same tune with other words, for a name.
  reword(song) {
    Object.assign(this, { song, notes: melody(song, 0, this.shift) })
  }
  move(shift) {
    if (shift !== this.shift) {
      this.shift = shift
      this.notes = melody(this.song, 0, shift)
    }
  }
  get now() {
    return this.notes[this.i] ?? null
  }
  get done() {
    return this.i >= this.notes.length
  }
  play(pitch) {
    if (this.done) return 'done'
    if ((pitch - this.now.pitch) % 12) {
      this.misses++
      return 'miss'
    }
    this.i++
    return this.done ? 'done' : 'hit'
  }
  // Which note belongs at a beat of the pass the band is playing. The introduction comes first.
  at(beat) {
    const b = beat - INTRO * this.song.bpb
    return this.notes.findIndex((n) => b >= n.start - 0.02 && b < n.start + n.dur - 0.02)
  }
}

// The looks and the full-screen scenes: name and one plain line each. The tray menu, the window and the overlay read these.
module.exports = {
  LOOKS: {
    bounce: ['Bounce', 'A ball lands on each word as it’s sung, right on your desktop.'],
    island: ['Island', 'A small dark pill. Letters roll through it like a drum.'],
    liquid: ['Liquid', 'Molten metal. One line melts and pours into the next.'],
    balloon: ['Balloon', 'Foil letters fill with air as they’re sung, then float away.'],
    pen: ['Pen', 'One line of ink that writes the song by hand.'],
    ribbon: ['Ribbon', 'A satin ribbon that twists over to show the next line.'],
    poster: ['Poster', 'Each word slams down as its own sticker, and peels off again.'],
    wave: ['Wave', 'Letters ride a string that the music plucks.'],
    thread: ['Chat', 'The song texts you, one bubble per line.'],
    motion: ['Motion', 'Big and small type, and a camera that flies from line to line.'],
    dust: ['Dust', 'Words blow apart into dust and settle as the next ones.'],
    silk: ['Subtitle', 'Quiet film subtitles that slip in and out of focus.'],
  },
  SCENES: {
    page: ['Page', 'Raised words on a bright page, pressed in by the ball.'],
    night: ['Night', 'The same page with the lights off. Sung words glow.'],
    liquid: ['Liquid', 'Molten metal over a dark, still pool.'],
    rain: ['Rain', 'Words wiped clear on a fogged window at night.'],
    sun: ['Sunlight', 'The sun throws the words on your wall, by the real time of day.'],
    vinyl: ['Record', 'The song as a record. The needle is where you are.'],
    aurora: ['Colour', 'The cover’s own light, with the lyrics beside it.'],
    mono: ['Mono', 'Ink on paper. Nothing else.'],
  },
  // looks and scenes from earlier versions, and what takes their place when a saved setting still names them
  OLD: { singalong: 'bounce', velocity: 'liquid', sidechain: 'liquid', word: 'liquid', sticker: 'bounce', gravity: 'poster', zine: 'poster', label: 'poster', neon: 'island', sequencer: 'island', terminal: 'silk', flap: 'island', glass: 'balloon', foil: 'ribbon', stitch: 'pen', ink: 'pen', editorial: 'motion',
    drive: 'night', cosmos: 'night', lounge: 'page', halo: 'aurora', rooftop: 'rain', texts: 'rain', arena: 'liquid', rave: 'liquid' },
}

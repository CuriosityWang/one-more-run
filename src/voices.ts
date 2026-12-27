// Time ranges in the four English dialogue tracks, in seconds.
export const voices = {
  xm11_watch: ['en_kids', 0.1600, 0.8100], // Chuan, watch!
  xm11_wait: ['en_kids', 1.1450, 1.0680], // Hey, wait up!
  xm11_lost: ['en_kids', 2.3880, 1.2180], // Hey, where’d you go?
  xm11_retry: ['en_kids', 3.7810, 1.0593], // Hey, no fair! Again!
  xm11_sandbag: ['en_kids', 5.0153, 1.0325], // You let me win!
  xm11_protest: ['en_kids', 6.2228, 1.5488], // Doesn’t count! One more!
  ac11_look: ['en_kids', 7.9466, 0.6375], // Eyes front!
  ac11_on: ['en_kids', 8.7590, 0.6831], // You’re on!
  xm24_dodgethen: ['en_youth', 0.1600, 0.7680], // Then duck!
  xm24_got: ['en_youth', 1.1030, 1.2080], // Got you that time!
  xm24_peek: ['en_youth', 2.4860, 1.1180], // What, I can’t look?
  xm24_move: ['en_youth', 3.7790, 1.3080], // Hey! That’s my move!
  xm24_lost: ['en_youth', 5.2620, 1.1680], // Hey, where’d you go?
  xm24_saw: ['en_youth', 6.6050, 1.3380], // Did you see that?
  xm24_grin: ['en_youth', 8.1180, 1.3800], // Then why are you grinning?
  xm24_retry: ['en_youth', 9.6730, 1.1180], // Quit holding back!
  xm24_sandbag: ['en_youth', 10.9660, 1.0880], // Too easy! Again!
  xm24_reply: ['en_youth', 12.2290, 0.7754], // One more!
  ac24_collar: ['en_youth', 13.1794, 1.3000], // Down my neck again!
  ac24_justwait: ['en_youth', 14.6544, 1.0480], // Just wait.
  ac24_tell: ['en_youth', 15.8774, 1.2180], // That look gave you away.
  ac24_counter: ['en_youth', 17.2704, 0.8280], // Nice try!
  ac24_nope: ['en_youth', 18.2734, 0.5800], // Nope.
  ac24_mimic: ['en_youth', 19.0284, 0.6026], // One more?
  ac24_anytime: ['en_youth', 19.8061, 0.5080], // Anytime.
  xm24_start: ['en_youth', 20.4891, 3.1070], // Thirteen years, man. Come on, it’s my turn to win!
  xm61_oldpal: ['en_older', 0.1600, 1.8153], // Still got it, old pal?
  xm61_stare: ['en_older', 2.1503, 1.1656], // Eyes front! Go!
  xm61_lost: ['en_older', 3.4909, 1.1800], // Hey, where’d you go?
  xm61_retry: ['en_older', 4.8459, 1.0488], // Again! Keep up!
  xm61_elder: ['en_older', 6.0697, 0.6998], // One more?
  ac61_beat: ['en_older', 6.9446, 1.1480], // Enough to beat you.
  ac61_lamps: ['en_older', 8.2676, 1.0080], // Just checking the lights.
  ac61_year: ['en_older', 9.4506, 0.6230], // Next year.
  xm11_creek: ['en_final', 0.1600, 0.5430], // Chuan!
  ac11_watching: ['en_final', 0.8780, 0.7927], // I’m watching!
  ac11_finish: ['en_final', 1.8458, 0.8201], // One more!
  xm74_again: ['en_final', 2.8409, 0.6573], // One more?
  ac74_silence: ['en_final', 3.6732, 1.4800], // One more.
} as const
export type Voice = keyof typeof voices

// Wordless reactions leave the existing subtitle track untouched.
export const vocals = {
  ...voices,
  xm11_hop: ['en_air', 0.16, 0.84135],
  ac11_creek: ['en_air', 1.18135, 0.79817],
  ac24_bridge: ['en_air', 2.15952, 1.072],
  xm24_train: ['en_air', 3.41152, 1.434],
} as const
export type Vocal = keyof typeof vocals

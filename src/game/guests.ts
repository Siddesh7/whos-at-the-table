export type GuestId = "paaji" | "ngozi" | "hamish" | "khalid" | "dolly" | "mick";

import type { AccentId } from "./accent";

export type Guest = {
  id: GuestId;
  /** Accent the judge listens for */
  accent: AccentId;
  name: string;
  from: string;
  blurb: string;
  /** BCP-47 tag for the speech recognizer, so it listens the way a local would */
  listenLang: string;
  /** Preferred voice language for the guest's spoken reply */
  voiceLang: string;
  line: string;
  thanks: string;
  confused: string;
  goodbye: string;
};

export const GUESTS: Guest[] = [
  {
    id: "paaji",
    accent: "indian",
    name: "Harpreet Paaji",
    from: "Punjab, India",
    blurb: "Runs the best dhaba in town",
    listenLang: "en-IN",
    voiceLang: "en-IN",
    line: "Bhai, one strong chai please, and turn up the cricket. We are winning today!",
    thanks: "Wah! Thank you, brother. Now you are family!",
    confused: "Arre, one more time, brother?",
    goodbye: "No problem, next time I will teach you!",
  },
  {
    id: "ngozi",
    accent: "african",
    name: "Auntie Ngozi",
    from: "Lagos, Nigeria",
    blurb: "Her jollof has won three family arguments",
    listenLang: "en-NG",
    voiceLang: "en-NG",
    line: "My dear, this jollof rice is the best in the whole world, and I will not argue.",
    thanks: "Ehen! Now you are talking. Come and eat with me anytime!",
    confused: "Ah ah, say it again, my dear?",
    goodbye: "Don't worry, I still like you. Small small!",
  },
  {
    id: "hamish",
    accent: "scotland",
    name: "Hamish",
    from: "Glasgow, Scotland",
    blurb: "Plays the bagpipes at every birthday",
    listenLang: "en-GB",
    voiceLang: "en-GB",
    line: "It's a braw bright moonlit night tonight, so pour me a wee cup of tea.",
    thanks: "Aye, that's pure dead brilliant, pal!",
    confused: "Eh? Come again, pal?",
    goodbye: "Nae bother, we'll get you next time!",
  },
  {
    id: "khalid",
    accent: "arabic",
    name: "Khalid",
    from: "Dubai, UAE",
    blurb: "Knows the best shawarma spot in every city",
    listenLang: "en-US",
    voiceLang: "en-AE",
    line: "Habibi, the coffee here is good, but my mother's coffee is better. Wallah!",
    thanks: "Yalla! You sound like my cousin, habibi!",
    confused: "Habibi, one more time, slowly?",
    goodbye: "No stress, habibi. Inshallah next time!",
  },
  {
    id: "dolly",
    accent: "us",
    name: "Dolly",
    from: "Texas, USA",
    blurb: "Line-dancing champion three years running",
    listenLang: "en-US",
    voiceLang: "en-US",
    line: "Well bless your heart, y'all better save me a big old plate of brisket.",
    thanks: "Yeehaw! That's how we do it in Texas, darlin'!",
    confused: "Say what now, sugar?",
    goodbye: "Aw shucks, y'all come back now!",
  },
  {
    id: "mick",
    accent: "australia",
    name: "Mick",
    from: "Sydney, Australia",
    blurb: "Surfs before breakfast, every single day",
    listenLang: "en-AU",
    voiceLang: "en-AU",
    line: "G'day mate! Grab us a cold drink, it's a real scorcher out there this arvo.",
    thanks: "Good on ya, mate! Absolute legend!",
    confused: "Sorry mate, come again?",
    goodbye: "No worries, mate. Catch ya next time!",
  },
];

export function shuffled<T>(list: T[], rand: () => number = Math.random): T[] {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

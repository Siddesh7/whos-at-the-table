/* Text-to-speech for guest replies (the browser's own voices; nothing is downloaded). */

/** Speaks a guest's reply aloud with a matching regional voice when the device has one. */
export function say(text: string, lang: string): void {
  try {
    const synth = window.speechSynthesis;
    if (!synth) return;
    synth.cancel();
    const u = new SpeechSynthesisUtterance(text);
    const voices = synth.getVoices();
    const exact = voices.find((v) => v.lang.replace("_", "-").toLowerCase() === lang.toLowerCase());
    const family = voices.find((v) => v.lang.toLowerCase().startsWith("en"));
    const voice = exact || family;
    if (voice) u.voice = voice;
    u.lang = voice?.lang || lang;
    u.rate = 1;
    synth.speak(u);
  } catch {
    /* speech output is a bonus */
  }
}

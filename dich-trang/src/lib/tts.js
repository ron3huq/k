/** Text-to-speech: offline system voices via Web Speech API (vi-VN when installed), optional cloud voice via /api/tts. */
export function voices() {
  const all = window.speechSynthesis?.getVoices?.() || [];
  return all.sort((a, b) => (b.lang.startsWith('vi') ? 1 : 0) - (a.lang.startsWith('vi') ? 1 : 0));
}

export class Narrator {
  constructor({ onIndex, onEnd }) { this.onIndex = onIndex; this.onEnd = onEnd; this.items = []; this.i = 0; this.playing = false; this.audio = null; }
  start(items, from = 0, opts = {}) { this.stop(); this.items = items; this.i = from; this.opts = opts; this.playing = true; this.next(); }
  async next() {
    if (!this.playing) return;
    if (this.i >= this.items.length) { this.playing = false; this.onEnd?.(); return; }
    const { id, text } = this.items[this.i];
    this.onIndex?.(id);
    const done = () => { this.i++; this.next(); };
    if (this.opts.cloud) {
      try {
        const r = await fetch('/api/tts', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text, speed: this.opts.rate || 1, voice: this.opts.cloudVoice || 'alloy' }) });
        if (!r.ok) throw new Error((await r.json()).error);
        this.audio = new Audio(URL.createObjectURL(await r.blob()));
        this.audio.onended = done; this.audio.play();
      } catch (e) { this.playing = false; this.onEnd?.(e.message); }
      return;
    }
    const u = new SpeechSynthesisUtterance(text);
    const v = voices().find((x) => x.voiceURI === this.opts.voice) || voices().find((x) => x.lang.startsWith(this.opts.lang || 'vi'));
    if (v) u.voice = v;
    u.lang = v?.lang || (this.opts.lang === 'en' ? 'en-US' : 'vi-VN');
    u.rate = this.opts.rate || 1;
    u.onend = done; u.onerror = done;
    window.speechSynthesis.speak(u);
  }
  pause() { this.playing = false; window.speechSynthesis?.cancel(); this.audio?.pause(); }
  resume() { this.playing = true; this.next(); }
  stop() { this.playing = false; window.speechSynthesis?.cancel(); if (this.audio) { this.audio.pause(); this.audio = null; } }
}

// Rulează în firul de sunet al browserului: taie microfonul în bucăți de 80 ms (1280 de eșantioane la 16 kHz) și le dă mai departe.
class Bucati extends AudioWorkletProcessor {
  constructor() { super(); this.b = new Float32Array(1280); this.n = 0; }
  process(intrari) {
    const c = intrari[0]?.[0]; if (!c) return true;
    for (let i = 0; i < c.length; i++) { this.b[this.n++] = c[i]; if (this.n === 1280) { this.port.postMessage(this.b.slice()); this.n = 0; } }
    return true;
  }
}
registerProcessor('jarvis-bucati', Bucati);

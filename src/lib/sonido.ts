/** Sonidos cortos de los avisos (pedidos web y chat), generados con Web Audio. Solo navegador. */
let audio: AudioContext | null = null;
let desbloqueoPuesto = false;

/** El navegador no deja sonar nada hasta que la persona toca la pagina: se prepara al primer toque. */
function prepararAudio() {
  try {
    audio ??= new AudioContext();
    if (audio.state === "suspended") void audio.resume();
  } catch {
    audio = null;
  }
}

export function desbloquearAudioAlTocar() {
  if (desbloqueoPuesto) return;
  desbloqueoPuesto = true;
  const desbloquear = () => {
    prepararAudio();
    if (audio?.state === "running") {
      window.removeEventListener("pointerdown", desbloquear);
      window.removeEventListener("keydown", desbloquear);
    }
  };
  window.addEventListener("pointerdown", desbloquear);
  window.addEventListener("keydown", desbloquear);
}

/** Toca las notas, cada una `[frecuencia, demora en segundos]`. */
export function sonar(notas: [number, number][]) {
  prepararAudio();
  const ctx = audio;
  if (!ctx) return;
  const t0 = ctx.currentTime + 0.02;
  for (const [frecuencia, demora] of notas) {
    const osc = ctx.createOscillator();
    const vol = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = frecuencia;
    vol.gain.setValueAtTime(0.0001, t0 + demora);
    vol.gain.exponentialRampToValueAtTime(0.3, t0 + demora + 0.02);
    vol.gain.exponentialRampToValueAtTime(0.0001, t0 + demora + 0.7);
    osc.connect(vol).connect(ctx.destination);
    osc.start(t0 + demora);
    osc.stop(t0 + demora + 0.75);
  }
}

/** "Ding-dong" de un pedido web. */
export const NOTAS_PEDIDO: [number, number][] = [
  [880, 0],
  [1318.5, 0.18],
];
/** Un toque solo, mas grave, para un mensaje del chat. */
export const NOTAS_CHAT: [number, number][] = [[659.25, 0]];

/**
 * 레트로 효과음을 Web Audio API로 즉석 합성한다 (jsfxr과 같은 원리).
 * 오디오 파일이 하나도 없어서 용량 0, 값만 바꾸면 바로 소리가 바뀐다.
 *
 * 브라우저는 사용자 입력 전에 소리를 못 내게 막으므로,
 * 첫 클릭(게임 시작)에서 unlock()을 호출해야 한다.
 */

type Wave = OscillatorType;

interface ToneOptions {
  wave: Wave;
  /** 시작 주파수 (Hz) */
  from: number;
  /** 끝 주파수 (Hz). 생략하면 from 유지 */
  to?: number;
  durationMs: number;
  volume?: number;
  /** 현재 시점 기준 시작 지연 (ms) */
  delayMs?: number;
}

const MUTE_KEY = 'd450-muted';

class Sfx {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private rainNodes: { source: AudioBufferSourceNode; gain: GainNode } | null = null;
  muted = readMuted();

  /** 첫 사용자 입력에서 호출. 오디오 컨텍스트를 만들거나 깨운다. */
  unlock(): void {
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.35;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    writeMuted(this.muted);
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(this.muted ? 0 : 0.35, this.ctx.currentTime, 0.02);
    return this.muted;
  }

  /** 게임 시작: 짧게 올라가는 두 음 */
  start(): void {
    this.tone({ wave: 'square', from: 440, durationMs: 80 });
    this.tone({ wave: 'square', from: 880, durationMs: 120, delayMs: 80 });
  }

  /** 수거 성공: 도-미-솔 아르페지오 (띠리링) */
  collect(): void {
    [1046, 1318, 1568].forEach((hz, i) =>
      this.tone({ wave: 'square', from: hz, durationMs: 70, delayMs: i * 50, volume: 0.6 }),
    );
  }

  /** 감점: 낮게 떨어지는 톱니파 (부웅) */
  wrong(): void {
    this.tone({ wave: 'sawtooth', from: 220, to: 80, durationMs: 220, volume: 0.7 });
  }

  /** 남은 시간 경고 틱 */
  tick(): void {
    this.tone({ wave: 'triangle', from: 1200, durationMs: 40, volume: 0.5 });
  }

  /** 종료: 내려가는 세 음 */
  end(): void {
    [784, 659, 523].forEach((hz, i) =>
      this.tone({ wave: 'square', from: hz, durationMs: 160, delayMs: i * 140, volume: 0.6 }),
    );
  }

  /** 빗소리: 저역 통과 필터를 거친 화이트노이즈를 서서히 키운다 */
  rainStart(): void {
    if (!this.ctx || !this.master || this.rainNodes) return;
    const ctx = this.ctx;
    const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 1400;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    gain.gain.linearRampToValueAtTime(0.25, ctx.currentTime + 0.8);

    source.connect(filter).connect(gain).connect(this.master);
    source.start();
    this.rainNodes = { source, gain };
  }

  rainStop(): void {
    if (!this.ctx || !this.rainNodes) return;
    const { source, gain } = this.rainNodes;
    const t = this.ctx.currentTime;
    gain.gain.cancelScheduledValues(t);
    gain.gain.setValueAtTime(gain.gain.value, t);
    gain.gain.linearRampToValueAtTime(0, t + 1.2);
    source.stop(t + 1.3);
    this.rainNodes = null;
  }

  private tone({ wave, from, to = from, durationMs, volume = 1, delayMs = 0 }: ToneOptions): void {
    if (!this.ctx || !this.master) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime + delayMs / 1000;
    const t1 = t0 + durationMs / 1000;

    const osc = ctx.createOscillator();
    osc.type = wave;
    osc.frequency.setValueAtTime(from, t0);
    if (to !== from) osc.frequency.exponentialRampToValueAtTime(to, t1);

    // 짧은 어택 + 지수 감쇠 → "뿅" 하고 끊기는 레트로 느낌
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.exponentialRampToValueAtTime(volume, t0 + 0.005);
    env.gain.exponentialRampToValueAtTime(0.0001, t1);

    osc.connect(env).connect(this.master);
    osc.start(t0);
    osc.stop(t1 + 0.02);
  }
}

function readMuted(): boolean {
  try {
    return localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
}

function writeMuted(muted: boolean): void {
  try {
    localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
  } catch {
    /* 저장 못 해도 이번 판 동안은 유지됨 */
  }
}

export const sfx = new Sfx();

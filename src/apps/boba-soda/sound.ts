// 在首次操作时才初始化，所有音符都由短正弦波合成。
export function soundKit() {
  let audio: AudioContext | undefined
  const scale = [0, 2, 4, 7, 9]
  return {
    ping(n: number, count = 1) {
      try {
        audio ??= new AudioContext()
        if (audio.state === 'suspended') void audio.resume().catch(() => {})
        for (let k = 0; k < count; k++) {
          const i = (n + k) % 15
          const f = 260 * 2 ** (Math.floor(i / 5) + scale[i % 5] / 12)
          const t = audio.currentTime + k * .055
          const osc = audio.createOscillator(), amp = audio.createGain()
          osc.frequency.setValueAtTime(f * .73, t)
          osc.frequency.exponentialRampToValueAtTime(f, t + .027)
          amp.gain.setValueAtTime(.0001, t)
          amp.gain.exponentialRampToValueAtTime(.085, t + .009)
          amp.gain.exponentialRampToValueAtTime(.0001, t + .21)
          osc.connect(amp).connect(audio.destination)
          osc.start(t)
          osc.stop(t + .22)
        }
      } catch { /* 无音频设备时也可游玩 */ }
    },
    dispose() {
      void audio?.close().catch(() => {})
      audio = undefined
    },
  }
}

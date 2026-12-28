import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'

// A logarithmic test sweep with a slow envelope. No media files are needed by the app.
export function fixtures() {
  const rate = 24000,
    N = rate * 8
  const pcm = Buffer.alloc(44 + 2 * N)
  pcm.write('RIFF')
  pcm.writeUInt32LE(pcm.length - 8, 4)
  pcm.write('WAVEfmt ', 8)
  pcm.writeUInt32LE(16, 16)
  pcm.writeUInt16LE(1, 20)
  pcm.writeUInt16LE(1, 22)
  pcm.writeUInt32LE(rate, 24)
  pcm.writeUInt32LE(2 * rate, 28)
  pcm.writeUInt16LE(2, 32)
  pcm.writeUInt16LE(16, 34)
  pcm.write('data', 36)
  pcm.writeUInt32LE(2 * N, 40)
  for (let k = 0; k < N; k++)
    pcm.writeInt16LE(
      Math.round(10500 * Math.sin((Math.exp(k / N) - 1) * 8200) * Math.sin((k / rate) * 3)),
      44 + 2 * k
    )
  const files = ['wav']
  writeFileSync('qa/out/sweep.wav', pcm)
  if (process.env.FFMPEG_PATH) {
    for (const ext of ['mp3', 'm4a', 'flac', 'ogg']) {
      execFileSync(process.env.FFMPEG_PATH, [
        '-loglevel',
        'error',
        '-y',
        '-i',
        'qa/out/sweep.wav',
        'qa/out/sweep.' + ext,
      ])
      files.push(ext)
    }
  }
  return files
}

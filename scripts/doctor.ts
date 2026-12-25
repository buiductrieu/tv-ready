import { spawn } from 'node:child_process'
import { mkdir, mkdtemp, rm, stat } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { z } from 'zod'
import { loadSettings } from '../src/config/env.ts'

// Run diagnostics against local test fixtures only. Application jobs need their own runner.
function run(binary: string, args: string[]): Promise<string> {
  return new Promise((resolveRun, reject) => {
    const child = spawn(binary, args, {
      stdio: ['ignore', 'pipe', 'pipe'],
      shell: false,
      windowsHide: true,
      timeout: 30_000,
      killSignal: 'SIGKILL'
    })
    let stdout = ''
    let stderr = ''
    child.stdout.setEncoding('utf8').on('data', (part: string) => { stdout += part })
    child.stderr.setEncoding('utf8').on('data', (part: string) => {
      stderr = (stderr + part).slice(-2000)
    })
    child.on('error', error => reject(new Error(`Could not run ${binary}. ${error.message}`)))
    child.on('close', (code, signal) => {
      if (code === 0) resolveRun(stdout)
      else reject(new Error(`${binary} stopped (${signal ?? code}). ${stderr.trim()}`))
    })
  })
}

const media = z.object({
  streams: z.array(z.object({
    codec_type: z.string(),
    codec_name: z.string(),
    profile: z.string().optional(),
    sample_rate: z.string().optional(),
    channels: z.number().optional()
  })),
  format: z.object({ format_name: z.string(), duration: z.coerce.number().positive() })
})

async function inspect(ffprobe: string, path: string) {
  const json = await run(ffprobe, [
    '-v', 'error', '-protocol_whitelist', 'file', '-show_entries',
    'format=format_name,duration:stream=codec_type,codec_name,profile,sample_rate,channels',
    '-of', 'json', path
  ])
  const { streams, format } = media.parse(JSON.parse(json))
  const video = streams.find(s => s.codec_type === 'video')
  const audio = streams.find(s => s.codec_type === 'audio')
  if (streams.length !== 2 || video?.codec_name !== 'h264' || !audio) {
    throw new Error('Expected exactly one H.264 video stream and one audio stream.')
  }
  return { audio, formats: format.format_name.split(',') }
}

async function doctor() {
  const fixture = 'test/fixtures/M01.mkv'
  const source = resolve(fixture)
  const stats = await stat(source).catch((error: unknown) => {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') return null
    throw error
  })
  if (!stats?.isFile()) {
    throw new Error(`Missing fixture ${fixture}. Restore test/fixtures/M01.mkv from a local copy, then rerun npm run doctor.`)
  }

  const { FFMPEG_PATH: ffmpeg, FFPROBE_PATH: ffprobe } = loadSettings()
  console.log(`Node.js ${process.version}`)
  for (const tool of [ffmpeg, ffprobe]) {
    const version = await run(tool, ['-version'])
    console.log(version.split(/\r?\n/, 1)[0])
  }

  const input = await inspect(ffprobe, source)
  if (!input.formats.includes('matroska') || input.audio.codec_name !== 'pcm_s16le'
      || input.audio.sample_rate !== '44100' || input.audio.channels !== 1) {
    throw new Error('M01.mkv does not match the expected fixture. Restore test/fixtures/ from a local copy.')
  }
  console.log('Read M01.mkv with H.264 video and 44.1 kHz mono PCM audio.')

  const dir = resolve('test/output')
  await mkdir(dir, { recursive: true })
  const scratch = await mkdtemp(join(dir, 'doctor-'))
  try {
    // Force both encoders for this toolchain check, independently of the TV copy policy.
    const output = join(scratch, 'check.mp4')
    await run(ffmpeg, [
      '-nostdin', '-v', 'error', '-n', '-protocol_whitelist', 'file', '-i', source,
      '-map', '0:v:0', '-map', '0:a:0', '-t', '0.5',
      '-vf', 'scale=320:180,pad=320:180,setsar=1,fps=60,format=yuv420p',
      '-c:v', 'libx264', '-profile:v', 'main', '-threads:v', '1',
      '-c:a', 'aac', '-profile:a', 'aac_low', '-ar', '48000', '-ac', '1',
      '-movflags', '+faststart', '-f', 'mp4', output
    ])
    const { formats, audio } = await inspect(ffprobe, output)
    if (!formats.includes('mp4') || audio.codec_name !== 'aac' || audio.profile !== 'LC'
        || audio.sample_rate !== '48000' || audio.channels !== 1) {
      throw new Error('Expected MP4 output with 48 kHz mono AAC-LC audio.')
    }
  } finally {
    await rm(scratch, { recursive: true, force: true })
  }
  console.log('SETUP-001 media tool check passed. Encoded and verified MP4 with libx264 video and 48 kHz AAC-LC audio.')
}

doctor().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : 'The media tool check failed.')
  process.exitCode = 1
})

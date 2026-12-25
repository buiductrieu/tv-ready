export type ConversionMode = 'tv' | 'match' | 'copy'
export type MediaPolicyVersion = '1.0'

// The I/O boundary validates positive integer components in normalized ratios.
export type Rational = `${bigint}/${bigint}`
export type FrameRate = Rational
export type TimeBase = Rational
export type SampleAspectRatio = Rational

// Relevant FFprobe fields before normalization. Parse external JSON as unknown.
export interface FFprobeMetadata {
  format?: {
    format_name?: string
    duration?: string
    size?: string
    nb_streams?: number
  }
  streams?: readonly FFprobeStream[]
}

export interface FFprobeStream {
  index?: number
  codec_type?: string
  codec_name?: string
  profile?: string
  level?: number
  width?: number
  height?: number
  pix_fmt?: string
  avg_frame_rate?: string
  duration?: string
  time_base?: string
  sample_aspect_ratio?: string
  field_order?: string
  color_transfer?: string
  color_primaries?: string
  color_space?: string
  color_range?: string
  sample_rate?: string
  channels?: number
  channel_layout?: string
  disposition?: { default?: number; attached_pic?: number }
  side_data_list?: readonly { rotation?: number }[]
  tags?: { rotate?: string }
}

export interface ColorMetadata {
  transfer: string | null
  primaries: string | null
  space: string | null
  range: string | null
}

export interface StreamDisposition {
  default: boolean | null
  attachedPicture: boolean | null
}

export interface VideoStream {
  index: number
  codec: string
  profile: string | null
  level: number | null
  width: number
  height: number
  pixelFormat: string | null
  avgFrameRate: FrameRate | null
  rotation: number | null
  transfer: string | null
}

export interface AudioStream {
  index: number
  codec: string
  profile: string | null
  sampleRateHz: number | null
  channels: number | null
}

// Selected streams, in the shape persisted to PocketBase and returned by the API.
export interface Source {
  container: string
  durationMs: number | null
  video: VideoStream
  audio: AudioStream | null
}

interface VideoProbeDetails {
  durationMs: number | null
  timeBase: TimeBase | null
  sampleAspectRatio: SampleAspectRatio | null
  fieldOrder: string | null
  color: ColorMetadata
  disposition: StreamDisposition
}

interface AudioProbeDetails {
  channelLayout: string | null
  disposition: StreamDisposition
}

export interface ProbedVideoStream extends Omit<VideoStream, 'codec' | 'width' | 'height' | 'transfer'>, VideoProbeDetails {
  codec: string | null
  width: number | null
  height: number | null
}

export interface ProbedAudioStream extends Omit<AudioStream, 'codec'>, AudioProbeDetails {
  codec: string | null
}

// Normalized probe data before stream selection. streamCount includes other track types.
export interface MediaSource {
  container: string | null
  durationMs: number | null
  sizeBytes: number
  streamCount: number
  videoStreams: readonly ProbedVideoStream[]
  audioStreams: readonly ProbedAudioStream[]
}

// A verified rate comes from presentation-order PTS, independently of the average.
export type CFREvidence =
  | { readonly status: 'verified'; readonly frameRate: FrameRate }
  | { readonly status: 'variable'; readonly frameRate?: never }
  | { readonly status: 'unverified'; readonly frameRate?: never }

interface SelectedSource {
  sizeBytes: number
  streamCount: number
  video: VideoProbeDetails
  cfr: CFREvidence
}

export type SourceWithEvidence =
  | (SelectedSource & { source: Source & { audio: null }; audio: null })
  | (SelectedSource & { source: Source & { audio: AudioStream }; audio: AudioProbeDetails })

export interface ConversionPolicy {
  readonly policyVersion: MediaPolicyVersion
  readonly maxStreams: number
  readonly maxWidth: number
  readonly maxHeight: number
  readonly maxPixelsPerFrame: number
  readonly maxDurationMs: number
}

export type VideoDecision =
  | { index: number; action: 'copy'; reason: 'TV_VIDEO_OK' | 'MATCH_VIDEO_OK' | 'COPY_REQUESTED'; target: 'source' }
  | { index: number; action: 'encode'; reason: 'TV_VIDEO_MISMATCH'; target: 'h264-main-even-source-fps' }
  | { index: number; action: 'encode'; reason: 'MATCH_VIDEO_MISMATCH' | 'CFR_UNPROVEN'; target: 'h264-main-4.2-1080p60' }

export type AudioDecision =
  | { index: number; action: 'copy'; reason: 'TV_AUDIO_OK' | 'MATCH_AUDIO_OK' | 'COPY_REQUESTED'; target: 'source' }
  | { index: number; action: 'encode'; reason: 'AUDIO_NOT_LC'; target: 'aac-lc-48000-mono' | 'aac-lc-48000-stereo' }
  | { index: number; action: 'encode'; reason: 'MATCH_AUDIO_MISMATCH'; target: 'aac-lc-48000-mono' }
  | { index: null; action: 'none'; reason: 'NO_AUDIO'; target: null }

export type VideoAction = VideoDecision['action']
export type AudioAction = AudioDecision['action']
export type StreamDecision = VideoDecision | AudioDecision
export type ConversionReason = StreamDecision['reason']
export type ConversionTarget = StreamDecision['target']

export interface ConversionPlan {
  policyVersion: MediaPolicyVersion
  video: VideoDecision
  audio: AudioDecision
}

export type CopyConversionPlan = {
  policyVersion: MediaPolicyVersion
  video: Extract<VideoDecision, { action: 'copy' }>
  audio: Extract<AudioDecision, { action: 'copy' | 'none' }>
}

// Planning and media execution use subsets of the public job error codes.
export type PlanningErrorCode = 'NO_VIDEO' | 'UNSUPPORTED_MEDIA' | 'MEDIA_LIMIT' | 'HDR_ENCODE_UNSUPPORTED'

export type ConversionErrorCode =
  | 'OUTPUT_TOO_LARGE'
  | 'MP4_INCOMPATIBLE'
  | 'CONVERT_TIMEOUT'
  | 'CONVERSION_FAILED'
  | 'STORAGE_ERROR'

export type VerificationErrorCode = 'VERIFY_TIMEOUT' | 'VERIFY_FAILED' | 'STORAGE_ERROR' | 'OUTPUT_TOO_LARGE'

export interface MediaError<Code extends string> {
  code: Code
  message: string
}

export type PlanningError = MediaError<PlanningErrorCode>
export type ConversionError = MediaError<ConversionErrorCode>

export type PlanResult =
  | { ok: true; plan: ConversionPlan; error?: never }
  | { ok: false; error: PlanningError; plan?: never }

export interface VerifiedOutput {
  sizeBytes: number
  durationMs: number | null
}

// Percentage is a whole number bounded before being published.
type Digit = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9
type TwoDigitNumber<T extends string> = T extends `${infer N extends number}` ? N : never
export type InProgressPercent = Digit | TwoDigitNumber<`${Exclude<Digit, 0>}${Digit}`>

export interface ConversionProgress {
  readonly progressPct: InProgressPercent | null
}

// A successful process only produced a candidate. Verification is still required.
export type ConversionResult =
  | { status: 'succeeded'; error?: never }
  | { status: 'failed'; error: ConversionError }
  | { status: 'cancelled'; error?: never }

export interface VerificationEvidence extends VerifiedOutput {
  readonly verifiedAt: string
}

// The PocketBase transition adds its own verifiedAt timestamp.
export type VerificationResult =
  | ({ ok: true; error?: never } & VerifiedOutput)
  | { ok: false; error: MediaError<VerificationErrorCode>; sizeBytes?: never; durationMs?: never }

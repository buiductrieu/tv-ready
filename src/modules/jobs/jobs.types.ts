import type {
  ConversionErrorCode,
  ConversionMode,
  ConversionPlan,
  CopyConversionPlan,
  InProgressPercent,
  MediaError,
  PlanningErrorCode,
  Source,
  VerificationErrorCode,
  VerificationEvidence,
  VerifiedOutput
} from '../conversion/types.ts'

// UUID validation and lowercase normalization belong to the I/O boundary.
export type JobId = string
export type RequestId = string

export type JobStatus =
  | 'queued'
  | 'probing'
  | 'converting'
  | 'verifying'
  | 'cancelling'
  | 'cancelled'
  | 'failed'
  | 'completed'

export type TerminalJobStatus = 'completed' | 'failed' | 'cancelled'
export type ActiveJobStatus = Exclude<JobStatus, TerminalJobStatus>

export type JobErrorCode =
  | PlanningErrorCode
  | ConversionErrorCode
  | VerificationErrorCode
  | 'PROBE_FAILED'
  | 'PROBE_TIMEOUT'
  | 'INTERRUPTED'
  | 'SOURCE_MISSING'

export type JobError = MediaError<JobErrorCode>

export type HttpErrorCode =
  | 'INVALID_REQUEST'
  | 'INVALID_MODE'
  | 'EMPTY_FILE'
  | 'SESSION_REQUIRED'
  | 'ORIGIN_DENIED'
  | 'JOB_NOT_FOUND'
  | 'UPLOAD_TIMEOUT'
  | 'FILE_TOO_LARGE'
  | 'UNSUPPORTED_UPLOAD'
  | 'NOT_READY'
  | 'NOT_CANCELLABLE'
  | 'JOB_ACTIVE'
  | 'KEY_RETIRED'
  | 'UPLOAD_IN_PROGRESS'
  | 'JOB_EXISTS'
  | 'QUEUE_FULL'
  | 'TOO_MANY_UPLOADS'
  | 'INTERNAL_ERROR'
  | 'UNAVAILABLE'
  | 'STORAGE_LOW'

export type HttpError =
  | (MediaError<'JOB_EXISTS'> & { jobId: JobId })
  | (MediaError<Exclude<HttpErrorCode, 'JOB_EXISTS'>> & { jobId?: never })

export interface HttpErrorResponse {
  error: HttpError
}

interface StoredJobResult extends VerifiedOutput {
  fileName: string
  downloadUrl?: never
}

export interface JobResult extends Omit<StoredJobResult, 'downloadUrl'> {
  downloadUrl: `/api/jobs/${JobId}/download`
}

// Payload assembled by the repository after the upload has been stored.
export interface CreateJobInput {
  job_id: JobId
  request_id: RequestId
  owner_hash: string
  original_name: string
  input_bytes: number
  mode: ConversionMode
  queue_seq: number
  revision: 1
  status: 'queued'
  schema_version: 1
}

interface JobRecordFields extends Omit<CreateJobInput, 'revision' | 'status'> {
  id: string
  revision: number
  source: Source | null
  plan: ConversionPlan | null
  verification: VerificationEvidence | null
  created: string
  updated: string
  // PocketBase represents unset dates as empty strings.
  started_at: string
  finished_at: string
  expires_at: string
  purge_at: string
}

export type JobRecord = JobRecordFields & (
  | { status: 'completed'; result: StoredJobResult; error: null }
  | { status: 'failed'; result: null; error: JobError }
  | { status: Exclude<JobStatus, 'completed' | 'failed'>; result: null; error: null }
)

interface JobResponseFields {
  id: JobId
  requestId: RequestId
  revision: number
  name: string
  sizeBytes: number
  createdAt: string
}

// Normalized repository model. Stored dates are parsed before this layer.
export interface Job {
  readonly id: JobId
  readonly recordId: string
  readonly requestId: RequestId
  readonly ownerHash: string
  readonly queueSequence: number
  readonly mode: ConversionMode
  readonly name: string
  readonly sizeBytes: number
  revision: number
  status: JobStatus
  source: Source | null
  plan: ConversionPlan | null
  verification: VerificationEvidence | null
  result: StoredJobResult | null
  error: JobError | null
  readonly createdAt: Date
  updatedAt: Date
  startedAt: Date | null
  finishedAt: Date | null
  expiresAt: Date | null
  purgeAt: Date | null
}

type ActiveDates = { finishedAt: null; expiresAt: null }
type TerminalDates = { finishedAt: string; expiresAt: string }
type SelectedMedia = { source: Source; plan: ConversionPlan }
type OptionalMedia = { source: Source | null; plan: ConversionPlan | null }

type JobResponseState =
  | (ActiveDates & {
      status: 'queued'; queuePosition: number; startedAt: null; progressPct: null
      source: null; plan: null; result: null; error: null
    })
  | (ActiveDates & {
      status: 'probing'; queuePosition: null; startedAt: string; progressPct: null
      source: Source | null; plan: null; result: null; error: null
    })
  | (ActiveDates & SelectedMedia & {
      queuePosition: null; startedAt: string; result: null; error: null
    } & (
      | { status: 'converting'; progressPct: InProgressPercent | null }
      | { status: 'verifying'; progressPct: 99 | null }
    ))
  | (ActiveDates & OptionalMedia & {
      status: 'cancelling'; queuePosition: null; startedAt: string | null; progressPct: null
      result: null; error: null
    })
  | (TerminalDates & OptionalMedia & {
      queuePosition: null; startedAt: string | null; progressPct: null; result: null
    } & ({ status: 'cancelled'; error: null } | { status: 'failed'; error: JobError }))
  | (TerminalDates & SelectedMedia & {
      status: 'completed'; queuePosition: null; startedAt: string; progressPct: 100
      result: JobResult; error: null
    })

// Explicit browser projection. The HTTP layer must construct this shape field by field.
export type JobResponse = JobResponseFields & JobResponseState & (
  | { mode: 'copy'; plan: CopyConversionPlan | null }
  | { mode: Exclude<ConversionMode, 'copy'> }
)

export interface JobListResponse {
  items: JobResponse[]
  nextCursor: string | null
}

interface AdvanceFields {
  probing: Record<never, never>
  converting: { source: Source; plan: ConversionPlan }
  verifying: Record<never, never>
  cancelling: Record<never, never>
  cancelled: { retentionHours: number }
  failed: { error: JobError; retentionHours: number }
  completed: { result: StoredJobResult; retentionHours: number }
}

interface TransitionTarget {
  queued: 'probing' | 'cancelling' | 'failed'
  probing: 'converting' | 'cancelling' | 'failed'
  converting: 'verifying' | 'cancelling' | 'failed'
  verifying: 'completed' | 'cancelling' | 'failed'
  cancelling: 'cancelled'
  cancelled: never
  failed: never
  completed: never
}

type AdvanceTo<Target extends keyof AdvanceFields> = {
  [Status in Target]: { status: Status } & AdvanceFields[Status]
}[Target]

// The source state is a type parameter, not a field in the PocketBase request.
export type JobTransition<From extends JobStatus = JobStatus> = {
  expectedRevision: number
} & (
  | { operation: 'advance'; data: AdvanceTo<TransitionTarget[From]> }
  | ('verifying' extends From ? { operation: 'verify'; data: VerifiedOutput } : never)
  | (Extract<From, TerminalJobStatus> extends never
      ? never : { operation: 'purge'; data: Record<string, never> })
)

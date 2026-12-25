# TVReady

TVReady is a web application for converting videos for TV playback. The project currently provides a Fastify server, strict TypeScript configuration, and domain types for media conversion and job management.

## Repository layout

The Node.js package lives at the repository root. Application code is in `src/`, development scripts are in `scripts/`, and PocketBase hooks and migrations are in `pocketbase/`.

## Getting started

Use Node.js 24.24.0 (see `.nvmrc`) and npm 11.21.3 (see `package.json`). From the repository root:

```sh
npm ci
npm run check:ci
```

`npm run check:ci` type-checks and builds the application using only files available in a fresh clone.

## Running the server

From the repository root, run `npm run dev`. In another terminal, check the health endpoint:

```sh
curl -i http://127.0.0.1:3100/healthz
```

In PowerShell, use `curl.exe`. At this stage, the expected response is **HTTP 503** with `{"status":"unavailable"}`. The endpoint will report ready once PocketBase, service permissions, recovery, the media tools, and writable storage are available. Stop the development server with Ctrl+C.

## Local documentation and full checks

Restore `docs/` and `test/` from your development copy or a local backup. These directories are kept outside Git. The restored copy should contain `docs/AGENTS.md`, files matching `test/**/*.test.ts`, and `test/fixtures/M01.mkv`.

Install FFmpeg and FFprobe and make them available on PATH, or set their paths as described below. FFmpeg must include the `libx264` and `aac` encoders. From the repository root:

```sh
npm run check
```

This runs the type checker, the test suite, the build, and the media tool check. The media tool check encodes half a second of M01, verifies that the result contains H.264 video and 48 kHz mono AAC-LC audio, and removes the temporary output. These checks do not execute the 56 acceptance scenarios listed in the local `test/acceptance-v1.1.json`.

## Commands

| Command | Purpose |
|---|---|
| `npm ci` | Install dependencies from the lockfile. |
| `npm run typecheck` | Check TypeScript types for source files, scripts, and any local tests. |
| `npm test` | Run the local Node.js tests. Requires the restored test directory. |
| `npm run build` | Compile the application to ESM JavaScript in `dist/`. |
| `npm run doctor` | Check FFmpeg and FFprobe using the local M01 fixture. |
| `npm run check:ci` | Run the type checker and build in a fresh clone. |
| `npm run check` | Run all development checks. |
| `npm run dev` | Run the TypeScript server in watch mode. |
| `npm start` | Run the compiled server after building. |

## Configuration

The application listens on `127.0.0.1:3100` by default. To override settings, copy `.env.example` to `.env`. Environment variables take precedence over the file. Keep credentials, local environment files, and personal videos outside Git.

If the media tools are outside PATH, set the full paths. Forward slashes work in Windows paths:

```dotenv
FFMPEG_PATH="C:/Tools/ffmpeg/bin/ffmpeg.exe"
FFPROBE_PATH="C:/Tools/ffmpeg/bin/ffprobe.exe"
```

If port 3100 is in use, change `PORT` and `APP_ORIGIN`, then restart. For the planned container setup, use `HOST=0.0.0.0`, `PORT=3000`, `DATA_DIR=/data`, and `PB_URL=http://pocketbase:8090` inside the app container, with the port mapping `127.0.0.1:3100:3000`. The current server does not use the PocketBase service credentials or session secret.

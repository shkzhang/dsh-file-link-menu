#!/usr/bin/env node
/**
 * One-click release script for dsh-file-link-menu:
 *   1. Commits optional pending changes (-m "..." / --auto-commit)
 *   2. Resolves target version (auto-bumps patch when HEAD has commits past the current tag,
 *      or resumes unfinished release when HEAD already matches v<version>)
 *   3. Runs typecheck + unit tests + production build + packs a single verified .tgz tarball
 *   4. Pushes branch & tag to GitHub (auto-triggers GitHub Pages workflow when site/ changed)
 *   5. Creates or updates the GitHub Release and uploads the .tgz installer asset
 *   6. Publishes the exact same .tgz tarball to npm (dsh-file-link-menu)
 *
 * Usage:
 *   pnpm run release                         # Auto patch bump (or resume unfinished current tag)
 *   pnpm run release -- minor                # Bump minor (e.g. 0.2.0 -> 0.3.0)
 *   pnpm run release -- 0.2.0                # Explicit target version
 *   pnpm run release -- -m "feat: ..."       # Auto-commit working tree changes first, then release
 *   pnpm run release -- --otp=123456         # Pass npm 2FA OTP code
 *   pnpm run release -- --skip-npm           # Only push GitHub + publish GitHub Release
 *   pnpm run release -- --skip-github-release # Only push GitHub + publish npm
 *   pnpm run release -- --dry-run            # Build, test, pack & preview without pushing/publishing
 */

import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const PKG_PATH = join(ROOT, 'package.json')

if (process.platform === 'darwin') {
  const extra = ['/opt/homebrew/bin', '/usr/local/bin']
  const cur = (process.env.PATH ?? '').split(':')
  process.env.PATH = [...extra.filter(p => !cur.includes(p)), ...cur].join(':')
}

function log(step, msg) {
  console.log(`\x1b[36m[${step}]\x1b[0m ${msg}`)
}

function warn(msg) {
  console.warn(`\x1b[33m[warn]\x1b[0m ${msg}`)
}

function fail(msg) {
  console.error(`\x1b[31m[error]\x1b[0m ${msg}`)
  process.exit(1)
}

function runCapture(cmd, args, opts = {}) {
  return execFileSync(cmd, args, {
    cwd: ROOT,
    encoding: 'utf8',
    stdio: ['pipe', 'pipe', 'pipe'],
    ...opts,
  }).trim()
}

function runInherit(cmd, args, opts = {}) {
  const res = spawnSync(cmd, args, {
    cwd: ROOT,
    stdio: 'inherit',
    shell: process.platform === 'win32' && /\.(cmd|bat)$/iu.test(cmd),
    ...opts,
  })
  if (res.error) throw res.error
  if (res.status !== 0) {
    fail(`Command failed (exit ${String(res.status)}): ${cmd} ${args.join(' ')}`)
  }
}

function parseArgs(argv) {
  const opts = {
    bumpOrVersion: null,
    commitMessage: null,
    autoCommit: false,
    dryRun: false,
    skipNpm: false,
    skipGithubRelease: false,
    allowBranch: false,
    otp: null,
    notes: null,
  }
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === '--') continue
    if (arg === '-h' || arg === '--help') {
      console.log(
        [
          'Usage: pnpm run release [-- <patch|minor|major|current|X.Y.Z>] [options]',
          '',
          'Options:',
          '  -m, --message <msg>      Stage and commit all local changes before releasing',
          '  --auto-commit            Auto-commit dirty working tree with a default chore message',
          '  --otp <code>             Pass 2FA one-time password to npm publish',
          '  --notes <markdown>       Custom GitHub Release notes body',
          '  --skip-npm               Skip npm publish (only push GitHub + GitHub Release)',
          '  --skip-github-release    Skip GitHub Release creation/upload',
          '  --allow-branch           Allow releasing from a branch other than main',
          '  --dry-run                Run typecheck, tests, build & tarball pack without remote changes',
        ].join('\n'),
      )
      process.exit(0)
    }
    if (arg === '-m' || arg === '--message') {
      opts.commitMessage = argv[++i] ?? fail(`Missing value after ${arg}`)
    } else if (arg.startsWith('--message=')) {
      opts.commitMessage = arg.slice('--message='.length)
    } else if (arg === '--auto-commit') {
      opts.autoCommit = true
    } else if (arg === '--dry-run') {
      opts.dryRun = true
    } else if (arg === '--skip-npm') {
      opts.skipNpm = true
    } else if (arg === '--skip-github-release') {
      opts.skipGithubRelease = true
    } else if (arg === '--allow-branch') {
      opts.allowBranch = true
    } else if (arg === '--otp') {
      opts.otp = argv[++i] ?? fail('Missing value after --otp')
    } else if (arg.startsWith('--otp=')) {
      opts.otp = arg.slice('--otp='.length)
    } else if (arg === '--notes') {
      opts.notes = argv[++i] ?? fail('Missing value after --notes')
    } else if (arg === '--current') {
      opts.bumpOrVersion = 'current'
    } else if (!arg.startsWith('-') && !opts.bumpOrVersion) {
      opts.bumpOrVersion = arg
    } else {
      fail(`Unknown argument: ${arg} (run with --help for usage)`)
    }
  }
  return opts
}

function bumpSemver(version, kind) {
  const m = /^(\d+)\.(\d+)\.(\d+)(?:-.+)?$/u.exec(version)
  if (!m) fail(`Unsupported current version format in package.json: ${version}`)
  const major = Number(m[1])
  const minor = Number(m[2])
  const patch = Number(m[3])
  if (kind === 'major') return `${major + 1}.0.0`
  if (kind === 'minor') return `${major}.${minor + 1}.0`
  if (kind === 'patch') return `${major}.${minor}.${patch + 1}`
  if (/^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/u.test(kind)) return kind
  fail(`Invalid version target "${kind}". Expected patch, minor, major, current, or X.Y.Z`)
}

function parseGithubRepo() {
  const remoteUrl = runCapture('git', ['remote', 'get-url', 'origin'])
  const m = /github\.com[:/]([^/]+)\/([^/.]+?)(?:\.git)?$/u.exec(remoteUrl)
  if (!m) fail(`Cannot parse GitHub owner/repo from origin URL: ${remoteUrl}`)
  return { owner: m[1], repo: m[2] }
}

function resolveGithubToken() {
  for (const envName of ['GITHUB_TOKEN', 'GH_TOKEN']) {
    const v = process.env[envName]?.trim()
    if (v) return v
  }
  try {
    const ghToken = runCapture('gh', ['auth', 'token'])
    if (ghToken) return ghToken
  } catch {
    // gh CLI optional
  }
  try {
    const cred = execFileSync('git', ['credential', 'fill'], {
      cwd: ROOT,
      input: 'protocol=https\nhost=github.com\n\n',
      encoding: 'utf8',
      stdio: ['pipe', 'pipe', 'ignore'],
    })
    const pw = cred.match(/^password=(.+)$/mu)?.[1]?.trim()
    if (pw) return pw
  } catch {
    // Handled by caller
  }
  return null
}

async function githubApi(token, url, init = {}) {
  const headers = {
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'dsh-file-link-menu-release',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...init.headers,
  }
  return fetch(url, { ...init, headers })
}

function getPublishedNpmVersions(pkgName) {
  try {
    const raw = runCapture('npm', ['view', pkgName, 'versions', '--json'])
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? new Set(parsed) : new Set([String(parsed)])
  } catch {
    return new Set()
  }
}

function tryRevParse(ref) {
  try {
    return runCapture('git', ['rev-parse', `${ref}^{commit}`])
  } catch {
    return null
  }
}

function findPreviousVersionTag(excludeTag) {
  const tags = runCapture('git', ['tag', '-l', 'v*', '--sort=-version:refname'])
    .split('\n')
    .map(s => s.trim())
    .filter(Boolean)
  return tags.find(t => t !== excludeTag && /^v\d+\.\d+\.\d+/u.test(t)) ?? null
}

function generateReleaseNotes(owner, repo, pkgName, version, prevTag, customNotes) {
  if (customNotes) return customNotes
  const range = prevTag ? `${prevTag}..HEAD` : 'HEAD'
  let commits = ''
  try {
    commits = runCapture('git', [
      'log',
      range,
      '--no-merges',
      '--pretty=format:- %s (%h)',
    ])
      .split('\n')
      .filter(line => line && !/^-\s*chore\(release\):/iu.test(line))
      .join('\n')
  } catch {
    commits = ''
  }

  const tarballName = `${pkgName}-${version}.tgz`
  return [
    `## What's Changed`,
    '',
    commits || `- Release v${version}`,
    '',
    '## Installation / 安装方式',
    '',
    '**方式一：DSH 命令行一键安装 / Install via DSH CLI**',
    '```sh',
    `dsh plugin add ${pkgName}`,
    '```',
    '',
    '**方式二：离线安装包 / Install from Release `.tgz`**',
    '```sh',
    `dsh plugin add ./${tarballName}`,
    '```',
    '',
    prevTag ? `**Full Changelog**: https://github.com/${owner}/${repo}/compare/${prevTag}...v${version}` : '',
  ]
    .filter(line => line !== null)
    .join('\n')
    .trim()
}

async function main() {
  const opts = parseArgs(process.argv.slice(2))
  const { owner, repo } = parseGithubRepo()

  const branch = runCapture('git', ['rev-parse', '--abbrev-ref', 'HEAD'])
  if (branch !== 'main' && !opts.allowBranch) {
    fail(`Current branch is "${branch}". Switch to "main" or pass --allow-branch.`)
  }

  const dirty = runCapture('git', ['status', '--porcelain'])
  if (dirty) {
    if (opts.commitMessage || opts.autoCommit) {
      const msg = opts.commitMessage || 'chore: update before release'
      log('git', `Staging and committing local changes: "${msg}"`)
      if (!opts.dryRun) {
        runInherit('git', ['add', '-A'])
        runInherit('git', ['commit', '-m', msg])
      }
    } else {
      fail(
        '检测到未提交的本地修改。请先提交修改，或直接运行：\n'
        + '  pnpm run release -- -m "你的提交说明"',
      )
    }
  }

  if (!opts.dryRun) {
    log('git', 'Fetching latest tags from origin...')
    try {
      runInherit('git', ['fetch', 'origin', '--tags', '--quiet'])
    } catch {
      warn('Unable to fetch tags from origin (new or unreachable remote); continuing locally.')
    }
  }

  const pkgRaw = readFileSync(PKG_PATH, 'utf8')
  const pkg = JSON.parse(pkgRaw)
  const pkgName = pkg.name
  const currentVersion = pkg.version
  const currentTag = `v${currentVersion}`

  const ghToken = opts.skipGithubRelease ? null : resolveGithubToken()
  if (!opts.skipGithubRelease && !ghToken && !opts.dryRun) {
    fail('未找到可用的 GitHub Token（请设置 GITHUB_TOKEN，或确保 git push 凭据可用）。')
  }

  let hasGhRelease = false
  if (!opts.skipGithubRelease && ghToken) {
    const checkRes = await githubApi(
      ghToken,
      `https://api.github.com/repos/${owner}/${repo}/releases/tags/${currentTag}`,
    )
    hasGhRelease = checkRes.status === 200
  }
  const npmVersions = opts.skipNpm ? new Set() : getPublishedNpmVersions(pkgName)
  const hasNpmVersion = npmVersions.has(currentVersion)

  const headSha = runCapture('git', ['rev-parse', 'HEAD'])
  const currentTagSha = tryRevParse(currentTag)

  let targetVersion
  if (opts.bumpOrVersion === 'current') {
    targetVersion = currentVersion
  } else if (opts.bumpOrVersion) {
    targetVersion = bumpSemver(currentVersion, opts.bumpOrVersion)
  } else {
    const canResumeSameCommit = currentTagSha === headSha && (!hasGhRelease || !hasNpmVersion)
    const untouchedFreshVersion = !currentTagSha && !hasGhRelease && !hasNpmVersion
    if (canResumeSameCommit || untouchedFreshVersion) {
      targetVersion = currentVersion
      log('version', `Resuming unpublished surface(s) for existing version ${targetVersion}`)
    } else {
      targetVersion = bumpSemver(currentVersion, 'patch')
      log('version', `Auto-bumping patch version: ${currentVersion} -> ${targetVersion}`)
    }
  }

  const targetTag = `v${targetVersion}`
  const prevTag = findPreviousVersionTag(targetTag)

  log('build', 'Running TypeScript typecheck, production build & unit tests...')
  runInherit('pnpm', ['run', 'typecheck'])
  runInherit('pnpm', ['run', 'build'])
  runInherit('pnpm', ['run', 'test'])

  if (targetVersion !== currentVersion) {
    log('version', `Updating package.json to ${targetVersion}`)
    if (!opts.dryRun) {
      const updatedPkg = pkgRaw.replace(
        /("version"\s*:\s*")[^"]+(")/u,
        `$1${targetVersion}$2`,
      )
      writeFileSync(PKG_PATH, updatedPkg, 'utf8')
      // Rebuild client bundle so DSH_CLIENT_VERSION reflects targetVersion.
      runInherit('pnpm', ['run', 'build'])
      runInherit('git', ['add', 'package.json', 'lib'])
      runInherit('git', ['commit', '-m', `chore(release): ${targetTag}`])
    }
  }

  const existingTargetTagSha = tryRevParse(targetTag)
  const finalHeadSha = runCapture('git', ['rev-parse', 'HEAD'])
  if (!existingTargetTagSha) {
    log('git', `Creating annotated tag ${targetTag}`)
    if (!opts.dryRun) {
      runInherit('git', ['tag', '-a', targetTag, '-m', `Release ${targetTag}`])
    }
  } else if (existingTargetTagSha !== finalHeadSha && !opts.dryRun) {
    fail(
      `Git tag ${targetTag} already exists on an older commit (${existingTargetTagSha.slice(0, 7)}). `
      + 'Pick a newer version (e.g. pnpm run release -- patch).',
    )
  }

  const tmpDir = mkdtempSync(join(tmpdir(), 'dsh-file-link-menu-pack-'))
  try {
    log('pack', `Packing ${pkgName}@${targetVersion} tarball...`)
    if (opts.dryRun) {
      runInherit('npm', ['pack', '--dry-run'])
      log('dry-run', `Would push ${branch} + ${targetTag}, publish GitHub Release ${targetTag}, and publish ${pkgName}@${targetVersion} to npm.`)
      return
    }

    runInherit('npm', ['pack', '--pack-destination', tmpDir])
    const tarballName = `${pkgName}-${targetVersion}.tgz`
    const tarballPath = join(tmpDir, tarballName)
    const sizeKB = Math.round(statSync(tarballPath).size / 1024)
    log('pack', `Created ${tarballName} (${sizeKB} KB)`)

    log('github', `Pushing ${branch} and tag ${targetTag} to origin...`)
    runInherit('git', ['push', 'origin', `HEAD:${branch}`])
    runInherit('git', ['push', 'origin', targetTag])

    if (!opts.skipGithubRelease) {
      const notesBody = generateReleaseNotes(owner, repo, pkgName, targetVersion, prevTag, opts.notes)
      log('release', `Publishing GitHub Release ${targetTag} on ${owner}/${repo}...`)

      const releaseRes = await githubApi(
        ghToken,
        `https://api.github.com/repos/${owner}/${repo}/releases/tags/${targetTag}`,
      )
      let releaseData
      let createdAsDraft = false
      if (releaseRes.status === 404) {
        const createRes = await githubApi(
          ghToken,
          `https://api.github.com/repos/${owner}/${repo}/releases`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              tag_name: targetTag,
              name: `${targetTag}`,
              body: notesBody,
              draft: true,
              prerelease: targetVersion.includes('-'),
            }),
          },
        )
        if (!createRes.ok) {
          fail(`Failed to create GitHub Release (${createRes.status}): ${await createRes.text()}`)
        }
        releaseData = await createRes.json()
        createdAsDraft = true
      } else if (releaseRes.ok) {
        const existing = await releaseRes.json()
        const updateRes = await githubApi(
          ghToken,
          `https://api.github.com/repos/${owner}/${repo}/releases/${existing.id}`,
          {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ body: notesBody }),
          },
        )
        if (!updateRes.ok) {
          fail(`Failed to update GitHub Release (${updateRes.status}): ${await updateRes.text()}`)
        }
        releaseData = await updateRes.json()
      } else {
        fail(`Failed to query GitHub Release (${releaseRes.status}): ${await releaseRes.text()}`)
      }

      const oldAsset = (releaseData.assets ?? []).find(a => a.name === tarballName)
      if (oldAsset) {
        await githubApi(
          ghToken,
          `https://api.github.com/repos/${owner}/${repo}/releases/assets/${oldAsset.id}`,
          { method: 'DELETE' },
        )
      }

      const uploadUrl = `https://uploads.github.com/repos/${owner}/${repo}/releases/${releaseData.id}/assets?name=${encodeURIComponent(tarballName)}`
      const tarballBytes = readFileSync(tarballPath)
      const upRes = await githubApi(ghToken, uploadUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/gzip',
          'Content-Length': String(tarballBytes.byteLength),
        },
        body: tarballBytes,
      })
      if (!upRes.ok) {
        fail(`Failed to upload Release asset (${upRes.status}): ${await upRes.text()}`)
      }
      if (createdAsDraft) {
        const publishRes = await githubApi(
          ghToken,
          `https://api.github.com/repos/${owner}/${repo}/releases/${releaseData.id}`,
          {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ draft: false }),
          },
        )
        if (!publishRes.ok) {
          fail(`Failed to publish GitHub Release (${publishRes.status}): ${await publishRes.text()}`)
        }
        releaseData = await publishRes.json()
      }
      log('release', `GitHub Release live: ${releaseData.html_url}`)
    }

    if (!opts.skipNpm) {
      const refreshedNpmVersions = getPublishedNpmVersions(pkgName)
      if (refreshedNpmVersions.has(targetVersion)) {
        log('npm', `${pkgName}@${targetVersion} is already published on npm — skipping.`)
      } else {
        try {
          const npmUser = runCapture('npm', ['whoami'])
          log('npm', `Publishing ${pkgName}@${targetVersion} to npm as "${npmUser}"...`)
        } catch {
          warn('当前未检测到 npm 登录态，如需登录请先运行 `npm login` 后再重试 `pnpm run release`。')
        }
        const publishArgs = ['publish', tarballPath, '--access', 'public']
        if (opts.otp) publishArgs.push(`--otp=${opts.otp}`)
        const pub = spawnSync('npm', publishArgs, {
          cwd: ROOT,
          stdio: 'inherit',
          shell: process.platform === 'win32',
        })
        if (pub.status !== 0) {
          warn(
            `npm publish 未完成（可能是浏览器二次验证超时或未登录）。\n`
            + `GitHub 代码与 Release ${targetTag} 已成功发布！\n`
            + `稍后直接再次运行 \`pnpm run release\` 即可断点续发 ${pkgName}@${targetVersion} 到 npm，不会重复递增版本号。`,
          )
          process.exit(pub.status ?? 1)
        }
        log('npm', `Published live: https://www.npmjs.com/package/${basename(pkgName)}/v/${targetVersion}`)
      }
    }

    log('done', `All release targets completed for ${pkgName}@${targetVersion}!`)
  } finally {
    rmSync(tmpDir, { recursive: true, force: true })
  }
}

await main()

/**
 * Universal Host-Agnostic Workflow Runtime.
 *
 * Powers DeepSeek Harness, Google Antigravity, Claude Code, OpenAI Codex, Grok,
 * and any MCP-compatible AI agent using the exact same `.wf.zip` (and legacy `.jbwf.zip`), JSON graph,
 * `state.yaml`, and `~/.agents/skills` infrastructure — with zero `@deepseek-ai/*`
 * runtime dependencies.
 *
 * @module @minglink/dsh-jailbreak-workflow/universal/runtime
 */

import { randomUUID } from 'node:crypto'
import { EventEmitter } from 'node:events'
import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { getAuthoringSkillSpec } from '../host/authoringSkill.ts'
import { getBoardSkillSpec } from '../host/boardSkill.ts'
import { ModelStore, modelHome } from '../host/models/catalog.ts'
import { ModelExecutor } from '../host/models/executor.ts'
import type { PackDeps } from '../host/pack/exporter.ts'
import { applyPack, inspectPack } from '../host/pack/importer.ts'
import { exportSkill } from '../host/pack/skillExporter.ts'
import { discard, IN_ZIP, newStage } from '../host/pack/staging.ts'
import { RunService } from '../host/runs/service.ts'
import { getRunStateSkillSpec } from '../host/runs/skill.ts'
import { migrateLegacyDataDir } from '../host/store/migrate.ts'
import { memoryMetaFile } from '../host/store/paths.ts'
import {
  createRepository,
  type Outcome,
  type Repository,
  reportProblems,
} from '../host/store/repository.ts'
import {
  createWorkflowToolHandler,
  type JsonValue,
  type WorkflowToolArgs,
} from '../host/tool/handler.ts'
import { checkUpdates, installCatalogPack } from '../host/update/checker.ts'
import { pluginVersion } from '../host/version.ts'
import type { PackApplyResponse, PackMemoryAction, PackSkillAction } from '../shared/pack.ts'
import type { SkillExportResponse } from '../shared/skillPack.ts'
import type { WorkflowDocument } from '../shared/types.ts'
import type {
  UpdateCheckResult,
  UpdateInstallPackRequest,
  UpdateInstallPackResponse,
} from '../shared/update.ts'
import { validateDocument } from '../shared/validate.ts'

export interface UniversalRuntimeOptions {
  /** Data root shared with DeepSeek Harness by default: `~/.dsh/jailbreak-workflow`. */
  dataDir?: string
  /** Workspace root used when compiling runs (`.jailbreak-workflow/runs/<id>`). */
  workspaceDir?: string
  /** Shared cross-agent skills root (`~/.agents/skills`). */
  skillsRoot?: string
  /** Max nodes per workflow (default 2500). */
  maxNodes?: number
  /** Max tool response bytes (default 262144). */
  maxResultBytes?: number
  /** Logical session ID for universal MCP clients (isolated per runtime unless explicitly shared). */
  sessionId?: string
}

export interface StudioChangeEvent {
  kind: 'tool' | 'import' | 'skill'
  action?: string
  workflow?: string
  instance?: string
  at: string
}

export interface ImportPackOptions {
  /** Target workflow name override. Defaults to the pack's suggested name. */
  name?: string
  /** `'new'` (default) or `'merge'` into existing same-named workflow. */
  mode?: 'new' | 'merge'
  /** Strategy for conflicting bundled skills: `'skip'` (default) or `'overwrite'`. */
  skillConflict?: 'skip' | 'overwrite'
  /** Strategy for existing bundled memories: `'use'` (default) or `'copy'`. */
  memoryConflict?: PackMemoryAction
}

export interface ExportSkillOptions {
  workflow: string
  /** Version number; defaults to latest saved version (or creates a snapshot if needed). */
  version?: number
  /** Skill directory name (kebab-case). */
  skillName: string
  /** Short description for SKILL.md frontmatter. */
  description: string
  /** Optional trigger guidance for SKILL.md frontmatter. */
  whenToUse?: string
  /** Target mode: `'install'` writes directly to `~/.agents/skills/<skillName>`. */
  target?: 'install' | 'zip'
  /** Overwrite an existing skill directory when installing. */
  overwrite?: boolean
}

export interface SyncedSkillEntry {
  name: string
  path: string
}

export interface SeedPresetsResult {
  seeded: string[]
  skipped: string[]
}

export interface UniversalRuntime {
  readonly dataDir: string
  readonly workspaceDir: string
  readonly skillsRoot: string
  readonly sessionId: string
  readonly repository: Repository
  readonly runs: RunService
  readonly events: EventEmitter
  readonly maxNodes: number
  readonly maxResultBytes: number
  ensureReady(): Promise<void>
  seedBundledPresets(options?: { force?: boolean }): Promise<SeedPresetsResult>
  callTool(
    args: WorkflowToolArgs,
    override?: { cwd?: string; sessionId?: string },
  ): Promise<JsonValue>
  importPackFile(zipPath: string, options?: ImportPackOptions): Promise<Outcome<PackApplyResponse>>
  exportWorkflowSkill(options: ExportSkillOptions): Promise<Outcome<SkillExportResponse>>
  syncBuiltInSkills(): Promise<SyncedSkillEntry[]>
  checkUpdates(options?: { force?: boolean }): Promise<UpdateCheckResult>
  installOfficialPack(
    request: UpdateInstallPackRequest,
  ): Promise<Outcome<UpdateInstallPackResponse>>
}

const MUTATING_ACTIONS = new Set([
  'create',
  'write_node',
  'set_label',
  'delete_node',
  'connect',
  'disconnect',
  'rename_workflow',
  'delete_workflow',
  'save_as_template',
  'configure',
  'write_resource',
  'compile',
  'state',
])

export function defaultDataDir(): string {
  const env = process.env.JAILBREAK_WORKFLOW_DATA_DIR?.trim()
  if (env) return resolve(env)
  return join(homedir(), '.dsh', 'jailbreak-workflow')
}

export function defaultSkillsRoot(): string {
  const env = process.env.JAILBREAK_WORKFLOW_SKILLS_DIR?.trim()
  if (env) return resolve(env)
  return join(homedir(), '.agents', 'skills')
}

/** @deprecated No presets are bundled. Retained for older desktop integrations. */
export function bundledPresetsDir(): string | null {
  return null
}

export function createUniversalRuntime(options: UniversalRuntimeOptions = {}): UniversalRuntime {
  const dataDir = resolve(options.dataDir ?? defaultDataDir())
  const workspaceDir = resolve(options.workspaceDir ?? process.cwd())
  const skillsRoot = resolve(options.skillsRoot ?? defaultSkillsRoot())
  const maxNodes = options.maxNodes ?? 2500
  const maxResultBytes = options.maxResultBytes ?? 262_144
  const sessionId = options.sessionId ?? `desktop-${randomUUID()}`
  const events = new EventEmitter()

  const validate = (document: WorkflowDocument, workflow: string) =>
    reportProblems(
      validateDocument(document, {
        workflowName: workflow,
        maxNodes,
        hasMemory: (id) => existsSync(memoryMetaFile(dataDir, id)),
      }),
    )

  const repository = createRepository({ dataDir, validate })
  const runs = new RunService({
    models: new ModelExecutor(new ModelStore(modelHome(dataDir)), dataDir),
    dataDir: () => dataDir,
    validate,
  })

  const handler = createWorkflowToolHandler({
    repository,
    dataDir: () => dataDir,
    maxResultBytes: () => maxResultBytes,
    runs,
  })

  const packDeps = (): PackDeps => ({
    dataDir,
    repository,
    skillsRoot,
    plugin: pluginVersion(),
    validate,
  })

  const emitChange = (event: Omit<StudioChangeEvent, 'at'>): void => {
    events.emit('change', { ...event, at: new Date().toISOString() } satisfies StudioChangeEvent)
  }

  const runtime: UniversalRuntime = {
    dataDir,
    workspaceDir,
    skillsRoot,
    sessionId,
    maxNodes,
    maxResultBytes,
    repository,
    runs,
    events,

    async ensureReady(): Promise<void> {
      if (process.env.VITEST === undefined) {
        await migrateLegacyDataDir(dataDir).catch(() => {})
      }
      await repository.ensureLayout()
    },

    // Compatibility for hosts calling the pre-1.2 initialization API. Never scan legacy presets.
    async seedBundledPresets(): Promise<SeedPresetsResult> {
      await runtime.ensureReady()
      return { seeded: [], skipped: [] }
    },

    async callTool(args, override): Promise<JsonValue> {
      const cwd = override?.cwd ?? workspaceDir
      const id = override?.sessionId ?? sessionId
      const result = await handler(args, {
        agent: { session: { header: { id, cwd } } },
      })
      if (MUTATING_ACTIONS.has(args.action)) {
        emitChange({
          kind: 'tool',
          action: args.action,
          ...(args.workflow ? { workflow: args.workflow } : {}),
          ...(args.instance ? { instance: args.instance } : {}),
        })
      }
      return result
    },

    async importPackFile(zipPath, opts = {}): Promise<Outcome<PackApplyResponse>> {
      const resolvedPath = resolve(workspaceDir, zipPath)
      let bytes: Buffer
      try {
        bytes = await readFile(resolvedPath)
      } catch (err) {
        return {
          ok: false,
          error: {
            code: 'not_found',
            message: `Cannot read pack file ${resolvedPath}: ${err instanceof Error ? err.message : String(err)}`,
          },
        }
      }

      const stage = await newStage(dataDir)
      try {
        await writeFile(join(stage.dir, IN_ZIP), bytes)
        const deps = packDeps()
        const preview = await inspectPack(deps, { token: stage.token, cwd: workspaceDir })
        if (!preview.ok) return preview

        const skills: Record<string, PackSkillAction> = {}
        for (const s of preview.result.skills) {
          if (s.state === 'new') skills[s.name] = 'install'
          else if (s.state === 'same') skills[s.name] = 'skip'
          else skills[s.name] = opts.skillConflict ?? 'skip'
        }

        const memories: Record<string, PackMemoryAction> = {}
        for (const m of preview.result.memories) {
          memories[m.id] = opts.memoryConflict ?? 'use'
        }

        const mode = opts.mode ?? 'new'
        const name =
          opts.name ?? (mode === 'merge' ? preview.result.name : preview.result.suggested)

        const applied = await applyPack(deps, {
          token: stage.token,
          mode,
          name,
          skills,
          memories,
        })
        if (applied.ok) {
          emitChange({ kind: 'import', workflow: applied.result.name })
        }
        return applied
      } finally {
        await discard(dataDir, stage.token).catch(() => {})
      }
    },

    async exportWorkflowSkill(opts): Promise<Outcome<SkillExportResponse>> {
      const versions = await repository.listVersions(opts.workflow)
      if (!versions.ok) return versions
      let versionNum = opts.version
      if (versionNum === undefined) {
        const latest = versions.result.at(-1)
        if (latest !== undefined) {
          versionNum = latest.n
        } else {
          const saved = await repository.saveVersion(
            opts.workflow,
            'auto snapshot for skill export',
          )
          if (!saved.ok) return saved
          versionNum = saved.result.n
        }
      }

      const res = await exportSkill(packDeps(), {
        name: opts.workflow,
        version: versionNum,
        target: opts.target ?? 'install',
        replace: opts.overwrite ?? true,
        meta: {
          name: opts.skillName,
          description: opts.description,
          ...(opts.whenToUse ? { whenToUse: opts.whenToUse } : {}),
        },
        pack: [],
        cwd: workspaceDir,
      })
      if (res.ok) {
        emitChange({ kind: 'skill', workflow: opts.workflow })
      }
      return res
    },

    async syncBuiltInSkills(): Promise<SyncedSkillEntry[]> {
      const specs = [getAuthoringSkillSpec(), getRunStateSkillSpec(), getBoardSkillSpec()]
      const installed: SyncedSkillEntry[] = []
      for (const spec of specs) {
        const dir = join(skillsRoot, spec.name)
        await mkdir(dir, { recursive: true })
        const filePath = join(dir, 'SKILL.md')
        const doc = [
          '---',
          `name: ${spec.name}`,
          `description: ${JSON.stringify(spec.description)}`,
          '---',
          '',
          `> **When to use**: ${spec.whenToUse}`,
          '',
          spec.content,
        ].join('\n')
        await writeFile(filePath, doc, 'utf8')
        installed.push({ name: spec.name, path: filePath })
      }
      emitChange({ kind: 'skill' })
      return installed
    },

    async checkUpdates(updateOpts = {}): Promise<UpdateCheckResult> {
      await runtime.ensureReady()
      return checkUpdates(
        {
          dataDir,
          repository,
          currentVersion: pluginVersion(),
        },
        updateOpts,
      )
    },

    async installOfficialPack(
      request: UpdateInstallPackRequest,
    ): Promise<Outcome<UpdateInstallPackResponse>> {
      await runtime.ensureReady()
      const outcome = await installCatalogPack(
        {
          dataDir,
          repository,
          packDeps,
          currentVersion: pluginVersion(),
        },
        request,
      )
      if (outcome.ok) {
        emitChange({ kind: 'import', workflow: outcome.result.name })
      }
      return outcome
    },
  }
  return runtime
}

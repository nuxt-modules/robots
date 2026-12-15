import type { FileAfterParseHook } from '@nuxt/content'
import type { NuxtPage } from 'nuxt/schema'
import type { Arrayable, AutoI18nConfig, NuxtRobotsRuntimeConfig, RobotsGroupInput, RobotsGroupResolved } from './util'
import { existsSync, readFileSync } from 'node:fs'
import fsp, { readFile } from 'node:fs/promises'
import { relative } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import {
  addImports,
  addNitroPlugin,
  addPlugin,
  addPrerenderRoutes,
  addServerHandler,
  addServerImports,
  addServerTemplate,
  createResolver,
  defineNuxtModule,
  extendRouteRules,
  hasNuxtModule,
  importModule,
  resolveModule,
} from '@nuxt/kit'
import { updateSiteConfig, useSiteConfig } from 'nuxt-site-config/kit'
import { setupNitroRuntimeCompatibility, setupRuntimeAliases, useModuleLogger } from 'nuxtseo-shared/kit'
import { withoutTrailingSlash, withTrailingSlash } from 'ufo'
import { AiBots, AiTrainingBots, NonHelpfulBots } from './const.ts'
import { assertContentSignalHeaderBudget, countStaticHeaderRules, mergeContentSignalHeaders, pickContentSignalHeaderRules } from './content-signal-headers.ts'
import { setupDevToolsUI } from './devtools.ts'
import { applyRobotsHeaderRouteRules, findRobotsHeader, resolveRobotsHeaderRules } from './header-rules.ts'
import { mapPathForI18nPages, resolveI18nConfig, splitPathForI18nLocales } from './i18n.ts'
import { isNuxtGenerate, resolveContentProvider, resolveNitroPreset } from './kit.ts'
import { registerTypeTemplates } from './templates.ts'
import {
  asArray,
  normaliseRobotsRouteRule,
  normalizeGroup,
  parseRobotsTxt,
  resolveContentSignalHeader,
  ROBOT_DIRECTIVE_VALUES,
  robotsDirectivesFromObject,
  validateRobots,
  wildcardBlocksAllPaths,
} from './util.ts'

// Re-export runtime types used in type augmentation templates
export type {
  HookRobotsConfigContext,
  HookRobotsTxtContext,
  PatternMapValue,
  RobotsContext,
  RobotsRouteRuleConfig,
  RobotsValue,
} from './runtime/types'

export interface ModuleOptions {
  /**
   * Whether the robots.txt should be generated.
   *
   * @default true
   */
  enabled: boolean
  /**
   * Add the `X-Robots-Tag` header.
   * Set to `false` to disable both automatic headers.
   *
   * @default true
   */
  header: boolean
  /**
   * Publish an eligible site-wide policy as a `Content-Signal` header.
   * Requires `header` to be enabled.
   *
   * @default false
   */
  contentSignalHeader?: boolean
  /**
   * Should a `<meta name="robots" content="<>">` tag be added to the head.
   *
   * @default true
   */
  metaTag: boolean
  /**
   * Path to the sitemaps, if it exists.
   * Will automatically be resolved as an absolute path.
   *
   * @default []
   */
  sitemap: Arrayable<string>
  /**
   * Paths to add to the robots.txt with the allow keyword.
   *
   * @default []
   */
  allow: Arrayable<string>
  /**
   * Paths to add to the robots.txt with the disallow keyword.
   *
   * @default []
   */
  disallow: Arrayable<string>
  /**
   * Define more granular rules for the robots.txt. Each stack is a set of rules for specific user agent(s).
   *
   * @default []
   * @example [
   *    {
   *    userAgents: ['AdsBot-Google-Mobile', 'AdsBot-Google-Mobile-Apps'],
   *    disallow: ['/admin'],
   *    allow: ['/admin/login'],
   *    },
   *  ]
   */
  groups: RobotsGroupInput[]
  /**
   * The value to use when the site is indexable.
   *
   * @default 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1'
   */
  robotsEnabledValue: string
  /**
   * The value to use when the site is not indexable.
   *
   * @default 'noindex, nofollow'
   */
  robotsDisabledValue: string
  /**
   * @deprecated Explicitly add paths to your robots.txt with the `allow` and `disallow` options.
   *
   * Should route rules which disallow indexing be added to the `/robots.txt` file.
   *
   * @default false
   */
  disallowNonIndexableRoutes: boolean
  /**
   * Specify a robots.txt path to merge the config from, relative to the root directory.
   *
   * When set to `true`, the default path of `<publicDir>/robots.txt` will be used.
   *
   * When set to `false`, no merging will occur.
   *
   * @default true
   */
  mergeWithRobotsTxtPath: boolean | string
  /**
   * Blocks bots that don't benefit our SEO and are known to cause issues.
   *
   * @default false
   */
  blockNonSeoBots: boolean
  /**
   * Blocks all listed AI crawlers with true, or training tokens with 'training'.
   * Dedicated AI search and user-directed retrieval agents are excluded from 'training'.
   * Google-Extended also controls Gemini grounding.
   *
   * @default false
   */
  blockAiBots: boolean | 'training'
  /**
   * Give each crawler its own page rule from the robots.txt groups that name it.
   *
   * By default, robots.txt makes a page `noindex` only when it blocks the path for every group,
   * `*` and named. Then every crawler gets the same page rule, and caches can share the page.
   *
   * When enabled, the rule depends on the request `User-Agent` header, and the response gets
   * `Vary: User-Agent`. A CDN can then keep a copy for each `User-Agent` value, and some CDNs
   * ignore `Vary`. On `swr`, `cache` and `isr` routes, the meta tag uses the rule for the crawlers
   * that robots.txt allows, and only the header changes for each crawler.
   *
   * @default false
   */
  pageRulesByUserAgent?: boolean
  /**
   * Override the auto i18n configuration.
   */
  autoI18n?: false | AutoI18nConfig
  /**
   * Configure the Cache-Control header for the robots.txt file. Providing false will set the header to 'no-store'.
   *
   * @default max-age=14400, must-revalidate
   */
  cacheControl?: string | false
  /**
   * Disabled the Frontmatter Nuxt Content integration.
   */
  disableNuxtContentIntegration?: boolean
  /**
   * Whether the robots.txt file should be generated. Useful to disable when running your app with a base URL.
   *
   * @default true
   */
  robotsTxt?: boolean
  /**
   * Enables debug logs and a debug endpoint.
   *
   * @default false
   */
  debug: boolean
  /**
   * Should the robots.txt display credits for the module.
   *
   * @default true
   */
  credits: boolean
  /**
   * Enable bot detection plugin.
   * When disabled, no bot detection is performed.
   *
   * @default true
   */
  botDetection?: boolean
}

export interface ResolvedModuleOptions extends ModuleOptions {
  sitemap: string[]
  disallow: string[]
}

export interface ModuleHooks {
  'robots:config': (config: ResolvedModuleOptions) => Promise<void> | void
}

export interface ModulePublicRuntimeConfig {
  ['nuxt-robots']: Omit<ResolvedModuleOptions, 'groups'>
}

export default defineNuxtModule<ModuleOptions>({
  meta: {
    name: '@nuxtjs/robots',
    compatibility: {
      nuxt: '^4.6.0 || ^5.0.0-0',
    },
    configKey: 'robots',
  },
  moduleDependencies: {
    '@nuxtjs/i18n': {
      version: '>=8',
      optional: true,
    },
    'nuxt-i18n-micro': {
      version: '>=1',
      optional: true,
    },
    // Keep package-relative resolution until the minimum Nuxt version includes this fix:
    // https://github.com/nuxt/nuxt/pull/36542
    [fileURLToPath(import.meta.resolve('nuxt-site-config'))]: {
      version: '>=5.0.0',
    },
    '@nuxt/content': {
      version: '>=3',
      optional: true,
    },
    '@harlan-zw/comark-content': {
      version: '>=0.1.2',
      optional: true,
    },
  },
  defaults: {
    enabled: true,
    credits: true,
    debug: false,
    allow: [],
    disallow: [],
    sitemap: [],
    groups: [],
    blockNonSeoBots: false,
    pageRulesByUserAgent: false,
    mergeWithRobotsTxtPath: true,
    header: true,
    contentSignalHeader: false,
    metaTag: true,
    cacheControl: 'max-age=14400, must-revalidate',
    robotsEnabledValue: ROBOT_DIRECTIVE_VALUES.enabled,
    robotsDisabledValue: ROBOT_DIRECTIVE_VALUES.disabled,
    disallowNonIndexableRoutes: false,
    robotsTxt: true,
    botDetection: true,
  },
  async setup(config, nuxt) {
    const { resolve } = createResolver(import.meta.url)
    const { version } = JSON.parse(await readFile(resolve('../package.json'), 'utf8'))
    const logger = useModuleLogger('@nuxt/robots', config, nuxt)
    setupRuntimeAliases({
      namespace: '#robots',
      app: resolve(config.enabled === false
        ? './runtime/app/disabled'
        : config.botDetection ? './runtime/app' : './runtime/app/bot-disabled'),
      server: resolve(config.enabled === false
        ? './runtime/server/disabled'
        : config.botDetection ? './runtime/server' : './runtime/server/bot-disabled'),
    }, nuxt)
    nuxt.options.alias['#robots'] = resolve('./runtime')
    if (config.enabled === false) {
      logger.debug('The module is disabled, skipping setup.')
      // need to mock the composables to allow module still to work when disabled
      addImports(['useRobotsRule', 'useBotDetection'].map(name => ({ name, from: '#robots/app' })))
      addServerImports([
        'getPathRobotConfig',
        'getSiteRobotConfig',
        'getBotDetection',
        'isBot',
        'getBotInfo',
      ].map(name => ({ name, from: '#robots/server' })))
      return
    }
    const nitroCompatibility = setupNitroRuntimeCompatibility(nuxt)
    const isNitro3 = nitroCompatibility._tag === 'nitro-v3'

    addServerTemplate({
      filename: '#nuxt-robots/ssr-default.mjs',
      getContents: () => `export const ROBOTS_SSR_DEFAULT = ${!isNitro3 && nuxt.options.ssr !== false}`,
    })
    if (!isNitro3) {
      nuxt.options.nitro.externals ||= {}
      nuxt.options.nitro.externals.inline ||= []
      nuxt.options.nitro.externals.inline.push(resolve('./runtime'))
    }
    else if ((nuxt.options.nitro as { noExternals?: boolean | (string | RegExp)[] }).noExternals !== true) {
      const nitro = nuxt.options.nitro as { noExternals?: boolean | (string | RegExp)[] }
      const inline = Array.isArray(nitro.noExternals)
        ? nitro.noExternals
        : []
      if (!inline.includes('@nuxtjs/robots'))
        inline.push('@nuxtjs/robots')
      nitro.noExternals = inline
    }

    if (isNitro3) {
      // Nitro 3 treats a scalar false rule as deletion. Preserve the module's boolean meaning.
      const unregister = nuxt.hooks.afterEach(({ name, args }) => {
        if (name !== 'nitro:config')
          return
        const nitroConfig = args[0] as typeof nuxt.options.nitro
        for (const rules of Object.values(nitroConfig.routeRules || {})) {
          if (typeof rules.robots === 'boolean') {
            rules.robots = {
              indexable: rules.robots,
              rule: rules.robots ? config.robotsEnabledValue : config.robotsDisabledValue,
            }
          }
        }
      })
      nuxt.hook('close', unregister)
    }

    // Route rule matching strips locale prefixes. Apps without i18n get an identity function and no i18n runtime code.
    addServerTemplate({
      filename: '#nuxt-robots/i18n.mjs',
      getContents: () => hasNuxtModule('@nuxtjs/i18n', nuxt) || nuxt.options.runtimeConfig.public.i18n
        ? `export { withoutLocalePrefix } from ${JSON.stringify(resolve('./runtime/server/util/withoutLocalePrefix'))}`
        : 'export const withoutLocalePrefix = path => path',
    })

    // Allow `definePageMeta({ robots: false })` to set per-page robots rules
    nuxt.options.experimental.extraPageMetaExtractionKeys = nuxt.options.experimental.extraPageMetaExtractionKeys || []
    if (!nuxt.options.experimental.extraPageMetaExtractionKeys.includes('robots'))
      nuxt.options.experimental.extraPageMetaExtractionKeys.push('robots')

    let pages: NuxtPage[] = []
    nuxt.hook('pages:resolved', (resolved) => {
      pages = resolved
    })
    addServerTemplate({
      filename: '#nuxt-robots/page-meta.mjs',
      getContents: async () => {
        // Later route hooks can localize or replace records before the server template is read.
        const hasRobots = (entries: typeof pages): boolean => entries.some(page => page.meta?.robots != null || (page.children && hasRobots(page.children)))
        if (!hasRobots(pages))
          return 'export const pageMetaMatchers = []'
        // Compile with the app's router so custom, optional and repeatable params keep their semantics.
        const nuxtEntry = resolveModule('nuxt', {
          url: pathToFileURL(`${nuxt.options.rootDir}/package.json`),
        })
        interface RouteRecord { path: string, name: string, meta: Record<string, unknown>, children?: RouteRecord[], alias?: string | string[] }
        interface Matcher { re: RegExp, record: RouteRecord, parent?: Matcher }
        const { createRouterMatcher } = await importModule<{
          createRouterMatcher: (routes: RouteRecord[], options: { sensitive?: boolean, strict?: boolean, end?: boolean }) => { getRoutes: () => Matcher[] }
        }>('vue-router', {
          url: pathToFileURL(nuxtEntry),
        })
        let nextName = 0
        const records = (entries: typeof pages): RouteRecord[] => entries.map(page => ({
          path: page.path,
          name: String(nextName++),
          meta: page.meta || {},
          alias: page.alias || [],
          children: page.children
            ? records(page.children)
            : undefined,
        }))
        const { sensitive, strict, end } = nuxt.options.router.options
        const matcher = createRouterMatcher(records(pages), {
          ...(sensitive === undefined
            ? {}
            : { sensitive }),
          ...(strict === undefined
            ? {}
            : { strict }),
          ...(end === undefined
            ? {}
            : { end }),
        })
        const pageMetaMatchers = matcher.getRoutes().map((route) => {
          let robots: unknown
          for (let current: Matcher | undefined = route; current; current = current.parent) {
            if (current.record.meta.robots != null) {
              robots = current.record.meta.robots
              break
            }
          }
          return { source: route.re.source, flags: route.re.flags, robots }
        })
        return `export const pageMetaMatchers = ${JSON.stringify(pageMetaMatchers)}.map(route => ({ ...route, re: new RegExp(route.source, route.flags) }))`
      },
    })

    if (nuxt.options.app.baseURL?.length > 1 && config.robotsTxt) {
      logger.error(`You are not allowed to generate a robots.txt with a base URL, please set \`{ robots: { robotsTxt: false } }\` in your nuxt.config.`)
      config.robotsTxt = false
    }

    const resolvedAutoI18n = typeof config.autoI18n === 'boolean'
      ? false
      : (config.autoI18n || await resolveI18nConfig())

    if (config.blockNonSeoBots) {
      // credits to yoast.com/robots.txt
      config.groups.push({
        userAgent: NonHelpfulBots,
        comment: ['Block non helpful bots'],
        disallow: ['/'],
      })
    }

    if (config.blockAiBots) {
      config.groups.push({
        userAgent: config.blockAiBots === 'training'
          ? AiTrainingBots
          : AiBots,
        comment: ['Block AI Crawlers'],
        disallow: ['/'],
      })
    }

    if (config.metaTag) {
      addPlugin({
        mode: 'server',
        src: resolve('./runtime/app/plugins/robot-meta.server'),
      })
    }

    if (config.robotsTxt && config.mergeWithRobotsTxtPath !== false) {
      let usingRobotsTxtPath = ''
      let robotsTxt: boolean | string = false
      const publicRobotsTxtPath = resolve(nuxt.options.rootDir, nuxt.options.dir.public, 'robots.txt')
      const validPaths = [
        // public/robots.txt - This is the default, we need to move this to avoid issues
        publicRobotsTxtPath,
        // assets/robots.txt
        resolve(nuxt.options.srcDir, nuxt.options.dir.assets, 'robots.txt'),
        // public/_robots.txt
        resolve(nuxt.options.rootDir, nuxt.options.dir.public, '_robots.txt'),
        // public/_dir/robots.txt
        resolve(nuxt.options.rootDir, nuxt.options.dir.public, '_dir', 'robots.txt'),
        // pages/_dir/robots.txt
        resolve(nuxt.options.srcDir, nuxt.options.dir.pages, '_dir', 'robots.txt'),
        // pages/robots.txt
        resolve(nuxt.options.srcDir, nuxt.options.dir.pages, 'robots.txt'),
        // robots.txt
        resolve(nuxt.options.rootDir, 'robots.txt'),
      ]
      // we're going to check if a robots.txt is present, if so we can disable this module by default
      if (config.mergeWithRobotsTxtPath === true) {
        for (const path of validPaths) {
          robotsTxt = await fsp.readFile(path, { encoding: 'utf-8' }).catch(() => false)
          if (robotsTxt) {
            usingRobotsTxtPath = path
            break
          }
        }
      }
      else {
        const customPath = resolve(nuxt.options.rootDir, config.mergeWithRobotsTxtPath)
        if (!(await fsp.stat(customPath).catch(() => false))) {
          logger.error(`You provided an invalid \`mergeWithRobotsTxtPath\`, the file does not exist: ${customPath}.`)
        }
        else {
          usingRobotsTxtPath = customPath
          robotsTxt = await fsp.readFile(customPath, { encoding: 'utf-8' })
        }
      }
      if (typeof robotsTxt === 'string') {
        const path = relative(nuxt.options.rootDir, usingRobotsTxtPath)
        logger.debug(`A robots.txt file was found at \`./${path}\`, merging config.`)
        const parsedRobotsTxt = parseRobotsTxt(robotsTxt)
        const { errors, warnings } = validateRobots(parsedRobotsTxt)
        for (const warning of warnings)
          logger.warn(`\`./${path}\`: ${warning}`)
        if (errors.length > 0) {
          logger.error(`The \`./${path}\` file contains errors:`)
          for (const error of errors)
            logger.log(` - ${error}`)
          logger.log('')
        }
        // check if the robots.txt is blocking indexing
        if (wildcardBlocksAllPaths(parsedRobotsTxt.groups)) {
          logger.warn(`The \`./${path}\` is blocking indexing for all environments.`)
          logger.info('It\'s recommended to use the \`indexable\` Site Config to toggle this instead.')
        }
        config.groups.push(...parsedRobotsTxt.groups)
        const host = parsedRobotsTxt.groups.map(g => g.host).filter(Boolean)[0]
        if (host) {
          updateSiteConfig({
            _context: usingRobotsTxtPath,
            url: host,
          })
        }
        // merge in with config
        config.sitemap = [
          ...new Set([
            ...asArray(config.sitemap),
            ...parsedRobotsTxt.sitemaps,
          ]),
        ]
        const movedRobotsTxtPath = resolve(nuxt.options.rootDir, nuxt.options.dir.public, '_robots.txt')
        // never replace a different `_robots.txt`, the user would lose its rules
        if (usingRobotsTxtPath === publicRobotsTxtPath && existsSync(movedRobotsTxtPath) && readFileSync(movedRobotsTxtPath, 'utf-8') !== robotsTxt) {
          logger.warn('Your `./public/robots.txt` was not moved, because `./public/_robots.txt` already exists with different rules.')
          logger.info('Until you fix this, `/robots.txt` serves `./public/robots.txt` as a static file. The generated rules are not served.')
          logger.info('To fix this, merge the rules into `./public/_robots.txt`, then delete `./public/robots.txt`.')
        }
        else if (usingRobotsTxtPath === publicRobotsTxtPath) {
          // we need to move their robots.txt to _robots.txt
          await fsp.rename(usingRobotsTxtPath, movedRobotsTxtPath)
          logger.warn('Your robots.txt file was moved to `./public/_robots.txt` to avoid conflicts.')
          const extraPaths: string[] = []
          // use validPaths
          for (const path of validPaths) {
            if (path !== usingRobotsTxtPath)
              extraPaths.push(` - ./${relative(nuxt.options.rootDir, path)}`)
          }
          logger.info(`The following paths are also valid for your robots.txt:\n${extraPaths.join('\n')}\n`)
        }
      }
    }

    const nitroPreset = resolveNitroPreset(nuxt.options.nitro)
    const contentProvider = await resolveContentProvider(nuxt)
    const isNuxtContentV3 = contentProvider._tag === 'NuxtContent' && contentProvider.version === 3
    const isComarkContent = contentProvider._tag === 'Comark'
    // comark-content fires the same build hook with the same context shape, so the
    // frontmatter mapping is identical.
    if (!config.disableNuxtContentIntegration && (isNuxtContentV3 || isComarkContent)) {
      nuxt.hooks.hook('content:file:afterParse' as any, (ctx: FileAfterParseHook) => {
        if (ctx.content.robots != null) {
          let rule = ctx.content.robots
          if (typeof rule === 'boolean') {
            rule = rule ? config.robotsEnabledValue : config.robotsDisabledValue
          }
          else if (typeof rule === 'object' && rule !== null) {
            rule = robotsDirectivesFromObject(rule).join(', ') || config.robotsEnabledValue
          }
          // add route rule for the path
          ;(ctx.content as any).seo = (ctx.content as any).seo || {}
          ;(ctx.content as any).seo.robots = rule
        }
      })
    }

    nuxt.hook('nitro:build:public-assets', (nitro: any) => {
      nitro.hooks.hook('close', async () => {
        const outputPath = resolve(nitro.options.output.publicDir, '_robots.txt')
        if (await fsp.stat(outputPath).catch(() => false)) {
          await fsp.unlink(outputPath)
          logger.debug('Deleted _robots.txt from output')
        }
      })
    })

    nuxt.hook('modules:done', async () => {
      config.sitemap = asArray(config.sitemap)
      config.disallow = asArray(config.disallow)
      config.allow = asArray(config.allow)
      // make sure any groups have a user agent, if not we set it to *
      config.groups = config.groups.map(normalizeGroup)
      // find an existing stack with a user agent that is equal to "['*']"
      const existingGroup = (config.groups as RobotsGroupResolved[]).find(stack => stack.userAgent.length === 1 && stack.userAgent[0] === '*')
      if (existingGroup) {
        // we'll just add the disallow, allow to the existing stack
        existingGroup.disallow = [
          ...new Set([
            ...(existingGroup.disallow || []),
            ...config.disallow,
          ]),
        ]
        if (existingGroup.disallow.length > 1) {
          // remove any empty disallows
          existingGroup.disallow = existingGroup.disallow.filter(disallow => disallow !== '')
        }
        existingGroup.allow = [
          ...new Set([
            ...(existingGroup.allow || []),
            ...config.allow,
          ]),
        ]
      }
      else {
        // otherwise make a new stack
        config.groups.unshift({
          userAgent: ['*'],
          disallow: config.disallow.length > 0
            ? config.disallow
            : [''],
          allow: config.allow,
        } as RobotsGroupResolved)
      }

      // @ts-expect-error runtime type
      await nuxt.hooks.callHook('robots:config', config)

      // a route rule that sets the header is that route's robots rule
      applyRobotsHeaderRouteRules(nuxt.options.routeRules || {})
      applyRobotsHeaderRouteRules(nuxt.options.nitro.routeRules || {})

      // convert robot routeRules to header routeRules for static hosting
      if (config.header) {
        const noIndexPaths = [
          withoutTrailingSlash(nuxt.options.app.buildAssetsDir),
          `${nuxt.options.app.buildAssetsDir}**`,
        ]
        for (const path of noIndexPaths) {
          extendRouteRules(path, { robots: 'noindex' }, { override: true })
        }
        const headerRules = resolveRobotsHeaderRules({
          routeRules: nuxt.options.routeRules || {},
          indexable: (typeof useSiteConfig().indexable !== 'undefined'
            ? String(useSiteConfig().indexable) === 'true'
            : useSiteConfig().env === 'production')
          && !wildcardBlocksAllPaths(config.groups),
          robotsEnabledValue: config.robotsEnabledValue,
          robotsDisabledValue: config.robotsDisabledValue,
          buildAssetsDir: nuxt.options.app.buildAssetsDir,
        })
        for (const [route, rule] of Object.entries(headerRules)) {
          // Reuse the configured header name. A static host would send two differently cased headers.
          const headerName = findRobotsHeader(nuxt.options.routeRules?.[route]?.headers)?.key || 'X-Robots-Tag'
          extendRouteRules(route, {
            headers: {
              [headerName]: rule,
            },
          }, { override: true })
        }
      }

      const extraDisallows = new Set<string>()
      if (config.disallowNonIndexableRoutes) {
        // iterate the route rules and add any non indexable rules to disallow
        Object.entries(nuxt.options.routeRules || {}).forEach(([route, rules]) => {
          if (!rules || route === withoutTrailingSlash(nuxt.options.app.buildAssetsDir) || route === `${nuxt.options.app.buildAssetsDir}**`)
            return
          const url = route.split('/').map(segment => segment.startsWith(':')
            ? '*'
            : segment).join('/')
          const robotsRule = normaliseRobotsRouteRule(rules)
          if (robotsRule && !robotsRule.allow) {
            // single * is supported but ignored
            extraDisallows.add(url.replaceAll('**', '*'))
          }
        })
      }
      // merge into first group with wildcard user agent
      const firstGroup = (config.groups as RobotsGroupResolved[]).find(group => group.userAgent.includes('*'))
      if (firstGroup) {
        firstGroup.disallow = [
          ...new Set([
            ...(firstGroup.disallow || []),
            ...extraDisallows,
          ]),
        ]
      }

      if (resolvedAutoI18n && resolvedAutoI18n.locales && resolvedAutoI18n.strategy !== 'no_prefix') {
        const i18n = resolvedAutoI18n as any
        for (const group of config.groups.filter(g => !g._skipI18n)) {
          group.allow = asArray(group.allow || []).map((path) => {
            if (typeof path !== 'string')
              return path
            return mapPathForI18nPages(path, i18n) || splitPathForI18nLocales(path, i18n)
          }).flat()
          group.disallow = asArray(group.disallow || []).map((path) => {
            if (typeof path !== 'string')
              return path
            return mapPathForI18nPages(path, i18n) || splitPathForI18nLocales(path, i18n)
          }).flat()
        }
      }

      const groups = config.groups.map(normalizeGroup)
      const pathsToCheck = [
        withoutTrailingSlash(nuxt.options.app.buildAssetsDir),
        nuxt.options.app.buildAssetsDir,
        '/api',
        '/api/',
      ]
      for (const p of pathsToCheck) {
        if (groups.some(g => g.disallow.includes(p))) {
          logger.warn(`You have disallowed robots accessing \`${withTrailingSlash(p)}**\`, this may prevent your site from being indexed correctly.`)
        }
      }

      const publicRobotsConfig: Omit<NuxtRobotsRuntimeConfig, 'groups'> = {
        version: version || '',
        debug: config.debug,
        credits: config.credits,
        sitemap: config.sitemap,
        header: config.header,
        contentSignalHeader: config.header && config.contentSignalHeader === true
          ? resolveContentSignalHeader(groups)
          : undefined,
        robotsEnabledValue: config.robotsEnabledValue,
        robotsDisabledValue: config.robotsDisabledValue,
        cacheControl: config.cacheControl ?? 'max-age=14400, must-revalidate',
        botDetection: config.botDetection ?? true,
        pageRulesByUserAgent: config.pageRulesByUserAgent === true,
      }
      nuxt.options.runtimeConfig['nuxt-robots'] = { ...publicRobotsConfig, groups } as any
      nuxt.options.runtimeConfig.public['nuxt-robots'] = publicRobotsConfig as any
    })

    registerTypeTemplates({ nitroCompatibility })

    nuxt.hook('nitro:build:before', (nitro) => {
      if (!String(nitro.options.preset).startsWith('cloudflare'))
        return
      let budget: { _tag: 'Unchanged' } | { _tag: 'Added', path: string } = { _tag: 'Unchanged' }
      // Hook observers run after all compiled hooks. AI Ready can trim discovery rules first.
      nitro.hooks.afterEach((hook) => {
        if (hook.name === 'compiled' && budget._tag === 'Added')
          assertContentSignalHeaderBudget(readFileSync(budget.path, 'utf8'))
      })
      nitro.hooks.hook('compiled', async () => {
        const policy = (nitro.options.runtimeConfig['nuxt-robots'] as unknown as NuxtRobotsRuntimeConfig).contentSignalHeader
        if (!policy)
          return
        const base = nitro.options.baseURL === '/'
          ? ''
          : withoutTrailingSlash(nitro.options.baseURL || '')
        // Cloudflare reads headers at the asset root, above an application's base directory.
        const assetRoot = String(nitro.options.preset).includes('pages')
          ? nitro.options.output.dir
          : resolve(nitro.options.output.publicDir, ...base.split('/').filter(Boolean).map(() => '..'))
        const path = resolve(assetRoot, '_headers')
        const publicPath = resolve(nitro.options.output.publicDir, '_headers')
        const readHeaders = (file: string) => readFile(file, 'utf8').catch((error: NodeJS.ErrnoException) => {
          if (error.code === 'ENOENT')
            return ''
          throw error
        })
        const original = await readHeaders(path)
        const nested = publicPath === path
          ? ''
          : await readHeaders(publicPath)
        // Only import policy directives from outside the asset root.
        const contents = [
          original,
          pickContentSignalHeaderRules(nested),
        ].filter(Boolean).join('\n\n')
        const pattern = `${base}/*`
        const merged = mergeContentSignalHeaders(contents, pattern, policy, null)
        if (countStaticHeaderRules(contents) <= 100 && countStaticHeaderRules(merged) > 100)
          budget = { _tag: 'Added', path }
        if (merged !== original)
          await fsp.writeFile(path, merged)
        if (nested)
          await fsp.rm(publicPath)
      })
    })

    // only prerender for `nuxi generate`
    const isFirebase = nitroPreset === 'firebase'
    // @ts-expected-error nuxt 3
    if ((isNuxtGenerate() || isFirebase) && config.robotsTxt) {
      addPrerenderRoutes('/robots.txt')
      if (isFirebase)
        logger.info('Firebase does not support dynamic robots.txt files. Prerendering /robots.txt.')
    }

    addImports(['useRobotsRule', 'useBotDetection'].map(name => ({ name, from: '#robots/app' })))

    if (config.robotsTxt) {
      // add robots.txt server handler
      addServerHandler({
        route: '/robots.txt',
        handler: resolve('./runtime/server/routes/robots-txt'),
      })
    }
    // add robots HTTP header handler
    addServerHandler({
      middleware: true,
      handler: resolve('./runtime/server/middleware/injectContext'),
    })
    addNitroPlugin(resolve('./runtime/server/plugins/initContext'))
    addNitroPlugin({
      nitro2: resolve('./runtime/server/plugins/content-signal'),
      // Nitro 3 merges middleware headers after rendering. Apply the final rule after that merge.
      nitro3: addServerTemplate({
        filename: `${nuxt.options.buildDir}/robots-header.mjs`,
        getContents: () => `
import { defineNitroPlugin } from '#nuxtseo/nitro'
import { useRuntimeConfigNuxtRobots } from ${JSON.stringify(resolve('./runtime/server/composables/useRuntimeConfigNuxtRobots'))}
import { withUserAgentVary } from ${JSON.stringify(resolve('./runtime/vary'))}
export default defineNitroPlugin((nitroApp) => {
  nitroApp.hooks.hook('response', (response, event) => {
    const { contentSignalHeader } = useRuntimeConfigNuxtRobots(event)
    if (contentSignalHeader && !response.headers.has('content-signal'))
      response.headers.set('Content-Signal', contentSignalHeader)
    const rule = event.context.robots?.rule
    if (rule && useRuntimeConfigNuxtRobots(event).header)
      response.headers.set('X-Robots-Tag', rule)
    if (event.context.robotsVaryUserAgent)
      response.headers.set('Vary', withUserAgentVary(response.headers.get('vary')))
  })
})
`,
      }).filename,
    })

    if (config.debug || nuxt.options.dev) {
      addServerHandler({
        route: '/__robots__/debug.json',
        handler: resolve('./runtime/server/routes/__robots__/debug'),
      })
      addServerHandler({
        route: '/__robots__/debug-path.json',
        handler: resolve('./runtime/server/routes/__robots__/debug-path'),
      })
      if (nuxt.options.dev) {
        addServerHandler({
          route: '/__robots__/debug-production.json',
          handler: resolve('./runtime/server/routes/__robots__/debug-production'),
        })
      }
    }

    if (nuxt.options.dev)
      setupDevToolsUI(config, resolve)

    addServerImports([
      {
        name: 'useRuntimeConfigNuxtRobots',
        from: resolve('./runtime/server/composables/useRuntimeConfigNuxtRobots'),
      },
    ])
    addServerImports([
      'getPathRobotConfig',
      'getSiteRobotConfig',
      'getBotDetection',
      'isBot',
      'getBotInfo',
    ]
      .map(name => ({ name, from: '#robots/server' })))
  },
})

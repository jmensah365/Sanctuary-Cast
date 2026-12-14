// Module boundary rules. See docs/01-architecture.md ("Layers and the dependency rule")
// and docs/02-repo-layout.md ("Rules that keep it fast as it grows").
//
// Paths are matched relative to the folder depcruise runs in, so the same rules work on
// the real repo and on the self-test fixtures in tools/boundary-selftest.

/** Module folders that must stay pure: only `contracts` and `kernel` allowed. */
const PURE_FOLDERS = [
  'packages/scripture/src/ref/',
  'packages/service/src/service/',
  'packages/service/src/queue/',
  'packages/output/src/model/',
  'packages/lyrics/src/core/',
  'packages/lyrics/src/twi/',
];

const pureFrom = `^(${PURE_FOLDERS.map((p) => p.replace(/[/.]/g, '\\$&')).join('|')})`;
const CORE = '^packages/(contracts|kernel)/';

/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: 'contracts-has-no-deps',
      comment: '`contracts` is the bottom layer: it may not import any other package or adapter.',
      severity: 'error',
      from: { path: '^packages/contracts/' },
      to: { path: '^(packages|apps)/', pathNot: '^packages/contracts/' },
    },
    {
      name: 'kernel-only-contracts',
      comment: '`kernel` may import only `contracts`.',
      severity: 'error',
      from: { path: '^packages/kernel/' },
      to: { path: '^(packages|apps)/', pathNot: `${CORE}` },
    },
    {
      name: 'pure-module-only-core',
      comment:
        'Pure module folders may import only `contracts`, `kernel` and files in their own folder.',
      severity: 'error',
      from: { path: `${pureFrom}` },
      to: { path: '^(packages|apps)/', pathNot: [CORE, '^$1'] },
    },
    {
      name: 'pure-module-no-platform',
      comment:
        'Pure module folders may not touch Node built-ins, Electron, native modules or any npm package.',
      severity: 'error',
      from: { path: `${pureFrom}` },
      to: {
        dependencyTypes: ['core', 'npm', 'npm-dev', 'npm-optional', 'npm-peer', 'npm-no-pkg'],
        pathNot: CORE,
      },
    },
    {
      name: 'no-cross-feature-module',
      comment:
        'A module folder may not import another feature module (in this or another package). ' +
        'Feature modules meet only through events on the bus or ports over RPC.',
      severity: 'error',
      from: { path: '^packages/([^/]+)/src/([^/]+)/' },
      to: { path: '^packages/', pathNot: [CORE, '^packages/$1/src/$2/'] },
    },
    {
      name: 'no-cross-package-relative',
      comment:
        'Reach another package through its name and public `exports`, never by a relative path.',
      severity: 'error',
      from: { path: '^packages/([^/]+)/' },
      to: {
        path: '^packages/',
        pathNot: '^packages/$1/',
        dependencyTypes: ['local'],
        dependencyTypesNot: ['aliased'],
      },
    },
    {
      name: 'feature-package-only-core',
      comment:
        'Feature packages depend only on `contracts` and `kernel` (NFR-13). Wiring happens in apps/.',
      severity: 'error',
      from: { path: '^packages/(?!contracts/|kernel/)([^/]+)/' },
      to: { path: '^packages/', pathNot: [CORE, '^packages/$1/'] },
    },
    {
      name: 'packages-never-import-apps',
      severity: 'error',
      from: { path: '^packages/' },
      to: { path: '^apps/' },
    },
    {
      name: 'no-circular',
      severity: 'error',
      from: {},
      to: { circular: true },
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    exclude: { path: '(^|/)(node_modules|dist|out|release|fixtures)/' },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: 'tsconfig.json' },
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['import', 'require', 'node', 'default', 'types'],
      extensions: ['.ts', '.tsx', '.js', '.cjs', '.mjs', '.json'],
    },
  },
};

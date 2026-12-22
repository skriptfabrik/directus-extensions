import path from 'node:path';

const packageBasename = path.basename(import.meta.dirname);

/**
 * @type {import('semantic-release').GlobalConfig}
 */
export default {
  tagFormat: `${packageBasename}-\${version}`,
  plugins: [
    [
      '@semantic-release/commit-analyzer',
      {
        preset: 'conventionalcommits',
        releaseRules: [
          { breaking: true, scope: false, release: 'major' },
          { breaking: true, scope: '*', release: false },
          { breaking: true, scope: packageBasename, release: 'major' },
          { revert: true, scope: false, release: 'patch' },
          { revert: true, scope: '*', release: false },
          { revert: true, scope: packageBasename, release: 'patch' },
          { type: 'feat', scope: false, release: 'minor' },
          { type: 'feat', scope: '*', release: false },
          { type: 'feat', scope: packageBasename, release: 'minor' },
          { type: 'fix', scope: false, release: 'patch' },
          { type: 'fix', scope: '*', release: false },
          { type: 'fix', scope: packageBasename, release: 'patch' },
          { type: 'perf', scope: false, release: 'patch' },
          { type: 'perf', scope: '*', release: false },
          { type: 'perf', scope: packageBasename, release: 'patch' },
        ],
      },
    ],
    [
      '@semantic-release/release-notes-generator',
      {
        preset: 'conventionalcommits',
        presetConfig: {
          issuePrefixes: ['#'],
          scope: [packageBasename],
          types: [
            {
              type: 'breaking',
              section: '💥 Breaking Changes',
            },
            {
              type: 'ci',
              section: '👷 Continuous Integration',
              effect: 'hidden',
            },
            {
              type: 'feat',
              section: '✨ New Features',
            },
            {
              type: 'fix',
              section: '🐛 Bug Fixes',
            },
            {
              type: 'chore',
              section: '🔨 Maintenance and Housekeeping',
              effect: 'hidden',
            },
            {
              type: 'docs',
              section: '📝 Documentation Changes',
              effect: 'hidden',
            },
            {
              type: 'refactor',
              section: '♻️ Refactorings',
              effect: 'hidden',
            },
            {
              type: 'perf',
              section: '🚀 Performance Improvements',
            },
            {
              type: 'style',
              section: '🎨 Improvements to Structure and Style',
              effect: 'hidden',
            },
            {
              type: 'test',
              section: '✅ Changes to Test Assets',
              effect: 'hidden',
            },
          ],
        },
        writerOpts: {
          // use the git tag instead of the plain version as release heading
          finalizeContext: (context) => ({
            ...context,
            version: context.currentTag,
          }),
        },
      },
    ],
    [
      '@semantic-release/changelog',
      {
        changelogTitle: '# Changelog',
      },
    ],
    [
      '@semantic-release/npm',
      {
        tarballDir: '.',
      },
    ],
    // Because @semantic-release/git is not able to use SSH to push we use exec here, see https://github.com/semantic-release/git/issues/422
    [
      '@semantic-release/exec',
      {
        /* eslint-disable no-template-curly-in-string */
        prepareCmd: [
          // format the changelog to match the project style (e.g. '-' instead of '*' list bullets)
          'prettier --write --ignore-path= CHANGELOG.md',
          'git add --force --ignore-errors package.json CHANGELOG.md',
          'git commit -m "chore(release): ${nextRelease.gitTag}"',
          'git push --tags origin HEAD:${branch.name}',
          'echo "Prepared Git release: ${nextRelease.gitTag}"',
        ].join(' && '),
        /* eslint-enable no-template-curly-in-string */
      },
    ],
    [
      '@semantic-release/github',
      {
        assets: '*.tgz',
        // disable commenting issues/pull requests, see https://github.com/semantic-release/github/issues/1017
        successCommentCondition: false,
        failCommentCondition: false,
        labels: false,
        releasedLabels: false,
        releaseNameTemplate: '<%= nextRelease.gitTag %>',
      },
    ],
  ],
};

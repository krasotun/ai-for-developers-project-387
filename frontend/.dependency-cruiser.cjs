module.exports = {
  forbidden: [
    {
      name: 'no-circular',
      severity: 'error',
      from: { path: '^src/' },
      to: { circular: true },
    },
    {
      name: 'api-does-not-depend-on-app',
      severity: 'error',
      from: { path: '^src/app/api/' },
      to: { path: '^src/', pathNot: '^src/app/api/' },
    },
    {
      name: 'shared-code-does-not-depend-on-pages',
      severity: 'error',
      from: { path: '^src/app/(bookings|calendar|layout|meeting-types)/' },
      to: { path: '^src/app/pages/' },
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    tsConfig: { fileName: 'tsconfig.json' },
  },
};

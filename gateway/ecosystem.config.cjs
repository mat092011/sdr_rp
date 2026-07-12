module.exports = {
  apps: [{
    name: 'gateway',
    script: 'dist/server.js',
    cwd: __dirname,
    interpreter: require('os').homedir() + '/.bun/bin/bun',
    env: { NODE_ENV: 'production' },
  }],
};

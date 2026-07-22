module.exports = {
  apps: [{
    name: 'gateway-staging',
    script: 'dist/server.js',
    cwd: __dirname,
    interpreter: require('os').homedir() + '/.bun/bin/bun',
    env: { NODE_ENV: 'production', PORT: 3002 },
  }],
};

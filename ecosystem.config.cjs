module.exports = {
  apps: [
    {
      name: "sprout-life",
      cwd: "C:/Users/ttm110/local-life-app",
      script: "./node_modules/next/dist/bin/next",
      args: "start -p 3005 -H 0.0.0.0",
      interpreter: "node",
      autorestart: true,
      watch: false,
      max_restarts: 20,
      env: {
        NODE_ENV: "production",
      },
    },
  ],
};

/**
 * PM2 Production Process Configuration — TripReflow
 * Binds Next.js App Router server strictly to loopback (127.0.0.1:3001).
 * Public traffic enters exclusively via Nginx (tripreflow.vedantai.me -> 127.0.0.1:3001).
 */
module.exports = {
  apps: [
    {
      name: "tripreflow",
      cwd: "/var/www/tripreflow",
      script: "./node_modules/next/dist/bin/next",
      args: "start -H 127.0.0.1 -p 3001",
      instances: 1,
      exec_mode: "fork",
      autorestart: true,
      watch: false,
      max_memory_restart: "768M",
      kill_timeout: 5000,
      listen_timeout: 10000,
      merge_logs: true,
      time: true,
      env: {
        NODE_ENV: "production",
        PORT: "3001",
        HOSTNAME: "127.0.0.1",
      },
    },
  ],
};

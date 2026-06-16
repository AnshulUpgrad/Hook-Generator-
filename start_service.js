const { execSync, spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

// 1. Ensure node_modules exists
if (!fs.existsSync(path.join(__dirname, 'node_modules'))) {
  console.log('node_modules not found. Installing dependencies...');
  execSync('npm install', { stdio: 'inherit' });
}

// 2. Ensure dist folder exists (build project if missing)
if (!fs.existsSync(path.join(__dirname, 'dist'))) {
  console.log('Build output not found. Compiling TypeScript...');
  execSync('npm run build', { stdio: 'inherit' });
}

console.log('Starting Hook Generator server...');

// 3. Launch the server in a spawn process
const server = spawn('npm', ['start'], {
  stdio: 'inherit',
  shell: true
});

server.on('exit', (code) => {
  console.log(`Server exited with code ${code}`);
  process.exit(code || 0);
});

// Handle graceful shutdown
process.on('SIGINT', () => {
  console.log('Shutting down server...');
  server.kill();
  process.exit(0);
});
process.on('SIGTERM', () => {
  console.log('Shutting down server...');
  server.kill();
  process.exit(0);
});

const proc = Bun.spawnSync({
  cmd: ["bash", "./scripts/build-macos-overlay.sh"],
  cwd: process.cwd(),
  stderr: "inherit",
  stdout: "inherit",
});

process.exit(proc.exitCode);

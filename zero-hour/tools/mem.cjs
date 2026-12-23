// Each headless browser running the game needs about 2.5 GB. Wait for room before starting one, so parallel test runs
// queue up instead of being killed half way ("Target crashed"). Gives up waiting after ten minutes and starts anyway.
//   await require('./mem.cjs')();
const fs = require('fs');
const freeGB = () => { try { return +/MemAvailable:\s+(\d+)/.exec(fs.readFileSync('/proc/meminfo', 'utf8'))[1] / 1048576; } catch { return Infinity; } };
module.exports = async (need = +process.env.ZH_MIN_GB || 4) => {
  const t0 = Date.now(); let told = false;
  while (freeGB() < need && Date.now() - t0 < 600000) {
    if (!told) { console.error(`waiting for memory: ${freeGB().toFixed(1)} GB free, ${need} GB needed`); told = true; }
    await new Promise((r) => setTimeout(r, 4000 + Math.random() * 5000));
  }
};

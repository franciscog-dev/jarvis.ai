import {defineConfig} from '@playwright/test';
import chromium from '@sparticuz/chromium';

// CI uses Playwright's matching browser. The constrained local runtime can
// explicitly supply its portable Chromium through scripts/test-browser.mjs.
const portableBrowser=process.env.JARVIS_CHROMIUM_PATH;
export default defineConfig({
  testDir:'./tests',testMatch:'mobile.spec.js',
  timeout:60000,
  workers:process.env.CI?1:undefined,
  use:{
    browserName:'chromium',headless:true,screenshot:'only-on-failure',
    trace:'retain-on-failure',
    ...(portableBrowser?{launchOptions:{executablePath:portableBrowser,args:chromium.args.filter(a=>!['--single-process','--disable-web-security','--allow-running-insecure-content'].includes(a))}}:{}),
  },
  webServer:{command:'python3 scripts/preview.py',url:'http://127.0.0.1:5173',reuseExistingServer:!process.env.CI},
});

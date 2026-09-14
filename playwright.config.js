import {defineConfig} from '@playwright/test';
import chromium from '@sparticuz/chromium';
export default defineConfig({
  testDir:'./tests',testMatch:'mobile.spec.js',
  use:{browserName:'chromium',headless:true,screenshot:'only-on-failure',launchOptions:{executablePath:process.env.JARVIS_CHROMIUM_PATH||await chromium.executablePath(),args:chromium.args.filter(a=>!['--single-process','--disable-web-security','--allow-running-insecure-content'].includes(a))}},
  webServer:{command:'python3 -m http.server 5173 --directory public',url:'http://127.0.0.1:5173',reuseExistingServer:!process.env.CI},
});

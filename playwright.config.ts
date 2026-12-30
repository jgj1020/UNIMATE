import { defineConfig } from '@playwright/test';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const testDB = join(mkdtempSync(join(tmpdir(),'unimate-e2e-')), 'test.sqlite');
export default defineConfig({
  testDir:'./tests', timeout:45000, workers:2,
  use:{baseURL:'http://127.0.0.1:4180',headless:true,launchOptions:process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{}},
  webServer:{command:'npm run dev -- --host 127.0.0.1 --port 4180 --strictPort',url:'http://127.0.0.1:4180',reuseExistingServer:false,timeout:30000,env:{UNIMATE_DB_PATH:testDB,UNIMATE_AI_DISABLED:'1'}},
});

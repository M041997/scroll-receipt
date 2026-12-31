const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { resolve } = require('node:path');
const JSZip = require('../vendor/jszip.min.js');

(async () => {
  const browser = await chromium.launch({executablePath: process.env.CHROME_PATH});
  try {
    const page = await browser.newPage({viewport:{width:375,height:812}, timezoneId:'America/Los_Angeles'});
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.route("**/*", route => {
      const url = route.request().url();
      if (url === "http://localhost/") return route.fulfill({path:resolve(__dirname,"../index.html")});
      if (url === "http://localhost/vendor/jszip.min.js") return route.fulfill({path:resolve(__dirname,"../vendor/jszip.min.js")});
      return route.abort();
    });
    await page.goto("http://localhost/");
    async function load(name, buffer, expected) {
      await page.setInputFiles('#file', {name, mimeType:'application/octet-stream', buffer:Buffer.from(buffer)});
      await page.waitForFunction(() => /^(Done\.|No watch|That file)/.test(document.querySelector('#status').textContent), null, {timeout:3000});
      assert.match(await page.innerText('#status'), expected);
    }
    const rows = [{Date:'2026-01-01 12:00:00'}, {Date:'2026-01-01 12:01:00'}];
    const json = JSON.stringify({Activity:{'Video Browsing History':{VideoList: rows}}});
    await load('data.json',json,/Read 2 videos/);
    assert.match(await page.innerText('.r-total'),/1m|01m/);
    const zip = new JSZip();
    zip.file('broken.json','{');
    zip.file('empty.json','{"Watch History":[] }');
    zip.file('nested/Data.json','\ufeff'+json);
    await load('mixed.zip',await zip.generateAsync({type:'nodebuffer'}),/Read 2 videos/);
    await load('invalid.txt','Date: 2026-02-30 15:00:00',/No watch/);
    await load('Watch History.txt','Date: 2026-12-01 12:00:00',/Read 1 video/);
    assert.match(await page.innerText('.r-total'),/15s/);
    await load('data.json','{',/That file/);
    await load('data.json',json,/Read 2 videos/);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),375);
    assert.deepEqual(errors,[]);
    console.log('Passed offline mobile imports, duration, error recovery and layout');
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1});

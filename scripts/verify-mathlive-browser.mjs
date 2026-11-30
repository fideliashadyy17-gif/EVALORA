// Browser-level MathLive slot verification, no production services or data.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chromium as playwright } from 'playwright-core';
import chromium from '@sparticuz/chromium';
process.env.LD_LIBRARY_PATH=['/tmp/al2023/lib',process.env.LD_LIBRARY_PATH].filter(Boolean).join(':');
const browser=await playwright.launch({headless:true,executablePath:await chromium.executablePath(),args:chromium.args});
try {
 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 await page.route('http://fixture.test/', route => route.fulfill({contentType:'text/html',body:'<!doctype html><math-field aria-label="formula"></math-field>'}));
 await page.goto('http://fixture.test/',{waitUntil:'domcontentloaded'});
 await page.addScriptTag({content:readFileSync('node_modules/mathlive/dist/mathlive.min.js','utf8')});
 await page.waitForFunction(()=>customElements.get('math-field'));
 const result=await page.evaluate(()=>{
   const field=document.querySelector('math-field');
   field.focus();
   field.insert('\\frac{#?}{#?}',{selectionMode:'placeholder',format:'latex'});
   const fraction=field.value;
   field.value='';
   field.insert('\\sqrt[#?]{#?}',{selectionMode:'placeholder',format:'latex'});
   const root=field.value;
   field.value='';
   field.insert('\\begin{pmatrix}#? & #? \\\\ #? & #?\\end{pmatrix}',{selectionMode:'placeholder',format:'latex'});
   const matrix=field.value;
   field.value='\\frac{1}{2}';
   const reopened=field.value;
   return {fraction,root,matrix,reopened};
 });
 assert.match(result.fraction,/\\frac/); assert.ok((result.fraction.match(/\\placeholder/g)||[]).length>=2,`fraction slots: ${result.fraction}`);
 assert.match(result.root,/\\sqrt/);assert.ok((result.root.match(/\\placeholder/g)||[]).length>=2,`root slots: ${result.root}`);
 assert.match(result.matrix,/\\begin\{pmatrix\}/);assert.ok((result.matrix.match(/\\placeholder/g)||[]).length>=4,`matrix slots: ${result.matrix}`);
 assert.match(result.reopened,/\\frac\{1\}\{2\}/);
 console.log('PASS: Chromium MathLive fraction, root and 2×2 matrix editable slots and value reloading (phone viewport; library-level test).');
} finally {await browser.close();}

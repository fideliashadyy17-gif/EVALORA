// Exercise the real server action against an isolated synthetic bank.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Module } from 'node:module';
import path from 'node:path';
import ts from 'typescript';
const moduleFile = path.resolve('scripts/__paper_bank_action.cjs');
const subject = '11111111-1111-4111-8111-111111111111';
const cls = '22222222-2222-4222-8222-222222222222';
const rows = Array.from({length: 450}, (_, i) => ({ id: String(i).padStart(5,'0'), organization_id: 'org-a', status:'published', type:'single_choice', prompt:`Question ${i}`, prompt_doc:null, points:2, topic:i === 6 ? 'Electricity' : 'General', subject_id:subject, class_id:cls, curriculum:'myp', difficulty:'medium', config:{paper_section:'A', secret:'not returned'}, created_at:String(i).padStart(5,'0') }));
rows.push({...rows[0], id:'foreign', organization_id:'org-b', prompt:'foreign question'});
let allowed = true, entitled = true, failed = false;
const db = { from(table) { assert.equal(table,'questions'); const filters=[]; let slice=[0,19];
  const query = { select(){return query;}, eq(key,val){filters.push(r=>r[key]===val);return query;},
    ilike(key,val){const needle=val.slice(1,-1).replace(/\\([%_\\])/g,'$1').toLowerCase(); filters.push(r=>String(r[key]??'').toLowerCase().includes(needle));return query;},
    order(){return query;}, range(a,b){slice=[a,b];return query;},
    then(resolve,reject){const all=rows.filter(r=>filters.every(f=>f(r))).sort((a,b)=>b.created_at.localeCompare(a.created_at)||b.id.localeCompare(a.id));return Promise.resolve(failed?{data:null,error:{message:'read failed'},count:null}:{data:all.slice(slice[0],slice[1]+1),error:null,count:all.length}).then(resolve,reject);} };
  return query; } };
const original = Module._load;
Module._load = function(req, parent) {
 if(parent?.filename === moduleFile) {
  if(req==='@/lib/auth') return { requireUser:async()=>({}), activeOrg:()=>({id:'org-a'}) };
  if(req==='@/lib/operationalAccess')return {canOperate:async()=>allowed};
  if(req==='@/lib/capabilities')return {getCapabilities:async()=>({capabilities:{question_paper_builder:entitled}})};
  if(req==='@/lib/supabase/server')return {createClient:async()=>db};
  if(req==='next/cache')return {revalidatePath:()=>{}};
  if(req==='next/navigation')return {redirect:()=>{throw Error('denied');}};
 }
 return original.apply(this,arguments);
};
const mod=new Module(moduleFile);mod.filename=moduleFile;mod.paths=Module._nodeModulePaths(path.dirname(moduleFile));
mod._compile(ts.transpileModule(readFileSync('src/app/dashboard/paper-builder/actions.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,moduleFile);
Module._load=original;
const {searchPaperBank}=mod.exports;
const first=await searchPaperBank({mode:'create',page:1});
assert.equal(first.total,450);assert.equal(first.rows.length,20);assert.equal(first.rows[0].id,'00449');assert.equal(first.rows[0].config,undefined);
const last=await searchPaperBank({mode:'edit',page:23});assert.equal(last.rows.length,10);assert.equal(last.rows.at(-1).id,'00000');
const filtered=await searchPaperBank({mode:'edit',page:1,subject,classId:cls,curriculum:'myp',topic:'Electricity',type:'single_choice',difficulty:'medium'});assert.equal(filtered.total,1);assert.equal(filtered.rows[0].id,'00006');
assert.equal((await searchPaperBank({mode:'create',page:1,search:'foreign'})).total,0);
assert.ok((await searchPaperBank({mode:'edit',page:1,subject:'invalid'})).error);
failed=true;assert.ok((await searchPaperBank({mode:'create',page:1})).error);failed=false;
allowed=false;await assert.rejects(searchPaperBank({mode:'create',page:1}),/denied/);allowed=true;entitled=false;await assert.rejects(searchPaperBank({mode:'edit',page:1}),/denied/);
console.log('12 paper-bank pagination checks passed (mocked auth and synthetic tenant rows).');

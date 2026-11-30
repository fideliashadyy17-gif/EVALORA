// Lets the suite's synthetic module resolve the library's own imports (see
// scripts/_harness-modules.mjs). Must be first so the resolver is installed
// before any module is compiled.
import "../scripts/_harness-modules.mjs";
// Actual Super Admin save action with mocked DB/auth, plus real comparison helper.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Module} from 'node:module';
import path from 'node:path';
import ts from 'typescript';
function compile(src,dest,stubs={}){const f=path.resolve(dest),m=new Module(f),old=Module._load;m.filename=f;m.paths=Module._nodeModulePaths(path.dirname(f));Module._load=function(req,parent){if(parent?.filename===f && req in stubs)return stubs[req];return old.apply(this,arguments)};try{m._compile(ts.transpileModule(readFileSync(src,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,f);return m.exports;}finally{Module._load=old;}}
const graphStub={graphSpecHasWork:()=>false,graphSpecSummary:()=>'',normaliseGraphSpec:(v)=>v};
const geometryStub={geometrySpecHasWork:()=>false,geometrySpecSummary:()=>'',normaliseGeometrySpec:(v)=>v};
const statsStub={statsSpecHasWork:()=>false,statsSpecSummary:()=>'',normaliseStatsSpec:(v)=>v};
const tableStub={dataTableHasWork:()=>false,dataTableSummary:()=>'',normaliseDataTableSpec:(v)=>v};
const assessStub={assessDiagramSummary:()=>'',normaliseAssessDiagram:(v)=>v};
const mathProseStub={splitProseMath:(t)=>[{kind:'text',value:String(t??'')}]};
const content=compile('src/lib/content.ts','scripts/__option_content.cjs',{'./mathProse':mathProseStub,'./graphSpec':graphStub,'./geometrySpec':geometryStub,'./statsSpec':statsStub,'./dataTableSpec':tableStub,'./assessDiagram':assessStub});
const helper=compile('src/lib/questionOptions.ts','scripts/__option_helper.cjs',{'./content':content});
const qid='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',org='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';let oldOptions,readError,deleteError,writes;
function setup(){oldOptions=[{label:'Yes',is_correct:true,position:0,content_doc:{type:'doc',content:[]}},{label:'No',is_correct:false,position:1,content_doc:null}];readError=null;deleteError=null;writes=[];}
const db={from(table){const q={select(){return q;},eq(){return q;},order(){return q;},update(x){writes.push({table,update:x});return q;},delete(){writes.push({table,delete:true});q.isDelete=true;return q;},insert(x){writes.push({table,insert:x});return q;},async maybeSingle(){if(table==='questions')return {data:{id:qid,organization_id:org,prompt_hash:null}};if(table==='organizations')return {data:{id:org}};throw Error(table);},then(resolve){return Promise.resolve(table==='question_options'&&!q.isDelete?{data:oldOptions,error:readError}:{error:table==='question_options'&&q.isDelete?deleteError:null}).then(resolve);}};return q;}};
const mod=compile('src/app/admin/questions/actions.ts','scripts/__admin_questions.cjs',{'@/lib/questionOptions':helper,'@/lib/admin':{requireSuperAdmin:async()=>({user:{id:'user'}}),audit:async()=>{},fstr:()=>''},'@/lib/questionValidation':{questionPublishError:()=>null},'@/lib/questionGeneration':{normalizePrompt:s=>s},'@/lib/questionTemplates':{recordTemplateUse:async()=>0,getQuestionTemplate:async()=>null},'@/lib/supabase/server':{createAdminClient:()=>db},'next/cache':{revalidatePath:()=>{}},'next/navigation':{redirect:()=>{throw Error('unexpected redirect')}}});
const input={id:qid,organization_id:org,type:'single_choice',prompt:'Question',points:1,difficulty:'easy',status:'draft',options:[{label:'Yes',is_correct:true,content_doc:{content:[],type:'doc'}},{label:'No',is_correct:false,content_doc:null}]};let n=0;async function test(name,fn){setup();await fn();n++;console.log('  ✓ '+name);}
await test('admin metadata edit keeps option IDs when content is equivalent',async()=>{assert.equal((await mod.saveQuestionAsAdmin(input)).ok,true);assert.equal(writes.filter(x=>x.table==='question_options').length,0);});
await test('read failure rejects before question write',async()=>{readError={message:'failure'};assert.match((await mod.saveQuestionAsAdmin(input)).error,/options could not be loaded/i);assert.equal(writes.length,0);});
await test('changed option follows existing replacement behavior',async()=>{const changed={...input,options:[{label:'Changed',is_correct:true}]};assert.equal((await mod.saveQuestionAsAdmin(changed)).ok,true);assert.equal(writes.filter(x=>x.delete).length,1);assert.equal(writes.filter(x=>x.insert).length,1);});
await test('failed deletion reports partial update and skips insert',async()=>{deleteError={message:'failure'};const changed={...input,options:[{label:'Changed',is_correct:true}]};assert.match((await mod.saveQuestionAsAdmin(changed)).error,/details were saved/i);assert.equal(writes.filter(x=>x.insert).length,0);});
await test('comparison catches order and rich-content changes',async()=>{assert.equal(helper.questionOptionsUnchanged(oldOptions,input.options),true);assert.equal(helper.questionOptionsUnchanged([{label:'Plain',is_correct:true,position:0,content_doc:null}],[{label:'Plain',is_correct:true,content_doc:content.textToDoc('Plain')}]),true);assert.equal(helper.questionOptionsUnchanged(oldOptions,[...input.options].reverse()),false);assert.equal(helper.questionOptionsUnchanged(oldOptions,[{...input.options[0],content_doc:null},input.options[1]]),false);});
console.log(`\n${n} option ID stability checks passed (admin action with mocked DB/auth).`);

// Actual duplicate action with mocked auth/DB/redirect; no production writes.
import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {Module} from 'node:module';import {createRequire} from 'node:module';import path from 'node:path';import ts from 'typescript';
const file=path.resolve('scripts/__dup_admin.cjs');let error,inserted,audited;
const question={id:'old',organization_id:'org',class_id:'class',subject_id:'subject',category_id:'category',curriculum:'IB',curriculum_course:'Math',subtopic:'algebra',source_reference:'src',source_url:'https://example.com',type:'single_choice',prompt:'Original',prompt_doc:null,points:1,difficulty:'easy',question_options:[{label:'No',position:1,is_correct:false},{label:'Yes',position:0,is_correct:true}]};
const db={from(table){const q={select(){return q},eq(){return q},async maybeSingle(){return {data:question}},insert(value){inserted.push({table,value});q.inserted=true;return q},async single(){return {data:{id:'new'},error:null}},then(resolve){return Promise.resolve({error:table==='question_options'?error:null}).then(resolve)}};return q}};
const old=Module._load;
const __idsRequire = createRequire(import.meta.url);
// The shared identifier rule is real code, so load the shipped module rather
// than stubbing it: these suites assert the route's actual validation.
const __idsModule = (() => {
  const out = {};
  const src = ts.transpileModule(readFileSync("src/lib/ids.ts", "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  new Function("exports", "require", src)(out, __idsRequire);
  return out;
})();
Module._load=function(req,parent){if(parent?.filename===file){
 if(req==="@/lib/ids")return __idsModule;if(req==='@/lib/admin')return {requireSuperAdmin:async()=>({user:{id:'super'}}),audit:async(_c,action)=>audited.push(action),fstr:()=>''};if(req==='@/lib/questionTemplates')return {recordTemplateUse:async()=>0,getQuestionTemplate:async()=>null};if(req==='@/lib/supabase/server')return {createAdminClient:()=>db};if(req==='@/lib/questionOptions')return {};if(req==='@/lib/questionValidation')return {};if(req==='@/lib/questionGeneration')return {};if(req==='next/cache')return {revalidatePath:()=>{}};if(req==='next/navigation')return {redirect:url=>{throw Error(`REDIRECT:${url}`)}};}return old.apply(this,arguments);};
const m=new Module(file);m.filename=file;m.paths=Module._nodeModulePaths(path.dirname(file));m._compile(ts.transpileModule(readFileSync('src/app/admin/questions/actions.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,file);Module._load=old;
const fd=new FormData();fd.set('id','old');fd.set('back','/admin/questions/old');
inserted=[];audited=[];error=null;await assert.rejects(()=>m.exports.duplicateQuestionAsAdmin(fd),/REDIRECT:\/admin\/questions\/new\?ok=duplicated/);assert.equal(inserted[0].value.status,'draft');assert.equal(inserted[0].value.class_id,'class');assert.equal(inserted[0].value.source_reference,'src');assert.deepEqual(inserted[1].value.map(x=>x.label),['Yes','No']);assert.deepEqual(audited,['question.duplicated_by_super_admin']);
inserted=[];audited=[];error={message:'failure'};await assert.rejects(()=>m.exports.duplicateQuestionAsAdmin(fd),/REDIRECT:\/admin\/questions\/new\?e=duplicate_options_incomplete/);assert.deepEqual(audited,['question.duplicate_options_failed']);assert.equal(inserted[0].value.status,'draft');
console.log('PASS: admin duplication preserves metadata/options; option-write failure reports an incomplete draft (mock auth/DB).');

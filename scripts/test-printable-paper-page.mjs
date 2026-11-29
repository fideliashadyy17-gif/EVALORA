// Execute the real server page and render HTML with mocked auth/database boundaries.
// Newly introduced platform-configuration modules (assessmentConfig, orgIdentity,
// proctoringConfig, notificationService, maintenance, config/service …) resolve
// through this shared fallback, installed before this suite captures Module._load
// so every stub defined below still takes precedence.
import "./__platform_config_stubs.mjs";
import assert from 'node:assert/strict';
import {readFileSync, writeFileSync} from 'node:fs';
import {Module} from 'node:module';
import path from 'node:path';
import ts from 'typescript';
import React from 'react';
import { parseFormulaSheet } from '../src/lib/examFormulas.ts';
import { renderMathAndFormatting } from '../src/lib/mathRender.ts';
import {renderToStaticMarkup} from 'react-dom/server';
// Test-harness fallback: newly introduced platform modules (i18n, exam
// content language, entitlement/module helpers) resolve with safe stubs when
// a suite does not stub them itself. Suite-specific stubs always win because
// their interceptors run first and only fall through to this base loader.
const __FB_T={"exam.next":"Next →","exam.previous":"← Previous","exam.submitExamination":"Submit examination","exam.secureLockdown":"Secure Lockdown","exam.formulas":"Formulas","exam.mathKeyboard":"Math keyboard","exam.openMathKeyboard":"Open platform mathematical keyboard","exam.finalCheck":"Final check","exam.submitTitle":"Submit your paper?","exam.keepWorking":"Keep working","exam.yesSubmit":"Yes, submit now","exam.checkingSaves":"Checking saves…","exam.saveAnswer":"Save answer","exam.saved":"Saved","exam.saving":"Saving…","exam.flagForReview":"Flag for review","exam.clearFlag":"Clear flag","exam.timeRemaining":"Time remaining","exam.question":"Question","exam.autosaveOn":"Autosave on","exam.connectionLost":"Connection lost — your answers are saved locally","exam.paused":"Paused","exam.resume":"Resume","exam.unanswered":"Unanswered","exam.flagged":"Flagged","exam.needSaveFirst":"Save this answer or discard the changes before submitting.","examAccess.secureAccess":"Secure examination access","examAccess.studentCheckIn":"Student check-in","examAccess.title":"Enter your examination","examAccess.subtitle":"Enter your name, examination code, and class to verify your identity and begin your examination.","examAccess.firstName":"First Name","examAccess.lastName":"Last Name","examAccess.examCode":"Examination Code","examAccess.classLabel":"Class","examAccess.selectClass":"Select your class…","examAccess.serverTimed":"Server-timed session","examAccess.answersAutosaved":"Answers autosaved","examAccess.resumeReconnect":"Resume after reconnect","examAccess.verifyBegin":"Verify and Begin","examAccess.verifying":"Verifying…","examAccess.lockdownActive":"Verified EVALORA Secure Exam Browser Environment Active","examAccess.confirmDetails":"I confirm these details are mine and understand that the time limit, submission, autosave and any enabled proctoring are enforced by the server."};
const __FB_REQ={"@/lib/scoreAdjustmentsServer":{computeAttemptScoreWithAdjustments:async(_c,_id,raw,max)=>{const n=Number(raw)||0;return typeof max==="number"&&Number.isFinite(max)?Math.min(n,max):n},loadExamScoreAdjustmentContext:async()=>null,previewScoreAdjustmentServer:async()=>({ok:false,status:400,code:"unavailable",error:"unavailable"}),applyScoreAdjustmentServer:async()=>({ok:false,status:400,code:"unavailable",error:"unavailable"}),isUuid:()=>true},"@/components/i18n/LanguageSwitcher":{LanguageSwitcher:()=>null},"@/components/i18n/I18nProvider":{I18nProvider:({children})=>children,useI18n:()=>({locale:"en",dict:{},t:(k)=>__FB_T[k]??k,setLocale:()=>{},localeNames:{en:"English",fr:"Français",es:"Español"},formatNumber:(l,v)=>String(v),formatDate:(l,v)=>String(v),formatTime:(l,v)=>String(v),formatDateTime:(l,v)=>String(v)}),localeTag:()=> "en"},"@/lib/i18n/server":{getI18n:async()=>({locale:"en",dict:{},t:(k)=>__FB_T[k]??k}),getRequestLocale:async()=> "en"},"@/lib/i18n":{getI18n:async()=>({locale:"en",dict:{},t:(k)=>__FB_T[k]??k}),getRequestLocale:async()=> "en",getDictionary:()=> ({}),translate:(d,k)=>__FB_T[k]??k,makeTranslator:()=>({t:(k)=>__FB_T[k]??k,dict:{}}),formatNumber:(l,v)=>String(v),formatDate:(l,v)=>String(v),formatTime:(l,v)=>String(v),formatDateTime:(l,v)=>String(v),LOCALE_COOKIE:"evalora_locale",LOCALE_COOKIE_MAX_AGE:31536000,LOCALES:["en","fr","es"],LOCALE_NAMES:{en:"English",fr:"Français",es:"Español"},LOCALE_TAGS:{en:"en",fr:"fr",es:"es"},resolveLocale:()=> "en"},"@/lib/examLanguage":{normalizeExamLanguage:()=>null,detectExamLanguage:()=> "en",examLanguageLabel:()=> "English"},"@/lib/capabilities":{getCapabilities:async()=>({entitlement:{planName:"Free",planSlug:"free",status:"free",source:"free",limits:{},modules:{},currentPeriodEnd:null,trialEndsAt:null},featureFlags:{},capabilities:{},isSuperAdmin:false}),requireCapability:async(x)=>x,requireModule:()=>{}},"@/lib/modules":{moduleEnabled:()=>true,MODULE_DEFAULTS:{},MODULE_CATALOG:[],MODULE_GROUPS:[],MODULE_CAPABILITY_GATES:{}},"@/lib/resultLifecycle":{RESULT_STAGES:["draft","in_progress","submitted","marking","results_review","validated","published"],deriveResultStage:()=>({stage:"draft",index:0,complete:false})},"@/components/exam/ResultLifecycle":{ResultLifecycle:()=>null},"@/lib/admin":{audit:async()=>{},requireSuperAdmin:async()=>({user:{id:"test-user"},profile:{platform_role:"super_admin",status:"active"}}),FLASH_COOKIE:"evalora_flash",fstr:()=>null,fnum:()=>null,fint:()=>null}};
const __FB_BASE=Module._load;
Module._load=function(request){if(typeof request==="string"&&request in __FB_REQ){return __FB_REQ[request];}return __FB_BASE.apply(this,arguments);};
const file=path.resolve('scripts/__paper_page.cjs');let ctx, exam, quiz, count, prepared, conditions, candidates;
function setup(){ctx={org:{id:'org-a',name:'School'},allowed:true};exam={id:'exam-a',quiz_id:'quiz-a',title:'Final exam',instructions:'Answer carefully',duration_minutes:60,settings:{formula_sheet:{version:1,exam_id:'exam-a',enabled:true,title:'Approved formulas',groups:[{title:'Mechanics',items:[{latex:'v=\\frac{d}{t}',note:'Velocity'}, {latex:'\\begin{pmatrix}1 & 2 \\\\ 3 & 4\\end{pmatrix}'}]}]}}};quiz={id:'quiz-a'};count=1;conditions=[];candidates=[{id:'c1',full_name:'Ada Lovelace',access_code:'AD1'},{id:'c2',full_name:'Bo Chen',access_code:null}];prepared=[{quiz_question_id:'qq',type:'single_choice',prompt:'2+2?',points:2,options:[{id:'x',label:'4'}]}];}
const db={from(table){let filters=[];let head=false;const q={select(_s,opts){head=!!opts?.head;return q;},eq(k,v){filters.push([k,v]);return q;},then(resolve){conditions.push({table,filters,head});const data=table==='exam_candidates'?(head?null:candidates):table==='exam_rubric_links'?[]:undefined;return Promise.resolve({count,error:null,data}).then(resolve);},async maybeSingle(){conditions.push({table,filters});const obj=table==='exams'?exam:quiz;const orgFilter=filters.find(([k])=>k==='organization_id')?.[1];return {data:orgFilter==='org-a'?obj:null,error:null};}};return q;}};
const formulaFile=path.resolve('scripts/__formula_sheet_contents.cjs');
const mathTextFile=path.resolve('scripts/__formula_math_text.cjs');
function loadComponent(filename, source) {
  const mod=new Module(filename); mod.filename=filename; mod.paths=Module._nodeModulePaths(path.dirname(filename));
  mod._compile(ts.transpileModule(readFileSync(source,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText,filename);
  return mod.exports;
}
const original=Module._load;Module._load=function(req,parent){
 if(parent?.filename===formulaFile && req==='@/components/MathText')return loadComponent(mathTextFile,'src/components/MathText.tsx');
 if(parent?.filename===mathTextFile && req==='@/lib/mathRender')return {renderMathAndFormatting};
 if(parent?.filename===file && req==='@/components/formulas/FormulaSheetContents')return loadComponent(formulaFile,'src/components/formulas/FormulaSheetContents.tsx');
 if(parent?.filename===file && req==='@/lib/examFormulas')return {parseFormulaSheet};
 if(parent?.filename===file){
 if(req==='@/lib/auth')return {requireUser:async()=>ctx,activeOrg:c=>c.org,can:c=>c.allowed,CREATOR_ROLES:[]};
 if(req==='@/lib/operationalAccess')return {canOperate:async(c)=>Boolean(c?.allowed)};
 if(req==='@/lib/supabase/server')return {createClient:async()=>db};
 if(req==='@/lib/live')return {loadQuizQuestions:async()=>Array(count).fill({})};
 if(req==='@/lib/examPaper')return {formatDuration:(m)=>m?`${m} minutes`:'—',parseExamPaperTemplate:()=>null,parsePaperSections:()=>[],resolveExamPaperHeader:(x)=>({organizationName:x.organizationName,organizationLogoUrl:x.organizationLogoUrl??null,showLogo:true,title:x.examTitle,period:null,academicYear:null,gradeLabel:null,subject:null,durationMinutes:x.examDurationMinutes??null,totalMarks:x.totalMarks??null,instructions:x.examInstructions??null,candidateName:null,candidateRef:null})};
 if(req==='@/lib/printablePaper')return {PrintablePaperError:Error,preparePrintableQuestions:()=>prepared};
 if(req==='@/lib/printablePackets')return {
   PrintablePacketError:Error,
   buildAnswerSheet:(items)=>items.map((it,i)=>({number:i+1,kind:it.options.length?'choices':'lines',type:it.type,points:it.points,lines:it.options.length?0:7,choiceLabels:it.options.map((_o,j)=>String.fromCharCode(65+j))})),
   buildMarkerGrid:(items)=>items.map((it,i)=>({number:i+1,questionId:it.question_id,points:it.points,rubricId:null,rubricTitle:null,level:null,criteria:[],criteriaTotal:0})),
   buildCandidatePackets:(list,items)=>list.length?list.map((c,i)=>({index:i,candidate:c,answerSheet:items.map((it,j)=>({number:j+1,kind:'lines',type:it.type,points:it.points,lines:7,choiceLabels:[]})),markerGrid:items.map((it,j)=>({number:j+1,questionId:it.question_id,points:it.points,rubricId:null,rubricTitle:null,level:null,criteria:[],criteriaTotal:0})),totalMarks:items.reduce((t,it)=>t+it.points,0)})):(()=>{throw new Error('no candidates')})()
 };
 if(req==='@/components/ExportTools')return {PrintButton:()=>React.createElement('button',null,'Print / PDF')};
 if(req==='@/components/RichContent')return {RichContent:({text})=>React.createElement('span',null,text)};
 if(req==='next/link')return {__esModule:true,default:({children,href})=>React.createElement('a',{href},children)};
 if(req==='next/navigation')return {notFound:()=>{throw Error('NOT_FOUND');}};
}return original.apply(this,arguments);};
const m=new Module(file);m.filename=file;m.paths=Module._nodeModulePaths(path.dirname(file));m._compile(ts.transpileModule(readFileSync('src/app/dashboard/exams/[id]/paper/page.tsx','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText,file);Module._load=original;
async function render(mode){return renderToStaticMarkup(await m.exports.default({params:Promise.resolve({id:'exam-a'}),searchParams:Promise.resolve(mode?{mode}:{})}));}
let n=0;async function test(name,fn){setup();await fn();n++;console.log('  ✓ '+name);}
await test('authorized staff see printable cover, instructions and questions',async()=>{const html=await render();if(process.env.PAPER_TEST_HTML)writeFileSync(process.env.PAPER_TEST_HTML,html);for(const text of ['Final exam','School','Answer carefully','Candidate name','Question 1','2+2?','Print / PDF','Approved formulas','Velocity','katex'])assert.ok(html.includes(text),text);assert.ok(conditions.filter(x=>x.table==='exams'||x.table==='quizzes').every(x=>x.filters.some(([k,v])=>k==='organization_id'&&v==='org-a')));});
await test('disabled or wrongly bound formula sheets are not printed',async()=>{
  exam.settings.formula_sheet.enabled=false;
  assert.doesNotMatch(await render(),/Approved formulas/);
  exam.settings.formula_sheet.enabled=true;exam.settings.formula_sheet.exam_id='foreign';
  assert.doesNotMatch(await render(),/Approved formulas/);
});
await test('non-creator and absent tenant are rejected',async()=>{ctx.allowed=false;await assert.rejects(render(),/NOT_FOUND/);ctx.allowed=true;ctx.org=null;await assert.rejects(render(),/NOT_FOUND/);});
await test('foreign tenant exam and quiz cannot load',async()=>{ctx.org.id='org-b';await assert.rejects(render(),/NOT_FOUND/);ctx.org.id='org-a';quiz=null;await assert.rejects(render(),/NOT_FOUND/);});
await test('unprintable or truncated paper does not expose print control',async()=>{count=2;prepared=[];const old=db.from;db.from=function(table){const q=old(table);if(table==='quiz_questions'){q.then=(resolve)=>Promise.resolve({count:3,error:null}).then(resolve);}return q;};try{const html=await render();assert.ok(html.includes('complete paper could not be loaded'));assert.ok(!html.includes('Print / PDF'));}finally{db.from=old;}});
await test('the answer sheet view numbers every question with writing space',async()=>{const html=await render('sheet');assert.match(html,/answer sheet/);assert.match(html,/Question 1/);assert.match(html,/Candidate name:/);assert.match(html,/\[2 marks\]/);});
await test('candidate packets carry one named packet per candidate',async()=>{const html=await render('packets');assert.match(html,/Candidate packets/);assert.match(html,/Ada Lovelace/);assert.match(html,/Bo Chen/);assert.equal((html.match(/Answer sheet/g)||[]).length>=2,true,'each packet repeats the sheet');assert.match(html,/print:break-before-page/,'later packets start on a new page');});
await test('the marker grid view prints a table for the marker',async()=>{const html=await render('markers');assert.match(html,/marker grid/i);assert.match(html,/Awarded/);assert.match(html,/Single mark/);});
await test('an unknown mode falls back to the question paper',async()=>{const html=await render('nonsense');assert.match(html,/Examination questions/);assert.doesNotMatch(html,/paper-packet/,'no packet body is rendered for an unknown mode');});
await test('matching and multi-part questions render their structure on paper',async()=>{
  prepared=[
    {quiz_question_id:'qq',question_id:'q1',type:'matching',prompt:'Match each rule to its description',points:5,options:[],match_mode:'match',matching_lefts:['Rule one','Rule two'],matching_rights:['Choice B','Choice A'],answerLines:3},
    {quiz_question_id:'qq2',question_id:'q2',type:'assess_parts',prompt:'Answer the survey',points:10,options:[],assess_parts:[{id:'p1',label:'(a)',prompt:'Name the variable',kind:'text',points:4},{id:'p2',label:'(b)',prompt:'State the type',kind:'text',points:6}],answerLines:8},
  ];
  const html=await render();
  for(const text of ['Match each rule to its description','Rule one','Rule two','Choice A','Choice B','Answer the survey','Name the variable','State the type','[4 marks]','[6 marks]'])assert.ok(html.includes(text),text);
  assert.match(html,/Answer space for part/,'each part gets its own writing space');
});
console.log(`\n${n} paper page checks passed (server render; mocked auth/database).`);

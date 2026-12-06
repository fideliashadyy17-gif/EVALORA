// Lets the suite's synthetic module resolve the library's own imports (see
// scripts/_harness-modules.mjs). Must be first so the resolver is installed
// before any module is compiled.
import "../scripts/_harness-modules.mjs";
// Component interaction checks; these do not replace browser E2E.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Module } from 'node:module';
import path from 'node:path';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import ts from 'typescript';
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const file = path.resolve('scripts/__virtual_question_runner.cjs');
const js = ts.transpileModule(readFileSync('src/components/QuestionRunner.tsx', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } }).outputText;
const originalLoad = Module._load;
Module._load = function(request, parent) {
  if (parent?.filename === file) {
    if (request === './ui') return Object.fromEntries(['Button', 'Input', 'Textarea'].map((name) => [name, (props) => React.createElement({Button:'button', Input:'input', Textarea:'textarea'}[name], props)]));
    if (request === '@/components/MathAnswerInput') {
      // Interaction-faithful stand-in: a plain input plus the ∑ keyboard toggle.
      const MathAnswerInput = ({ value, onChange, onCommit, disabled, placeholder, ariaLabel, unit }) => {
        const [showKb, setShowKb] = React.useState(false);
        return React.createElement('div', null,
          React.createElement('input', { value, disabled: Boolean(disabled), placeholder, 'aria-label': ariaLabel,
            onChange: (event) => onChange(event.target.value),
            onKeyDown: (event) => { if (event.key === 'Enter' && String(value).trim()) onCommit?.(); } }),
          unit ? React.createElement('span', null, unit) : null,
          React.createElement('button', { type: 'button', disabled: Boolean(disabled), 'aria-label': 'Show the math keyboard', onClick: () => setShowKb((v) => !v) }, '∑'),
          showKb ? React.createElement('div', { 'data-testid': 'math-keyboard-panel' }) : null);
      };
      return { MathAnswerInput };
    }
    if (request === './MathText') return { MathText: ({text}) => text };
    if (request === './RichContent') return { RichContent: ({text}) => text };
    if (request === '@/lib/utils') return { cn: (...args) => args.filter(Boolean).join(' ') };
    if (request === '@/lib/examExperience') return { DEFAULT_EXAM_EXPERIENCE: { premium: true, duplicateProtection: true, languageLock: true, floatingCalculator: true, interactiveMathTools: true, premiumMathInterface: true }, examExperienceFromLimits: () => ({ premium: true, duplicateProtection: true, languageLock: true, floatingCalculator: true, interactiveMathTools: true, premiumMathInterface: true }) };
    if (request === '@/components/DragDropResponse') return { DragDropResponse: () => null };
    if (request === '@/lib/responseTools') return { responseWorkspaceFor: () => ({ tools: ['rich_text', 'math'], graph: { enabled: false, title: 'Graph', instructions: '', allowFunctions: true, starter: null }, geometry: { enabled: false, title: 'Geometry', instructions: '', starter: null }, guidance: '', requirement: 'any', source: 'inferred', calculator: { enabled: false, scientific: false } }) };
    if (request === '@/components/response/StructuredResponseEditor') {
      const StructuredResponseEditor = ({ initial, emit, onDirtyChange, onPayloadChange, disabled, submitLabel }) => {
        const [text, setText] = React.useState(typeof initial?.text === 'string' ? initial.text : '');
        const [dirty, setDirty] = React.useState(false);
        return React.createElement('div', { 'data-structured': true },
          React.createElement('textarea', { value: text, disabled: Boolean(disabled), onChange: (event) => { const payload={text:event.target.value}; setText(event.target.value); setDirty(true); onDirtyChange?.(true); onPayloadChange?.(payload); } }),
          React.createElement('button', { disabled: Boolean(disabled) || !dirty, onClick: () => { if (emit({ text }) !== false) { setDirty(false); onDirtyChange?.(false); } } }, submitLabel));
      };
      return { StructuredResponseEditor };
    }
    if (request === './response/MathWorkspaceSheet') {
      // Interaction-faithful stand-in: one textarea per section plus the submit
      // button the sheet renders, so dirty/emit wiring can be checked without a
      // full Tiptap + canvas stack.
      const MathWorkspaceSheet = ({ definition, value, onChange, onSubmit, disabled, submitLabel }) => {
        const sections = definition?.sections ?? [];
        const [text, setText] = React.useState(() => Object.values(value?.sections ?? {})[0]?.content?.[0]?.content?.[0]?.text ?? '');
        return React.createElement('div', { 'data-math-workspace': true },
          React.createElement('textarea', { value: text, disabled: Boolean(disabled), 'aria-label': 'Section 1',
            onChange: (event) => { setText(event.target.value); onChange?.({ sections: { [sections[0]?.id ?? 'solution']: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: event.target.value }] }] } } }); } }),
          React.createElement('button', { type: 'button', disabled: Boolean(disabled), onClick: () => onSubmit?.({ sections: { [sections[0]?.id ?? 'solution']: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] } } }) }, submitLabel));
      };
      return { MathWorkspaceSheet };
    }
    if (request === '@/lib/mathWorkspace') {
      // The real model: pure TypeScript with no imports of its own.
      const outFile = path.resolve('scripts/__virtual_math_workspace.cjs');
      const outJs = ts.transpileModule(readFileSync('src/lib/mathWorkspace.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
      const outModule = new Module(outFile); outModule.filename = outFile; outModule.paths = Module._nodeModulePaths(path.dirname(outFile));
      outModule._compile(outJs, outFile);
      return outModule.exports;
    }
    if (request === '@/components/Calculator') {
      const CalculatorLauncher = () => React.createElement('button', { type: 'button', 'data-testid': 'calculator-launcher' }, 'Calculator');
      return { CalculatorLauncher };
    }
    if (request === '@/lib/matchDnd') {
      const dndFile = path.resolve('scripts/__virtual_match_dnd.cjs');
      const dndJs = ts.transpileModule(readFileSync('src/lib/matchDnd.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
      const dndModule = new Module(dndFile); dndModule.filename = dndFile; dndModule.paths = Module._nodeModulePaths(path.dirname(dndFile));
      dndModule._compile(dndJs, dndFile);
      return dndModule.exports;
    }
  }
  return originalLoad.apply(this, arguments);
};
const virtual = new Module(file); virtual.filename = file; virtual.paths = Module._nodeModulePaths(path.dirname(file)); virtual._compile(js, file);
Module._load = originalLoad;
const { QuestionRunner } = virtual.exports;
const question = (type) => ({quiz_question_id:'qq', question_id:'q', type, prompt:'Question', points:1, media_url:null, media_type:null, options:[{id:'a',label:'A'},{id:'b',label:'B'}], matching_lefts:['L'], matching_rights:['R']});
async function render(type, onAnswer, dirty) { let tree; await act(() => { tree = TestRenderer.create(React.createElement(QuestionRunner, { question:question(type), onAnswer, ...(dirty ? {onDirtyChange:dirty} : {}) })); }); return tree; }
async function click(node) { await act(() => node.props.onClick()); }
const buttons = (tree) => tree.root.findAllByType('button');
const saveButton = (tree) => buttons(tree).find((node) => node.props.children === 'Submit answer');
let count = 0;
async function test(name, fn) { await fn(); console.log(`  ✓ ${name}`); count++; }
for (const [type, tag, value, expected] of [['short_answer','input','hello',{text:'hello'}],['open_ended','textarea','essay',{text:'essay'}],['numeric','input','2.5',{value:2.5}]]) {
  await test(`${type}: edit marks dirty and accepted save clears it`, async () => {
    const changes=[], answers=[]; const tree = await render(type, (a) => { answers.push(a); return true; }, (d) => changes.push(d));
    await act(() => tree.root.findByType(tag).props.onChange({target:{value}})); assert.deepEqual(changes,[true]);
    await click(saveButton(tree)); assert.deepEqual(answers,[expected]); assert.deepEqual(changes,[true,false]); await act(() => tree.unmount());
  });
}
await test('multiple selection stays dirty if save is rejected', async () => {
  const changes=[]; const tree=await render('multiple_select', () => false, (d) => changes.push(d));
  await click(buttons(tree)[0]); await click(saveButton(tree)); assert.deepEqual(changes,[true]); await act(() => tree.unmount());
});
await test('ordering and matching edits are marked and saved', async () => {
  for (const type of ['ordering','matching']) {
    const changes=[], answers=[]; const tree=await render(type, (a) => {answers.push(a); return true;}, (d) => changes.push(d));
    if (type==='ordering') await click(buttons(tree).find((b) => b.props.children==='↓' && !b.props.disabled));
    else { await click(tree.root.findAll((n) => n.type==='button' && n.props['aria-pressed']!==undefined)[0]); await click(tree.root.findByProps({'aria-label':'Row L'})); }
    await click(saveButton(tree)); assert.deepEqual(changes,[true,false]); assert.deepEqual(answers[0], type==='ordering'? {order:['B','A']} : {pairs:[{left:'L',right:'R'}]}); await act(() => tree.unmount());
  }
});
await test('tap answer rejection stays dirty; success clears', async () => {
  const changes=[]; let accept=false; const tree=await render('single_choice', () => accept, (d) => changes.push(d));
  await click(buttons(tree)[0]); assert.deepEqual(changes,[true]); accept=true; await click(buttons(tree)[1]); assert.deepEqual(changes,[true,true,false]); await act(() => tree.unmount());
});
await test('older asynchronous acceptance does not clear newer edits', async () => {
  let resolve; const promise = new Promise((r) => {resolve=r;}); const changes=[];
  const tree=await render('short_answer', () => promise, (d) => changes.push(d));
  const input=tree.root.findByType('input'); await act(() => input.props.onChange({target:{value:'old'}})); await click(saveButton(tree));
  await act(() => input.props.onChange({target:{value:'new'}})); await act(async () => {resolve(true); await promise;});
  assert.deepEqual(changes,[true,true]); await act(() => tree.unmount());
});
await test('live session without draft tracking still sends tap and typed answers', async () => {
  const answers=[]; let tree=await render('single_choice', (a) => answers.push(a)); await click(buttons(tree)[0]); await act(() => tree.unmount());
  tree=await render('short_answer', (a) => answers.push(a)); await act(() => tree.root.findByType('input').props.onChange({target:{value:'live'}})); await click(saveButton(tree));
  assert.deepEqual(answers,[{option_id:'a'},{text:'live'}]); await act(() => tree.unmount());
});
await test('malformed persisted answers show a warning and disable editing instead of crashing or overwriting', async () => {
  for (const [type, initial] of [
    ['single_choice',{option_id:{id:'a'}}], ['single_choice','invalid'], ['short_answer',[]], ['multiple_select',{option_ids:{a:true}}],
    ['ordering',{order:'not-an-array'}], ['ordering',{order:['A',null]}],
    ['matching',{pairs:'not-an-array'}], ['matching',{pairs:[null]}], ['matching',{pairs:[{left:'L',right:3}]}], ['matching',{pairs:[{left:'L',right:'R'},{left:'L',right:'Q'}]}],
    ['short_answer',{text:{}}], ['numeric',{value:{}}], ['numeric',{value:'abc'}], ['open_ended',{text:[]}],
  ]) {
    let tree; const answers=[];
    await act(() => {tree=TestRenderer.create(React.createElement(QuestionRunner,{question:question(type),initial,onAnswer:a=>answers.push(a)}));});
    assert.equal(tree.root.findAllByProps({role:'alert'}).length,1,type);
    // Every ANSWER control stays locked so a corrupt value is never overwritten
    // by a stray tap... and the candidate is given exactly one way out: an
    // explicit recovery control, never a silent dead end (resume-after-outage).
    const recover = tree.root.findAll((n) => n.props?.['data-testid'] === 'recover-saved-answer');
    assert.equal(recover.length,1,`${type} recovery control`);
    assert.equal(recover[0].props.disabled,undefined,`${type} recovery control is usable`);
    for (const tag of ['button','input','textarea','select']) for (const control of tree.root.findAllByType(tag)) {
      if (control === recover[0]) continue;
      assert.equal(control.props.disabled,true,`${type} ${tag}`);
    }
    assert.equal(answers.length,0);await act(()=>tree.unmount());
  }
});
await test('valid previously saved answers are restored without a warning', async () => {
  for(const [type,initial] of [['multiple_select',{option_ids:['a']}],['ordering',{order:['B','A']}],['matching',{pairs:[{left:'L',right:'R'}]}],['short_answer',{text:'saved'}],['numeric',{value:2.5}]]){
    let tree;await act(()=>{tree=TestRenderer.create(React.createElement(QuestionRunner,{question:question(type),initial,onAnswer:()=>{}}));});
    assert.equal(tree.root.findAllByProps({role:'alert'}).length,0,type);
    if(type==='matching')assert.equal(tree.root.findAllByProps({'aria-label':'Remove R'}).length,1);
    if(type==='short_answer')assert.equal(tree.root.findByType('input').props.value,'saved');
    if(type==='numeric')assert.equal(tree.root.findByType('input').props.value,'2.5');
    if(type==='multiple_select')assert.equal(saveButton(tree).props.disabled,false);
    await act(()=>tree.unmount());
  }
});
await test('typed-letter matching: one box per definition, P–U only, saved in one answer', async () => {
  const definitions = [
    'Diagram showing distribution shape while retaining every exact raw data value',
    'Formula for frequency density when constructing an unequal-width histogram',
    'Exact formula for the population standard deviation σ of N values',
    'Graph used to estimate median, quartiles and percentiles of grouped continuous data',
  ];
  const letters = {0:'T',1:'P',2:'Q',3:'R'};
  const answers = [];
  const letterQuestion = {
    ...question('matching'),
    points: 4,
    match_mode: 'letters',
    matching_lefts: definitions,
    matching_rights: [],
    matching_rows: definitions.map((left, i) => ({ label: String(15 + i), criterion: i === 0 || i === 3 ? 'C' : 'A', left })),
  };
  let tree;
  await act(() => { tree = TestRenderer.create(React.createElement(QuestionRunner, {
    question: letterQuestion,
    initial: { pairs: [{ left: definitions[0], right: 't' }] },
    onAnswer: (answer) => { answers.push(answer); return true; },
  })); });
  const boxes = tree.root.findAll((node) => node.type === 'input' && String(node.props['aria-label'] ?? '').startsWith('Letter for question'));
  assert.equal(boxes.length, 4);
  assert.equal(boxes[0].props.value, 'T', 'a saved lower-case letter is shown in capitals');
  assert.equal(boxes[0].props.maxLength, 1);
  assert.equal(boxes[0].props['aria-describedby'], boxes[0].props.id + '-prompt');
  // Typing a lower-case letter stores the normalised capital.
  await act(() => boxes[1].props.onChange({ target: { value: 'p' } }));
  assert.deepEqual(answers.at(-1), { pairs: [{ left: definitions[0], right: 'T' }, { left: definitions[1], right: 'P' }] });
  assert.equal(tree.root.findAll((node) => node.type === 'input')[1].props.value, 'P');
  // A letter outside P–U is blocked and leaves the saved field untouched.
  const before = answers.length;
  await act(() => tree.root.findAll((node) => node.type === 'input')[1].props.onChange({ target: { value: 'A' } }));
  assert.equal(answers.length, before);
  assert.equal(tree.root.findAll((node) => node.type === 'input')[1].props.value, 'P');
  // All four fields can be entered and travel in one `pairs` payload.
  for (let i = 0; i < 4; i++) {
    await act(() => tree.root.findAll((node) => node.type === 'input')[i].props.onChange({ target: { value: letters[i].toLowerCase() } }));
  }
  const saved = answers.at(-1).pairs;
  assert.equal(saved.length, 4);
  assert.deepEqual(saved.map((pair) => pair.right), ['T','P','Q','R']);
  assert.equal(new Set(saved.map((pair) => pair.left)).size, 4);
  // A rejected character never clears an existing answer.
  await act(() => tree.root.findAll((node) => node.type === 'input')[0].props.onChange({ target: { value: 'Z' } }));
  assert.equal(tree.root.findAll((node) => node.type === 'input')[0].props.value, 'T');
  await act(() => tree.unmount());
});
await test('typed assess-parts submit carries the newest per-part construction before its own save', async () => {
  const answers=[];
  const assessQuestion={
    ...question('assess_parts'),
    assess_parts:[{id:'method',label:'(a)',prompt:'Give the ratio.',kind:'text',points:2,hints:['Identify the quantities first.','Write the ratio in simplest form.']}],
    response_workspace:{tools:['rich_text'],guidance:'Show your method.'},
  };
  let tree;
  await act(() => { tree=TestRenderer.create(React.createElement(QuestionRunner,{question:assessQuestion,onAnswer:(answer)=>{answers.push(answer);return true;}})); });
  await click(buttons(tree).find((button) => JSON.stringify(button.props.children).includes('Show your working')));
  const typed=tree.root.findByProps({'aria-label':'Answer for part (a)'});
  await act(() => typed.props.onChange({target:{value:'3:5'}}));
  const working=tree.root.findByType('textarea');
  await act(() => working.props.onChange({target:{value:'Scale both quantities by 2.'}}));
  await click(buttons(tree).find((button) => button.props.children==='Submit answer'));
  assert.deepEqual(answers,[{parts:{method:'3:5'},working:{method:{text:'Scale both quantities by 2.'}}}]);
  await act(() => tree.unmount());
});
console.log(`\n${count} QuestionRunner interaction checks passed (React test renderer; no browser).`);

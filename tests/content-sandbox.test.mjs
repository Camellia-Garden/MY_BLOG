import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {parse} from 'acorn';
const context={window:{}};vm.createContext(context);vm.runInContext(readFileSync(new URL('../content-sandbox.js',import.meta.url),'utf8'),context);
const instrument=context.window.BlogSandbox.instrument;
test('budget instrumentation preserves directives, arrow return values and loop control',()=>{
  const source='"use strict"; function f(n) { "use strict"; let sum=0; for(let i=0;i<n;i++) { if(i===2)continue; sum+=i; } return sum; } const arrow=x=>x*2; result=[f(5),arrow(3),(()=>this)()];';
  const output=instrument(source,parse,'guard');assert.ok(output.startsWith('"use strict";'));
  const env={guard(){},result:null};vm.runInNewContext(output,env);assert.equal(env.result[0],8);assert.equal(env.result[1],6);
});
test('common synchronous infinite loops are interrupted by inserted budget checks',()=>{
  for(const source of ['while(true){}','for(;;);','do {} while(true);','let f=()=>f();f();']) {
    let calls=0;const output=instrument(source,parse,'guard');assert.throws(()=>vm.runInNewContext(output,{guard(){if(++calls>100)throw Error('budget');}},{timeout:500}),/budget/);
  }
});

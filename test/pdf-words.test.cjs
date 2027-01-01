const test = require('node:test');
const assert = require('node:assert/strict');
const { pdfRun,pdfRects } = require('../src/pdf-words');

function line(text,start,expected,selection) {
  const node={firstChild:{nodeType:3,data:text},childNodes:{length:1}};
  const page={isConnected:true,contains:()=>true,ownerDocument:{createRange:()=>({
    setStart(n,i){this.lo=i;},setEnd(n,i){this.hi=i;},toString(){return text.slice(this.lo,this.hi);},
    getClientRects(){return [{left:this.lo,top:10,width:this.hi-this.lo,height:10}];}
  })}};
  return pdfRun(node,page,start,expected,selection);
}
test('compact speech offsets clip exact selected characters without touching neighbouring words',()=>{
  const run=line('Do go go now',0,'gogo',{selectionStart:3,selectionEnd:8});
  const result=pdfRects([run],'go go',{start:3,end:5});
  assert.equal(result[0].rect.left,6);
  assert.equal(result[0].rect.width,2);
  assert.equal(line('A different token',0,'token'),null);
});
test('a hyphenated word can span two lines or pages; partial or stale runs paint nothing',()=>{
  const a=line('sun-',0,'sun'), b=line('light.',3,'light.');
  const draw=runs=>pdfRects(runs,'sunlight.',{start:0,end:8});
  assert.deepEqual(draw([a,b]).map(r=>r.rect.width),[3,5]);
  assert.deepEqual(draw([a]),[]);
  assert.deepEqual(draw([a,a,b]),[]);
  b.text.data='stale.';
  assert.deepEqual(draw([a,b]),[]);
});
test('nonliteral math, omitted symbols and a wrong repeated token do not get synthetic coordinates',()=>{
  const run=line('x',0,'x');
  assert.deepEqual(pdfRects([run],'y',{start:0,end:1}),[]);
  assert.equal(line('x = 2',0,'xequals2'),null);
  assert.equal(line('方程',0,'公式'),null);
  assert.deepEqual(pdfRects([run],'x',{start:-2,end:1}),[]);
});

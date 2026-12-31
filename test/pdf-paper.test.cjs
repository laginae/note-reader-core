'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { extractPdfTextLayout, paperChanges, mergePaperChanges, addProseRuns } = require('..');

const item = (str,x,y) => ({str,width:30,height:10,transform:[10,0,0,10,x,y]});
const items = [item('Table 5',20,360),item('Place',20,330),item('Code',130,330),
  item('Harbor',20,300),item('17',130,300),item('Lake',20,270),item('53',130,270)];
const ops = {constructPath:1, moveTo:2, lineTo:3};
const rules = [350,320,250].flatMap(y=>[15,125].map(x=>[[2,3],[x,y,x+110,y]]));
const list = {fnArray:rules.map(()=>1),argsArray:rules};

test('flipped, full-width booktabs rules require complete aligned rows',()=>{
  const layout=extractPdfTextLayout(items,{viewport:{width:400,height:600}});
  const codes={...ops,transform:12,fill:22,rectangle:19};
  const drawing={fnArray:[12,1,1,1,22],argsArray:[[1,0,0,-1,15,400],
    [20,[Float32Array.of(0,0,50,1,220,50)]],
    [22,[Float32Array.of(0,0,80,1,220,80,1,220,79,1,0,79,4)]],
    [[19],[0,150,220,-.5]],null]};
  const changes=paperChanges(layout,items,drawing,codes,{academicTableRepeatHeaders:false});
  assert.match([...changes.values()].map(m=>m.text).join(' '),/Row 2\. Lake; 53/);
  const partial=items.slice(0,-1);
  assert.equal(paperChanges(extractPdfTextLayout(partial),partial,drawing,codes,{}).size,0);
  assert.deepEqual(mergePaperChanges(layout,changes,[],layout.text.slice(-10)),[]);
});

test('flipped segmented rules preserve endpoints and ignore skewed geometry',()=>{
  const flipped={fnArray:[12,...list.fnArray],argsArray:[[1,0,0,-1,0,400],
    ...rules.map(([codes,[x,y,end]])=>[codes,[end,400-y,x,400-y]])]};
  const layout=extractPdfTextLayout(items);
  assert.ok(paperChanges(layout,items,flipped,{...ops,transform:12},{}).size);
  flipped.argsArray[0][2]=.2;
  assert.equal(paperChanges(layout,items,flipped,{...ops,transform:12},{}).size,0);
});

test('only a complete, unambiguous table becomes speech rows', () => {
  const layout=extractPdfTextLayout(items,{viewport:{width:400,height:600}});
  const changes=paperChanges(layout,items,list,ops,{academicTableRepeatHeaders:false});
  const before=JSON.stringify(layout);
  const spoken=mergePaperChanges(layout,changes,[],layout.text).map(c=>c.text).join('\n');
  assert.match(spoken,/Table columns: Place; Code/);
  assert.match(spoken,/Row 2\. Lake; 53/);
  assert.deepEqual(mergePaperChanges(layout,changes,[],layout.text.slice(layout.text.indexOf('Lake'))),[]);
  const duplicate = { ...layout,lines:[...layout.lines,{...layout.lines.at(-1),y:110}] };
  assert.deepEqual(mergePaperChanges(duplicate,changes,[],layout.text),[]);
  const partial=extractPdfTextLayout(items.slice(0,-1),{viewport:{width:400,height:600}});
  assert.equal(paperChanges(partial,items,list,ops,{}).size,0);
  assert.equal(JSON.stringify(layout),before);
});

test('drawing labels shared with prose are retained and explicit references stay in order', () => {
  const line = {text:'North',xMin:30,y:420};
  const layout = {lines:[line,{...line,y:120}]};
  const marks = new Map([[line,{kind:'figure',text:''}]]);
  assert.deepEqual(mergePaperChanges(layout,marks,[],'North\nNorth'),[]);
  const runs=[];
  addProseRuns({text:'See Eq. (4d) and Eqs. (7a) to (8b).'},runs);
  assert.equal(runs[0].speech,'equation 4 d');
  assert.equal(runs.length,2);
  const normal=[];
  addProseRuns({text:'See the index (optional).'},normal);
  assert.deepEqual(normal,[]);
});

test('repeated values may be suppressed together, never applied to a partial range or conflicting row', () => {
  const lines=['Shade','Blue','Blue'].map((text,i)=>({text,xMin:25,y:200-12*i}));
  const source=lines.map(l=>l.text).join('\n');
  const marks=new Map(lines.map(line=>[line,{kind:'table',text:'',source}]));
  const merge=(rows,range)=>mergePaperChanges({lines:rows},marks,[],range);
  assert.equal(merge(lines,source).length,3);
  assert.equal(merge(lines,'Blue\nBlue').length,0);
  assert.equal(merge([...lines,{text:'Blue',xMin:20,y:50}],source).length,0);
  marks.get(lines.at(-1)).text='Row 2. Blue';
  assert.equal(merge(lines,source).length,0);
});

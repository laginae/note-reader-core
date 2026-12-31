'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { pdfDrawingEvidence } = require('../src/pdf-paper');

const ops = {save:10, restore:11, transform:12, moveTo:13, lineTo:14, curveTo:15,
  curveTo2:16, curveTo3:17, closePath:18, rectangle:19, stroke:20, fill:22, constructPath:91};
const line = (y) => [0,10,y,1,80,y];
const box = (y) => [...line(y),1,80,y+1,1,10,y+1];
const rules = (...entries) => pdfDrawingEvidence({
  fnArray:entries.map(([op])=>op), argsArray:entries.map(([,args])=>args),
},ops).rules;
const stroke = path => [ops.constructPath,[ops.stroke,Float32Array.from(path)]];

test('v6 curves discard the whole curved subpath, not later independent strokes', () => {
  for (const curve of [[3,0,1,2,3], [3,40,60,80,70], [2,0,1,2,3,4,0]]) {
    const path = [...line(100), ...curve, 1,80,100, 4, ...line(200), 4];
    assert.deepEqual(rules(stroke(path)), rules(stroke(line(200))));
    assert.deepEqual(rules(stroke([...line(100), ...curve])), []);
    assert.deepEqual(rules(stroke([...line(100), ...curve, ...line(200)])), rules(stroke(line(200))));
  }
});

test('packed close 3 is legacy only when the v6 stream does not parse', () => {
  const filled = (...paths) => [ops.constructPath,[ops.fill,paths.map(path=>Float32Array.from(path))]];
  const paths = [[...box(10),3, ...box(20),3], [...box(30),3], [...box(40),4]];
  assert.deepEqual(rules(filled(...paths)).map(r=>r.y), [10,20,30,40]);
  assert.deepEqual(rules(filled([...box(10),3,0,1,2,3,4, ...box(20),4])).map(r=>r.y), [20]);
  assert.deepEqual(rules(filled([...box(10),3,50,12,30], [...box(20),4])).map(r=>r.y), [20]);
  assert.deepEqual(rules(stroke([...line(10),3,0,0,0])), []);
  assert.deepEqual(rules(stroke([...line(10),2,0,1,2,3,4])), []);
});

test('parallel curve opcodes advance by their own arity and keep rectangle alignment', () => {
  for (const [code, arity] of [[ops.curveTo,6],[ops.curveTo2,4],[ops.curveTo3,4]]) {
    const codes = [ops.moveTo,ops.lineTo,code,ops.closePath,ops.rectangle];
    const values = [10,100,80,100,...Array(arity).fill(0),20,200,50,1];
    const result = rules([ops.constructPath,[codes,values]], [ops.stroke]);
    assert.deepEqual(result.map(r=>[r.x,r.y,r.width]), [[20,200,50]]);
  }
});

test('unmatched restores preserve the current transform, including a saved unsupported one', () => {
  const path = stroke(line(20));
  const result = rules([ops.restore], path, [ops.transform,[2,0,0,-1,5,100]], [ops.restore], path,
    [ops.save], [ops.transform,[0,1,-1,0,0,0]], [ops.save], [ops.restore], path,
    [ops.restore], [ops.restore], path);
  assert.deepEqual(result.map(r=>[r.x,r.y,r.width]), [[10,20,70],[25,80,140],[25,80,140]]);
});

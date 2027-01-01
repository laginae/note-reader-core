'use strict';

const { compactSpan } = require('./word-sync');
const compact = s => s.replace(/\s/g,'');

// Run positions are relative to the compact speech chunk. Never estimate a
// glyph width, search for a single word, or expand a partial match to a line.
function pdfRun(node, page, start, expected, selection, row, extent) {
  const text = node.firstChild;
  if (!page || !expected || !Number.isInteger(start) || text?.nodeType !== 3 || node.childNodes.length !== 1) return null;
  const raw = text.data, first = selection?.selectionStart ?? 0, limit = selection?.selectionEnd ?? raw.length;
  if (first < 0 || limit > raw.length || first >= limit) return null;
  const positions = [];
  for (let i=first; i<limit; i++) if (!/\s/.test(raw[i])) positions.push(i);
  const value = compact(raw.slice(first, limit));
  if (value !== expected && value !== expected+'-') return null;
  return { text, raw, page, start, end:start+expected.length, positions, row, extent };
}

// PDF.js may use a wider substitute font in the invisible text layer.
// Preserve measured glyph advances and correct only a verified full run,
// without changing selection geometry or extrapolating across columns.
const metrics = new WeakMap();
function fitPdfWidth(rect, node, extent, range) {
  if (!extent || !extent.width) return rect;
  const bounds=node.getBoundingClientRect();
  const scale=extent.width/bounds.width;
  if (!(scale>=.85 && scale<=1.15) || Math.abs(bounds.width-extent.width)<1) return rect;
  let left=bounds.left+(rect.left-bounds.left)*scale, width=rect.width*scale;
  // A generic sans face can resolve to a different system font in PDF.js
  // and in the host's text layer. Only use the alternate metrics if the
  // full span independently agrees with the recorded width.
  if (range && node.style?.fontFamily==='sans-serif' && node.textContent.length<=512 &&
      /^[\x20-\x7e]+$/.test(node.textContent) && node.ownerDocument.defaultView?.CanvasRenderingContext2D) {
    const doc=node.ownerDocument;
    if (!metrics.has(doc)) metrics.set(doc,doc.createElement('canvas').getContext('2d'));
    const ctx=metrics.get(doc), raw=node.textContent;
    if (ctx) {
      ctx.font=doc.defaultView.getComputedStyle(node).fontSize+' Arial';
      const full=ctx.measureText(raw).width;
      if (full>0 && Math.abs(full-extent.width)<=Math.max(.5,extent.width*.005)) {
        const at=i=>ctx.measureText(raw.slice(0,i)).width*extent.width/full;
        const x=at(range.startOffset), end=at(range.endOffset);
        if (end>x) { left=bounds.left+x; width=end-x; }
      }
    }
  }
  return {left,right:left+width,top:rect.top,bottom:rect.top+rect.height,width,height:rect.height};
}

function pdfRects(runs, chunk, cue) {
  const span = compactSpan(chunk, cue);
  if (!span || span.end <= span.start) return [];
  const wanted = compact(chunk.slice(cue.start,cue.end));
  const results = [];
  let cursor = span.start, found = '';
  for (const run of runs) {
    if (run.start >= span.end || run.end <= span.start) continue;
    const from = Math.max(span.start,run.start), to = Math.min(span.end,run.end);
    const {text,raw,page,positions,row} = run;
    if (from !== cursor || !page.isConnected || text.data !== raw || !page.contains(text)) return [];
    const range = page.ownerDocument.createRange();
    if (!range.getClientRects) return [];
    range.setStart(text,positions[from-run.start]);
    range.setEnd(text,positions[to-run.start-1]+1);
    found += compact(range.toString());
    const rects = [...range.getClientRects()].filter(r => r.width>0 && r.height>0);
    if (!rects.length) return [];
    for (const rect of rects) results.push({ page, row, rect:fitPdfWidth(rect,text.parentElement,run.extent,range) });
    cursor = to;
  }
  return cursor===span.end && wanted===found ? results : [];
}

// The PDF text layer can be translucent. Use non-interactive page overlays
// that never mutate it or the selection. Reuse marks as playback advances.
class PdfInk {
  constructor(kind) { this.kind=kind; this.marks=[]; }
  clear() {
    for (const mark of this.marks) mark.remove();
    this.marks.length=0;
  }
  draw(rects) {
    if (!rects.length) { this.clear(); return false; }
    const boxes = new Map(), layout=[];
    for (const {page,rect} of rects) {
      if (!boxes.has(page)) boxes.set(page,page.getBoundingClientRect());
      const b=boxes.get(page);
      const x=rect.left-b.left,y=rect.top-b.top;
      if (!(b.width>0 && b.height>0 && x>=-2 && y>=-2 && x+rect.width<=b.width+2 && y+rect.height<=b.height+2)) {
        this.clear(); return false;
      }
      layout.push({page,left:x/b.width*100,top:y/b.height*100,width:rect.width/b.width*100,height:rect.height/b.height*100});
    }
    layout.forEach(({page,left,top,width,height},i)=>{
      let mark=this.marks[i];
      if (!mark || mark.parentNode!==page) {
        mark?.remove();
        this.marks[i]=mark=page.ownerDocument.createElement('div');
        mark.className='cozycat-pdf-ink cozycat-pdf-'+this.kind;
        mark.setAttribute('aria-hidden','true');
        page.appendChild(mark);
      }
      Object.assign(mark.style,{left:left+'%',top:top+'%',width:width+'%',height:height+'%'});
    });
    while (this.marks.length>layout.length) this.marks.pop().remove();
    return true;
  }
}

module.exports={pdfRun,pdfRects,PdfInk,fitPdfWidth};

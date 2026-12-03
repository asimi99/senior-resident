const fs=require('fs'); const src=fs.readFileSync(require('path').join(__dirname,'..','exam.js'),'utf8');
function grab(name){ const i=src.indexOf('function '+name+'('); let d=0,j=src.indexOf('{',i); for(let k=j;k<src.length;k++){ if(src[k]=='{')d++; else if(src[k]=='}'){d--; if(!d) return src.slice(i,k+1);} } }
eval(['exKeyLines','vqNums','optList','vqNorm','vqFull','vqTwin','vqScroll','vqWords','vqSame','vqSameQ','vqFrom','vqNumber','vqMissing','exClean','exStem'].map(grab).join('\n'));
const S=(n)=>'A '+(20+n)+'-year-old patient number '+n+' comes to the physician with a different complaint '+['cough','rash','pain','fever','fatigue','headache','vomiting','syncope'][n%8]+' word'+n+' alpha'+n+' beta'+n;
const O=(n)=>['A) drug'+n+'a','B) drug'+n+'b','C) drug'+n+'c'];
function page(p,n,extra){ return Object.assign({page:p,n:n,stem:S(n),opts:O(n),cont:false},extra||{}); }
// 1. Neuro 5 case: page 37's question misread as 36 after page 36 read correctly
let it=[]; for(let p=1;p<=40;p++) it.push(page(p,p)); it[36].n=36; // page 37 says 36
let q=vqFrom(it,[]); console.log('misread dup', q.length, vqMissing(q,40).join(','), q.find(x=>x.n===37).stem.includes('number 37'));
// 2. page 51 misread as 47 (ObGy shift)
it=[]; for(let p=1;p<=50;p++) it.push(page(p,p)); it[47].n=47; q=vqFrom(it,[]); console.log('misread back', q.length, vqMissing(q,50).join(','), q.find(x=>x.n===48).stem.includes('number 48'));
// 3. sequential set: same vignette, different questions
it=[]; for(let p=1;p<=10;p++) it.push(page(p,p)); it[5].stem=it[4].stem; q=vqFrom(it,[]); console.log('set kept', q.length);
// 4. continuation page + split question
it=[]; for(let p=1;p<=10;p++) it.push(page(p,p)); it.splice(5,0,{page:5.5,n:5,stem:'',opts:['D) extra'],cont:true}); q=vqFrom(it,[]); console.log('cont', q.length, q.find(x=>x.n===5).opts.length);
// 5. number read as 0 on a page
it=[]; for(let p=1;p<=10;p++) it.push(page(p,p)); it[6].n=0; q=vqFrom(it,[]); console.log('zero', q.length, vqMissing(q,10).join(','));
// 6. re-read of same page (double check) merges, does not duplicate
it=[]; for(let p=1;p<=10;p++) it.push(page(p,p)); q=vqFrom(it,[]); vqFrom([page(7,7)],q); console.log('reread', q.length);
console.log(['Surgery 3 - Questions v1.pdf','Surgery 3 - Answers v1.pdf','ObGy 5 - Questions v2 (1).pdf','Neuro 6 Answers.pdf','Pediatric 3 - Questions_v1.pdf'].map(exStem).join(' | '));
// 7. shared vignette, two questions, second misread as same number (Psych 4 48/49 style)
it=[]; for(let p=1;p<=10;p++) it.push(page(p,p)); it[5]={page:6,n:5,stem:it[4].stem.replace('word5','word5 bp 132'),opts:it[4].opts.slice(),cont:false}; q=vqFrom(it,[]); console.log('vignette misread', q.length, q.map(x=>x.n).join(','));
// 8. shared vignette with identical stem, different choices, both correct numbers
it=[]; for(let p=1;p<=10;p++) it.push(page(p,p)); it[5].stem=it[4].stem; q=vqFrom(it,[]); console.log('vignette same stem', q.length);
// 9. three questions on one vignette, one read with n=0
it=[]; for(let p=1;p<=10;p++) it.push(page(p,p)); it[5].stem=it[4].stem; it[6].stem=it[4].stem; it[6].n=0; q=vqFrom(it,[]); console.log('vignette x3', q.length, vqMissing(q,10).join(','));
// 10. same page screenshot read twice with same number (scrolled view)
it=[]; for(let p=1;p<=10;p++) it.push(page(p,p)); it.splice(5,0,Object.assign(page(6,5),{})); q=vqFrom(it,[]); console.log('scroll dup', q.length);
// 11. question split: stem on page 5, choices on page 6 with number repeated
it=[]; for(let p=1;p<=10;p++) it.push(page(p,p)); it[4].opts=[]; it.splice(5,0,{page:6,n:5,stem:'',opts:O(5),cont:true}); for(let k=6;k<it.length;k++) it[k].page+=0; q=vqFrom(it,[]); console.log('split', q.length, q.find(x=>x.n===5).opts.length);
// 12. two per page, q5 missing first pass, recovered on re-read of page 3
it=[]; for(let p=1;p<=25;p++){ it.push(page(p,2*p-1)); it.push(page(p,2*p)); } it=it.filter(x=>x.n!==5); q=vqFrom(it,[]); vqFrom([page(3,5),page(3,6)],q); console.log('reread recover', q.length, vqMissing(q,50).join(','));

/* choices that spill onto the next page */
(function(){
  var st='A 57-year-old woman comes to the physician because of fever and rash. Laboratory studies show values.\nBlood cultures are negative. Which of the following is the most appropriate next step in management?';
  var full=['A) Measurement of AFP','B) Serum parvovirus assay','C) Discontinuation of phenytoin','D) Prednisone','E) Switch to lisinopril','F) Bone marrow biopsy','G) Lymph node biopsy'];
  var r=vqFrom([{n:1,page:1,stem:st,opts:full.slice(0,2)},{n:0,page:2,stem:'Blood cultures are negative. Which of the following is the most appropriate next step in management?',opts:full},{n:2,page:3,stem:S(2),opts:O(2)}],[]);
  console.log('spill redo', r.length, r[0].opts.length, r.length===2&&r[0].opts.length===7?'ok':'FAIL');
  r=vqFrom([{n:1,page:1,stem:st,opts:full.slice(0,3)},{n:0,page:2,stem:'',opts:full.slice(3)},{n:2,page:3,stem:S(2),opts:O(2)}],[]);
  console.log('spill next letters', r.length, r[0].opts.length, r.length===2&&r[0].opts.length===7?'ok':'FAIL');
  r=vqFrom([{n:1,page:1,stem:st,opts:[]},{n:0,page:2,stem:'',opts:full},{n:2,page:3,stem:S(2),opts:O(2)}],[]);
  console.log('spill all choices', r.length, r[0].opts.length, r.length===2&&r[0].opts.length===7?'ok':'FAIL');
  r=vqFrom([{n:1,page:1,stem:S(1),opts:O(1)},{n:0,page:2,stem:S(2),opts:O(2)},{n:3,page:3,stem:S(3),opts:O(3)}],[]);
  console.log('unnumbered new question stays', r.length, r.length===3?'ok':'FAIL');
})();

/* both numbers checked; one question on two pages */
(function(){
  var st='A 45-year-old man remains hospitalized 2 days after surgery. Laboratory studies show the following values on admission and now.';
  var items=[]; for(var i=1;i<=6;i++){ if(i===3){ items.push({n:0,hn:3,page:3,stem:st,opts:[]}); items.push({n:0,hn:3,page:4,stem:'Urine studies show blood 3+. Which of the following is the most likely explanation?',opts:O(3)}); } else items.push({n:0,hn:i,page:i+(i>3?1:0),stem:S(i),opts:O(i)}); }
  var r=vqFrom(items,[]); var q3=r.filter(function(q){return q.n===3;})[0];
  console.log('header layout, split question', r.length, q3&&q3.opts.length, r.length===6&&q3&&q3.opts.length===3&&/Urine/.test(q3.stem)&&!r.some(function(q){return q.flag;})?'ok':'FAIL');
  items=[]; for(i=1;i<=6;i++) items.push({n:i===4?0:i,hn:i,page:i,stem:S(i),opts:O(i)});
  r=vqFrom(items,[]); console.log('one missing printed number is yellow', r.filter(function(q){return q.flag==='y';}).map(function(q){return q.n;}).join(','), r.length===6&&r.filter(function(q){return q.flag;}).length===1&&r[3].flag==='y'?'ok':'FAIL');
  items=[]; for(i=1;i<=6;i++) items.push({n:i,hn:i-1,page:i,stem:S(i),opts:O(i)});
  r=vqFrom(items,[]); console.log('header one behind is not flagged', r.filter(function(q){return q.flag;}).length===0&&r.length===6?'ok':'FAIL');
})();

(function(){
  var items=[]; for(var i=1;i<=6;i++) items.push({n:i===4?5:i,hn:0,page:i,stem:S(i),opts:O(i)});
  var r=vqFrom(items,[]); console.log('misread number rescued', r.map(function(q){return q.n;}).join(','), r.length===6&&r.map(function(q){return q.n;}).join(',')==='1,2,3,4,5,6'?'ok':'FAIL');
  items=[]; for(i=1;i<=6;i++) items.push({n:0,hn:0,page:i,stem:S(i),opts:O(i)});
  r=vqFrom(items,[]); console.log('no numbers anywhere is not flagged', r.length===6&&!r.some(function(q){return q.flag;})?'ok':'FAIL');
  var st='A 62-year-old man is transferred to the intensive care unit for treatment of persistent hypoxia with laboratory studies shown.';
  r=vqFrom([{n:0,hn:1,page:1,stem:S(1),opts:O(1)},{n:0,hn:2,page:2,stem:st,opts:[]},{n:0,hn:2,page:4,stem:'A chest x-ray is shown. Which of the following is the most appropriate next step in management?',opts:O(2)},{n:0,hn:3,page:5,stem:S(3),opts:O(3)}],[]);
  console.log('stem, figure page, then choices', r.length, r.length===3&&r[1].opts.length===3?'ok':'FAIL');
  var e={qs:[{n:5,stem:'x',opts:[{k:'A',t:'Chronic lead exposure'},{k:'B',t:'Congenital cytomegalovirus infection'}],ans:''},{n:6,stem:'y',opts:[{k:'A',t:'Cerebellar hematoma'},{k:'E',t:'Uncal herniation'}],ans:''},{n:2,stem:'z',opts:[{k:'A',t:'Central pontine myelinolysis'},{k:'B',t:'Stroke'}],ans:''},{n:29,stem:'w',opts:[{k:'A',t:'Volvulus'},{k:'D',t:'Pyloric stenosis'}],ans:''}]};
  var h=exKeyLines(e,[{t:'    5.b'},{t:'6.e Uncal herniation'},{t:'2. Central'},{t:'29) Pyloric stenosis'}],0);
  console.log('typed key lines', h, e.qs.map(function(q){return q.ans||'-';}).join(''), e.qs.map(function(q){return q.ans||'-';}).join('')==='BE-D'?'ok':'FAIL');
})();

(function(){
  var items=[]; for(var i=1;i<=8;i++) items.push({n:(i===2||i===3||i===6)?0:i,hn:0,page:i,stem:S(i),opts:O(i)});
  var r=vqFrom(items,[]); console.log('unnumbered runs that fit exactly are not flagged', r.map(function(q){return q.n;}).join(','), r.length===8&&!r.some(function(q){return q.flag;})?'ok':'FAIL');
})();
// Medicine 8 q48: choices are only letters pointing at labelled points on a graph
{ const o=optList(['A)','B)','C)','D)','E)']); console.log(o.length===5&&o[0].k==='A'&&o[0].t===''?'ok   letter-only choices kept':'FAIL letter-only choices '+JSON.stringify(o));
  const o2=optList(['A. Aspirin','B. Heparin','Heparin again']); console.log(o2.length===3?'ok   normal choices':'FAIL normal choices '+JSON.stringify(o2));
  const it=[]; for(let p=1;p<=10;p++) it.push(page(p,p)); it[7].opts=['A)','B)','C)','D)','E)']; const q=vqFrom(it,[]); console.log(q.length===10&&q.find(x=>x.n===8).opts.length===5?'ok   letter-only question kept':'FAIL letter-only question '+q.length); }
// Emergency Medicine 2 q50: one question on two scrolled screenshots, the first cut off after choice D
{ const it=[]; for(let p=1;p<=10;p++) it.push(page(p,p)); it[9].opts=['A) drug10a','B) drug10b']; it.push(Object.assign(page(11,10),{opts:['A) drug10a','B) drug10b','C) drug10c']}));
  const q=vqFrom(it,[]); console.log(q.length===10&&q.find(x=>x.n===10).opts.length===3?'ok   scrolled question with cut-off choices merged':'FAIL scrolled question '+q.length);
  const it2=[]; for(let p=1;p<=10;p++) it2.push(page(p,p)); it2.push(Object.assign(page(11,10),{opts:['A) other1','B) other2','C) other3']}));
  const q2=vqFrom(it2,[]); console.log(q2.length===11?'ok   same vignette, different choices kept apart':'FAIL vignette set '+q2.length); }

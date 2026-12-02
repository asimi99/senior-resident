const fs=require('fs'); const src=fs.readFileSync(require('path').join(__dirname,'..','exam.js'),'utf8');
function grab(name){ const i=src.indexOf('function '+name+'('); let d=0,j=src.indexOf('{',i); for(let k=j;k<src.length;k++){ if(src[k]=='{')d++; else if(src[k]=='}'){d--; if(!d) return src.slice(i,k+1);} } }
eval(['optList','vqNorm','vqFull','vqTwin','vqWords','vqSame','vqSameQ','vqFrom','vqNumber','vqMissing','exClean','exStem'].map(grab).join('\n'));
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

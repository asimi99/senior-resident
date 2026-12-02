const fs=require('fs');const src=fs.readFileSync(require('path').join(__dirname,'..','exam.js'),'utf8');
function grab(name){const i=src.indexOf('function '+name+'(');let d=0,j=src.indexOf('{',i);for(let k=j;k<src.length;k++){if(src[k]=='{')d++;else if(src[k]=='}'){d--;if(!d)return src.slice(i,k+1);}}}
eval(['exOptByText','exAnsLetter','applyAnswers'].map(grab).join('\n'));
const q=n=>({n,stem:'A previously healthy '+n+'-month-old boy is brought to the physician because of vomiting',opts:[{k:'A',t:'Formula intolerance'},{k:'B',t:'Gastroesophageal reflux disease'},{k:'C',t:'Intussusception'},{k:'D',t:'Pyloric stenosis'},{k:'E',t:'Volvulus'}],ans:''});
const T=(name,got,exp)=>console.log((got===exp?'ok  ':'FAIL')+' '+name+' '+got);
T('letter',exAnsLetter(q(1),'D',''),'D');T('lower',exAnsLetter(q(1),'d',''),'D');T('lettered line',exAnsLetter(q(1),'C) Intussusception',''),'C');
T('words in ans',exAnsLetter(q(1),'Pyloric stenosis',''),'D');T('words anst',exAnsLetter(q(1),'','pyloric stenosis'),'D');
T('nonsense',exAnsLetter(q(1),'Appendicitis',''),'');
const e={qs:[q(1),q(2)]};const hit=applyAnswers(e,[{n:1,ans:'',anst:'Pyloric stenosis',ex:'x'},{n:2,ans:'A'}]);T('apply',hit+e.qs[0].ans+e.qs[1].ans,'2DA');

// 4 poderes. Con herencia simple: una clase por combinación. Con composición: 4 piezas + 1 clase.
import fs from 'node:fs';
const P=['Vuela','Dispara','Rueda','Escuda'];const C=[];for(let m=0;m<16;m++)C.push(P.filter((_,i)=>m>>i&1));
let s='class Robot { usar(): string[] { return [] } }\n';const nom=c=>c.length?'Robot'+c.join(''):'Robot';
for(const c of C.filter(c=>c.length).sort((a,b)=>a.length-b.length)){const base=nom(c.slice(0,-1));s+=`class ${nom(c)} extends ${base} { usar() { return [...super.usar(), '${c.at(-1)}'] } }\n`}
s+=`export const H=[${C.map(nom)}].map(K=>new K().usar().join('+')).sort();\n`;
let t="type Poder=()=>string;\n"+P.map(p=>`const ${p.toLowerCase()}: Poder = () => '${p}';`).join('\n')+"\nclass Robot { constructor(private readonly poderes: Poder[]) {} usar() { return this.poderes.map(p=>p()) } }\n"+`const P=[${P.map(p=>p.toLowerCase())}];export const C=Array.from({length:16},(_,m)=>new Robot(P.filter((_,i)=>m>>i&1)).usar().join('+')).sort();\n`;
fs.writeFileSync('e5/h.ts',s);fs.writeFileSync('e5/c.ts',t);fs.writeFileSync('e5/j.ts',"import {H} from './h';import {C} from './c';console.log(H.length,C.length,JSON.stringify(H)===JSON.stringify(C));");
console.log('clases herencia',(s.match(/^class/gm)||[]).length,'composicion: piezas',(t.match(/^const \w+: Poder/gm)||[]).length,'clases',(t.match(/^class/gm)||[]).length);
// cambio: Dispara -> Dispara2
const hijas=s.split('\n').filter(l=>/^class/.test(l)&&/Dispara/.test(l)).length;console.log('clases que contienen Dispara',hijas,' repiten la linea',(s.match(/'Dispara'\]/g)||[]).length);

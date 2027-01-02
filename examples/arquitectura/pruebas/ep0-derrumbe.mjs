import R from "@dimforge/rapier3d-compat";import fs from "fs";await R.init();
const rnd=(n)=>{const s=Math.sin(n*127.1+311.7)*43758.5453;return s-Math.floor(s)};
const B=[];const HD=1.6,A=.9;
B.push({k:"d",s:[1.75,HD,0],p:[0,HD/2,0],ry:0});
const HOLES=[[1,1],[2,1],[4,1],[5,1],[7,1],[8,1]];
for(let l=0;l<10;l++)for(let i=0;i<3;i++){const o=(i-1)*1.01,e=l%2===0,p=e?[0,0,o]:[o,0,0];p[1]=HD+A*(l+.5);const h=HOLES.some(([a])=>a===l)&&i===1;
 const off=(rnd(l*3+i)-.5)*.14;p[e?0:2]+=off;B.push({k:h?"r":"t",l,i,s:[h?3.5:3,A,.96],p:h?[p[0]+(e?.45:0),p[1],p[2]+(e?0:.45)]:p,ry:e?0:Math.PI/2})}
for(let n=0;n<16;n++){const l=Math.floor(n/3),i=n%3,e=l%2===0,o=(i-1)*1.02;const p=e?[0,0,o]:[o,0,0];if(n===15)p[0]=0;p[1]=HD+A*(10.5+l);p[0]+=.11*(l+1)+(rnd(n+70)-.5)*.3;p[2]+=(rnd(n+90)-.5)*.3;B.push({k:"x",n,l,s:[2.7,A,.9],p,ry:(e?0:Math.PI/2)+(rnd(n+50)-.5)*.1})}
const w=new R.World({x:0,y:-16,z:0});w.timestep=1/60;w.numSolverIterations=8;
w.createCollider(R.ColliderDesc.cuboid(200,1,200).setTranslation(0,-1,0).setFriction(.8).setRestitution(.15));
const q=(r)=>({x:0,y:Math.sin(r/2),z:0,w:Math.cos(r/2)});
const bs=B.map((b,n)=>{const y=b.p[1],red=b.k==="r";const d=R.RigidBodyDesc.dynamic().setTranslation(...b.p).setRotation(q(b.ry));const rb=w.createRigidBody(d);
 w.createCollider((b.k==="d"?R.ColliderDesc.cylinder(HD/2,1.75):R.ColliderDesc.cuboid(b.s[0]/2,A/2-.002,b.s[2]/2)).setFriction(.3).setRestitution(.12).setDensity(1),rb);
 const h=y/15;if(b.k==="d")rb.setLinvel({x:-9,y:0,z:5},true);else rb.setLinvel({x:5*h*h*(1+rnd(n)*.3),y:0,z:5.5*h*h*(1+rnd(n+9)*.3)},true);
 if(red){const f=5+rnd(n)*3;b.ry?rb.setLinvel({x:0,y:0,z:f},true):rb.setLinvel({x:f,y:0,z:0},true)}
 if(b.k==="t"&&b.l<3)rb.setLinvel({x:(rnd(n+3)-.3)*3,y:0,z:(rnd(n+4)-.2)*3},true);return rb});
const fr=[];for(let f=0;f<240;f++){fr.push(bs.flatMap(b=>{const t=b.translation(),r=b.rotation();return[t.x,t.y,t.z,r.x,r.y,r.z,r.w].map((v,i)=>+v.toFixed(i<3?3:4))}));w.gravity={x:f<75?5:0,y:-18,z:f<75?7:0};w.step()}
fs.writeFileSync(process.argv[2] || "torre.json",JSON.stringify({B,fr}));
for(const f of [0,30,60,90,120,180,239])console.log(f,"maxY",Math.max(...bs.map((_,i)=>fr[f][i*7+1])).toFixed(1),"ext",Math.max(...bs.map((_,i)=>Math.hypot(fr[f][i*7],fr[f][i*7+2]))).toFixed(1));

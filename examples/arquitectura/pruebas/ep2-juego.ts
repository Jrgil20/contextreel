import { DatabaseSync } from 'node:sqlite';
import { rmSync } from 'node:fs';
import { SqliteProgressRepository } from './src/infrastructure/persistence/sqlite/sqliteProgressRepository';
import { SaveLocalProgress } from './src/application/use-cases/SaveLocalProgress';
import { Score } from './src/domain/value-objects/Score';
import { MemoryProgressRepository } from './mem';
rmSync('./progreso-prueba.db',{force:true});const db=new DatabaseSync('./progreso-prueba.db');
const drv={async executeSql<T>(q:string,p:any[]=[]){const s=db.prepare(q);return (q.trim().startsWith('SELECT')?s.all(...p):(s.run(...p),[])) as T[]}};
const juego=async(n:string,r:any)=>{const t0=performance.now();await r.initialize();const g=new SaveLocalProgress(r);const log=[];
 for(const [pts,mov] of [[800,12],[650,10],[950,9],[950,9]]){await g.execute('nivel-1',Score.createSimpleScore(pts),mov,30);log.push((await r.findByLevelId('nivel-1')).score.finalScore)}
 const pend=(await r.findPendingSync()).length;await r.markAsSynced('nivel-1');console.log(n,log,'pend',pend,(await r.findPendingSync()).length,(performance.now()-t0).toFixed(2)+'ms')};
for(let i=0;i<3;i++){db.exec('DROP TABLE IF EXISTS level_progress');await juego('sqlite',new SqliteProgressRepository(drv));await juego('memoria',new MemoryProgressRepository())}

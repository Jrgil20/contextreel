import { LevelDataBoardBuilder } from './src/application/services/LevelDataBoardBuilder';
import { LevelDataArrowBuilder } from './src/application/services/LevelDataArrowBuilder';
import { LEVEL_ADVANCED as L } from './src/presentation/game/levels/levelAdvanced';
import { AdvanceArrowUseCase } from './src/application/use-cases/AdvanceArrowUseCase';
import { SlideArrowUseCase } from './src/application/use-cases/SlideArrowUseCase';
import { GameSession } from './src/domain/entities/GameSession';
const board=new LevelDataBoardBuilder().build(L as any);const arrows=new LevelDataArrowBuilder().buildAll(board,(L as any).arrows);
const S:any=GameSession;let session:any;try{session=S.create?S.create(5):new S(5)}catch(e){console.log(e)}
const u=new SlideArrowUseCase(new AdvanceArrowUseCase());const i=(L as any).arrows.findIndex((a:any)=>a.id==='top');
console.log('antes',session.movesRemaining);
for(let k=0;k<7;k++){const r=u.execute({session,board,arrow:arrows[i]} as any);console.log(k+1,JSON.stringify(r))}

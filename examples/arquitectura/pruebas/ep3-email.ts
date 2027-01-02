import { Email } from '../be/src/domain/value-objects/Email';
for(const s of ['hola','pepe@','pepe correo.com','12345','123','','  PEPE@Correo.com ','pepe@correo.com','a@b','ana@correo.com']){try{const e=Email.create(s);console.log(JSON.stringify(s),'->',e.getValue())}catch(e:any){console.log(JSON.stringify(s),'X',e.message)}}
const a=Email.create('  PEPE@Correo.com '),b=Email.create('pepe@correo.com');console.log('mismo valor',a.getValue()===b.getValue(),'===',a===b);

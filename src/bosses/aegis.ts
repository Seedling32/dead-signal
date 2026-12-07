import {AEGIS} from '../levels/definitions';
import type {BossInput} from './riot9';
export type AegisAttack='burst'|'missiles'|'laser'|'summon';
export interface AegisFrame{phase:1|2|3;vx:number;vy:number;facing:number;state:string;attack:AegisAttack;aim:number;fire:boolean;beam:boolean;beamAngle:number;}
const clamp=(x:number,a:number,b:number)=>Math.max(a,Math.min(b,x));
const approach=(x:number,t:number,s:number)=>clamp((t-x)*5,-s,s);
export class AegisController{
 private state='idle';private until=0;private index=0;private phase:1|2|3=1;private attack:AegisAttack='burst';private aim=Math.PI;private facing=-1;private next=0;private count=0;private targetX=9750;private beamStart=0;
 activate(now:number){this.state='move';this.until=now+1400;}
 destroy(){this.state='destroyed';}
 update(i:BossInput):AegisFrame{
  const phase=i.hp<=212?3:i.hp<=510?2:1;if(i.hp<=0)this.destroy();
  if(this.state!=='idle'&&this.state!=='destroyed'&&phase>this.phase){this.phase=phase;this.state='transition';this.until=i.now+950;this.index=0;}
  let vx=0,vy=0,fire=false,beam=false,beamAngle=this.aim;
  const dx=i.playerX-i.x;const speed=this.phase===3?165:115;
  if(this.state==='move'){if(Math.abs(dx)>5)this.facing=Math.sign(dx);this.targetX=clamp(i.playerX-this.facing*(this.index%2?330:260),AEGIS.minX,AEGIS.maxX);vx=approach(i.x,this.targetX,speed);vy=approach(i.y,this.index%2?285:344,95);if(i.now>=this.until){this.state='warning';const pattern:AegisAttack[]=this.phase===1?['burst','missiles']:this.phase===2?['laser','missiles','summon','burst']:['laser','missiles','burst','summon'];this.attack=pattern[this.index++%pattern.length];this.aim=Math.atan2(i.playerY-i.y,i.playerX-i.x);this.until=i.now+(this.phase===3?650:900);}}
  else if(this.state==='warning'&&i.now>=this.until){this.state='attack';this.next=i.now;this.count=this.attack==='burst'?(this.phase===3?6:4):this.attack==='missiles'?3:1;this.beamStart=i.now;this.until=i.now+1000;}
  else if(this.state==='attack'){if(this.attack==='laser'){beam=i.now<this.beamStart+1100;beamAngle=this.aim+(clamp((i.now-this.beamStart)/1100,0,1)-.5)*.9;if(!beam){this.state='recover';this.until=i.now+850;}}else if(this.count>0&&i.now>=this.next){fire=true;this.count--;this.next=i.now+(this.phase===3?145:240);if(!this.count)this.until=i.now+350;}else if(!this.count&&i.now>=this.until){this.state='recover';this.until=i.now+(this.phase===3?650:1000);}}
  else if((this.state==='recover'||this.state==='transition')&&i.now>=this.until){this.state='move';this.until=i.now+1400;}
  if((i.x<=AEGIS.minX&&vx<0)||(i.x>=AEGIS.maxX&&vx>0))vx=0;
  return {phase:this.phase,vx,vy,facing:this.facing,state:this.state,attack:this.attack,aim:this.aim,fire,beam,beamAngle};
 }
}

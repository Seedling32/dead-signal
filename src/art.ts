import Phaser from 'phaser';
import {HEIGHT,WORLD} from './config';
export function makeTextures(s:Phaser.Scene){
 const make=(key:string,w:number,h:number,draw:(g:Phaser.GameObjects.Graphics)=>void)=>{if(s.textures.exists(key))return;const g=s.make.graphics({x:0,y:0},false);draw(g);g.generateTexture(key,w,h);g.destroy();};
 const r=(g:Phaser.GameObjects.Graphics,c:number,x:number,y:number,w:number,h:number)=>g.fillStyle(c).fillRect(x,y,w,h);
 for(let frame=0;frame<3;frame++)make('ghost'+frame,36,48,g=>{r(g,0x141829,9,3,17,15);r(g,0x53617a,13,1,12,4);r(g,0x24364e,8,7,21,12);r(g,0x64fff2,18,8,11,4);r(g,0xefffff,23,8,4,2);r(g,0x111627,5,19,23,16);r(g,0x53667d,9,20,16,11);r(g,0x263c52,10,22,11,10);r(g,0x52eddd,10,22,3,6);r(g,0x913668,3,19,5,16);r(g,0x28394e,23,21,8,6);r(g,0x748698,23,19,13,5);r(g,0x61f3e5,33,19,3,3);r(g,0x27334c,9,34,7,frame===1?8:12);r(g,0x374c62,20,34,7,frame===2?8:12);r(g,0x7b90a0,7,frame===1?41:45,10,3);r(g,0x7b90a0,19,frame===2?41:45,10,3);});
 make('thug',36,48,g=>{r(g,0x5a334b,10,4,16,14);r(g,0xd66b87,11,8,14,7);r(g,0xff315d,10,8,8,3);r(g,0x301b37,6,19,24,16);r(g,0x964a62,9,19,18,5);r(g,0x652940,15,24,4,8);r(g,0xff315d,16,25,2,4);r(g,0x9b748a,0,21,13,5);r(g,0x40314d,9,35,7,12);r(g,0x40314d,21,35,7,12);r(g,0xa65870,7,45,11,3);r(g,0xa65870,19,45,11,3);});
 make('drone',48,28,g=>{r(g,0x3c3958,9,6,30,17);r(g,0x786583,15,3,18,6);r(g,0xff3868,17,11,14,5);r(g,0xffb5c4,21,11,5,3);r(g,0x5a5670,0,8,12,5);r(g,0x5a5670,36,8,12,5);r(g,0x50ccdc,4,16,8,3);r(g,0x50ccdc,36,16,8,3);r(g,0x82344e,19,22,10,5);});
 make('turret',42,48,g=>{r(g,0x282b44,4,38,34,10);r(g,0x68617d,13,23,16,16);r(g,0x54445e,8,13,26,15);r(g,0x97849e,2,15,23,7);r(g,0xff4b69,2,16,5,4);r(g,0xff4b69,25,16,5,5);r(g,0x3e4159,9,40,5,5);r(g,0x3e4159,28,40,5,5);});
 make('boss',98,96,g=>{r(g,0x2a223a,26,4,46,28);r(g,0x6d4b65,32,9,34,14);r(g,0xff315d,39,13,20,5);r(g,0x503a55,13,27,72,42);r(g,0x9a6379,20,29,58,10);r(g,0x291e35,28,40,42,23);r(g,0xff315d,44,43,10,13);r(g,0x69485f,0,31,20,37);r(g,0x8e7183,0,43,30,10);r(g,0x67485e,78,31,20,36);r(g,0x4e3b55,19,69,24,23);r(g,0x4e3b55,55,69,24,23);r(g,0xa06578,14,89,32,7);r(g,0xa06578,51,89,32,7);});
 for(const [key,c] of [['health',0x58f6b5],['smg',0xffce78],['shotgun',0xf45eff]] as const)make(key,28,28,g=>{r(g,0x263047,0,0,28,28);r(g,c,1,1,26,2);r(g,c,1,25,26,2);r(g,c,1,1,2,26);r(g,c,25,1,2,26);if(key==='health'){r(g,c,11,6,6,16);r(g,c,6,11,16,6);}else{r(g,c,5,10,19,5);r(g,c,8,15,5,6);r(g,c,20,8,3,2);}});
 make('tile',16,16,g=>{r(g,0x252a40,0,0,16,16);r(g,0x4c506b,0,0,16,2);r(g,0x1b2032,0,14,16,2);});
 make('bullet',12,6,g=>{r(g,0xffffff,1,1,10,4);r(g,0xffffff,4,0,6,6);});
}
export function scenery(s:Phaser.Scene){
 const sky=s.add.graphics().setScrollFactor(0).setDepth(-20);sky.fillGradientStyle(0x100e25,0x17102e,0x392044,0x3b2048).fillRect(0,0,960,HEIGHT);sky.fillStyle(0xb64582,.13).fillCircle(760,160,115);sky.fillStyle(0xdd5b9a,.25).fillCircle(760,160,74);
 const rng=new Phaser.Math.RandomDataGenerator(['dead-signal']);
 for(const [layer,sf,color,base] of [[-18,.18,0x25203c,390],[-15,.42,0x17172c,445],[-12,.72,0x101322,465]] as const){
  const g=s.add.graphics().setDepth(layer).setScrollFactor(sf,0);
  for(let x=-50;x<WORLD*sf+1150;){const w=rng.between(55,155),h=rng.between(100,320),y=base-h;g.fillStyle(color).fillRect(x,y,w,h+120);g.fillStyle(0x55506d,.25).fillRect(x,y,w,3);if(rng.frac()<.5){g.fillStyle(color).fillRect(x+w/2,y-24,4,24);g.fillStyle(0xff558b,.7).fillRect(x+w/2,y-25,4,3);}for(let wx=x+12;wx<x+w-8;wx+=17)for(let wy=y+18;wy<base-16;wy+=20)if(rng.frac()<.39){g.fillStyle(rng.pick([0x593a75,0x386079,0xa03c78,0x8b735f]),layer===-12?.65:.42).fillRect(wx,wy,7,10);}x+=w+rng.between(5,22);}
 }
 for(let x=180,i=0;x<WORLD-180;x+=490,i++){
 const y=150+(i%3)*33,c=i%2?0x53e7ed:0xff4b9a;const g=s.add.graphics().setDepth(-5);g.fillStyle(0x14192a).fillRect(x,y,126,40);g.lineStyle(2,c,.85).strokeRect(x,y,126,40);g.fillStyle(c,.08).fillRect(x-6,y-6,138,52);s.add.text(x+63,y+20,['NO SIGNAL','N E O N','KAIRO / 09','AUGMENT','VOID NET','ERROR 404'][i%6],{fontFamily:'monospace',fontSize:'15px',color:'#'+c.toString(16).padStart(6,'0'),fontStyle:'bold'}).setOrigin(.5).setDepth(-4);g.lineStyle(2,0x292b40).lineBetween(x+120,y+40,x+120,460);
 }
}

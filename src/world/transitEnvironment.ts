import Phaser from 'phaser';
import {WIDTH,HEIGHT,GROUND} from '../config';
import type {LevelDefinition} from '../levels/definitions';
import type {EnvironmentAnchors} from './environment';
const layers=[['distant',.15,-18,1],['midground',.4,-15,.83],['near',.72,-12,.67]] as const;
export function preloadTransit(s:Phaser.Scene){
 const image=(key:string,path:string)=>{if(!s.textures.exists(key))s.load.image(key,'/assets/'+path);};
 const sheet=(key:string,path:string,size:number)=>{if(!s.textures.exists(key))s.load.spritesheet(key,'/assets/'+path,{frameWidth:size,frameHeight:size});};
 image('tl-sky','backgrounds/transit-sky.png');for(const [name] of layers)image('tl-'+name,'backgrounds/transit-'+name+'.png');
 image('tl-train','props/transit-train.png');image('tl-relay','props/transit-relay.png');sheet('tl-terrain','tilesets/transit-terrain.png',32);sheet('tl-props','props/transit-props.png',64);sheet('tl-signs','props/transit-signs.png',64);
}
export function createTransit(s:Phaser.Scene,l:LevelDefinition):EnvironmentAnchors{
 const anchors:EnvironmentAnchors={signs:[],vents:[]};s.add.image(0,0,'tl-sky').setOrigin(0).setDisplaySize(WIDTH,HEIGHT).setScrollFactor(0).setDepth(-20);
 for(const [name,factor,depth,scale] of layers){const w=960*scale;for(let x=0;x<(l.world-WIDTH)*factor+WIDTH+w;x+=w)s.add.image(x,GROUND+8,'tl-'+name).setOrigin(0,1).setScale(scale).setScrollFactor(factor,0).setDepth(depth);}
 for(const [left,right] of l.segments){for(let x=left+160,i=0;x<right-70&&x<l.arena.leftGate;x+=230,i++){s.add.image(x,GROUND,'tl-props',i%4).setOrigin(.5,1).setDepth(-3);if(i%4===2)anchors.vents.push({x:x+15,y:GROUND-55});}for(let x=left+260,i=0;x<right-80;x+=480,i++)anchors.signs.push(s.add.image(x,215,'tl-signs',i%4).setDepth(-5).setScale(1.25));}
 s.add.image(l.exitX,GROUND,'tl-relay').setOrigin(.5,1).setDepth(-2);
 for(const [x,label] of [[300,'01 / ABANDONED STATION'],[1500,'02 / HIGH VOLTAGE'],[3770,'03 / RUNAWAY TRANSIT'],[6720,'04 / MAINTENANCE DEPOT']] as const)s.add.text(x,150,label,{fontFamily:'monospace',fontSize:'14px',color:'#ffce78',backgroundColor:'#17212b',padding:{x:8,y:5}}).setDepth(-2);
 return anchors;
}
export function drawTransitTerrain(s:Phaser.Scene,x:number,y:number,w:number,h:number){for(let dy=0;dy<h;dy+=32)for(let dx=0;dx<w;dx+=32){const frame=(dy===0?0:4)+((Math.floor((x+dx)/32)+Math.floor(dy/32))%4);const tile=s.add.image(x+dx,y+dy,'tl-terrain',frame).setOrigin(0).setDepth(0);if(w-dx<32||h-dy<32)tile.setCrop(0,0,Math.min(32,w-dx),Math.min(32,h-dy));}}

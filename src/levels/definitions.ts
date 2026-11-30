import {WORLD, GROUND, segments, platforms, enemySpawns, pickupSpawns, type EnemyKind} from '../config';
import {RIOT9} from '../bosses/riot9';
export type District = 1 | 2;
export type TransitEnemy = 'crawler'|'arc'|'blockade'|'switchback';
export type SpawnKind = EnemyKind | TransitEnemy;
export type Arena = {[K in keyof typeof RIOT9]: number};
export interface LevelDefinition {
 id: District; name:string; bossName:string; world:number; exitX:number; exitLimit:number; arena:Arena;
 segments:[number,number][]; platforms:[number,number,number][];
 enemies:[SpawnKind,number,number][]; pickups:typeof pickupSpawns;
 checkpoints:number[]; hazards:[number,number,number][]; movers:[number,number,number,number,number,number][];
}
export const SWITCHBACK: Arena={hp:640,triggerX:7370,minX:7280,maxX:8210,leftGate:7220,rightGate:8300,gateWidth:20,preferredDistance:210,speed:95,enragedSpeed:135};
export const LEVELS:Record<District,LevelDefinition>={
 1:{id:1,name:'NEON SLUMS',bossName:'RIOT-9',world:WORLD,exitX:5535,exitLimit:5500,arena:RIOT9,segments,platforms,enemies:enemySpawns,pickups:pickupSpawns,checkpoints:[],hazards:[],movers:[]},
 2:{id:2,name:'TRANSIT LINE',bossName:'SWITCHBACK',world:8500,exitX:8340,exitLimit:8280,arena:SWITCHBACK,
 segments:[[0,1380],[1500,3760],[4110,5090],[5450,6530],[6670,8500]],
 platforms:[[440,362,170],[820,325,180],[1260,365,100],[1590,355,170],[2030,340,150],[2490,365,150],[3150,360,160],[3540,360,180],[4150,350,140],[4740,360,160],[5500,350,160],[6100,355,170],[6750,350,150],[7000,350,160],[7550,350,150],[8000,350,150]],
 enemies:[['thug',650,438],['crawler',1030,446],['arc',1740,263],['blockade',2200,438],['crawler',2690,446],['turret',3300,438],['arc',4390,252],['crawler',4830,446],['arc',5800,250],['blockade',6220,438],['crawler',6950,446],['switchback',7900,398]],
 pickups:[[860,299,'smg'],[1650,329,'health'],[2500,339,'shotgun'],[3010,438,'health'],[4500,436,'smg'],[5570,324,'health'],[6400,436,'shotgun'],[6760,436,'health'],[7160,436,'health']],
 checkpoints:[3000,6800],hazards:[[1890,100,0],[2330,100,800],[3420,90,1500],[4610,90,400],[5960,100,1200],[7070,90,1700]],
 // x center at rest, y top, width, height, horizontal amplitude, speed
 movers:[[3935,420,148,38,85,76],[5270,420,148,38,85,82],[3290,390,100,18,70,45]]}
};
export const FLOOR=GROUND;

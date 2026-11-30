export const WIDTH=960, HEIGHT=540, WORLD=5680;
export const GROUND=462;
export const segments: [number,number][]=[[0,1120],[1230,2300],[2410,3470],[3580,5680]];
// x is left edge; y is top edge.
export const platforms: [number,number,number][]=[[340,365,180],[690,320,150],[945,380,160],[1260,355,170],[1570,310,160],[1810,374,200],[2170,375,120],[2440,355,180],[2740,300,170],[3000,370,150],[3330,375,130],[3640,345,190],[3940,300,170],[4250,365,170],[4610,350,130]];
export const weapons=[{name:'PULSE PISTOL',delay:230,damage:23,speed:670,color:0x59f5e6,pellets:1},{name:'NEON SMG',delay:95,damage:12,speed:750,color:0xffce78,pellets:1},{name:'ARC SHOTGUN',delay:620,damage:18,speed:620,color:0xf45eff,pellets:5}] as const;
export type EnemyKind='thug'|'drone'|'turret'|'boss';
export const enemySpawns: [EnemyKind,number,number][]=[['thug',640,438],['drone',900,260],['turret',1500,438],['thug',1740,438],['drone',2050,240],['thug',2650,438],['turret',2900,276],['drone',3200,235],['thug',3800,438],['turret',4200,438],['drone',4500,270],['boss',5250,414]];
export const pickupSpawns: [number,number,'health'|'smg'|'shotgun'][]=[[760,294,'smg'],[1360,329,'health'],[1950,345,'health'],[2810,274,'shotgun'],[3375,349,'health'],[4340,339,'health'],[4800,436,'health']];

// Orthographic technical elevation. One unit in the drawing is 1 mm.
// Camera looks along +X, +Z on the road projects to the right, +Y up.
import {buildStage} from './stage.js';
import {sample} from './motion.js';
const length=4950, axle=1181, wheelBase=2961;
const front=4174,rear=front-wheelBase, origin=front-1394, top=1352;
const extent=5420;
window.drawSedan=async function(){
 const canvas=document.getElementById('profile'), W=canvas.width,H=canvas.height;
 const s=await buildStage(canvas,document.body);
 const state=sample(0),pose=s.driver.pose(state);s.pedals.setPose(state);
 s.cabin.setOpacity(0);s.camModel.visible=false;
 s.scene.getObjectByName('Contact shadow').visible=false;
 s.controls.target.set(0,(top-730)/1000,(length/2-origin)/1000);
 s.camera.position.copy(s.controls.target);s.camera.position.x-=6;
 s.controls.update();
 const hw=extent/2000,hh=hw*H/W;
 s.camera.projectionMatrix.makeOrthographic(-hw,hw,hh,-hh,.01,24);
 s.camera.projectionMatrixInverse.copy(s.camera.projectionMatrix).invert();
 s.render(pose);
 const out=document.createElement('canvas');out.width=W;out.height=H;
 const c=out.getContext('2d'), k=W/extent;
 c.lineCap='round';c.lineJoin='round';
 c.translate(W/2,H/2);c.scale(k,k);c.translate(-length/2,-730);
 const path=d=>typeof d==='string'?new Path2D(d):d;
 const paint=(d,fill,edge,w=2)=>{let p=path(d);if(fill){c.fillStyle=fill;c.fill(p)}if(edge){c.lineWidth=w;c.strokeStyle=edge;c.stroke(p)}};
 const line=(d,col,w=2)=>paint(d,null,col,w);
 const stops=(g,st)=>{st.forEach((x,i)=>Array.isArray(x)?g.addColorStop(...x):g.addColorStop(i/(st.length-1),x));return g};
 const grad=(x,y,x1,y1,...cols)=>stops(c.createLinearGradient(x,y,x1,y1),cols);
 const v=(y,z,...cols)=>grad(0,y,0,z,...cols);
 const h=(x,z,...cols)=>grad(x,0,z,0,...cols);
 const oval=(x,y,a,b,fill,edge,w=2)=>{let p=new Path2D();p.ellipse(x,y,a,b,0,0,Math.PI*2);paint(p,fill,edge,w)};
 const circ=(a,fill,edge,w)=>oval(0,0,a,a,fill,edge,w);
 const radial=(r,...cols)=>stops(c.createRadialGradient(0,0,0,0,0,r),cols);
 const soft=(x,y,dx,dy,...cols)=>{c.save();c.translate(x,y);c.scale(dx,dy);circ(1,radial(1,...cols));c.restore()};
 const chrome=['#626971','#f7fbff','#ffffff','#51555a','#171d24','#8d949d','#d7e1e5'];
 const ink='#12161d', glint='#f9fcff';
 const field=new Path2D();field.rect(-450,-900,5950,3320);
 paint(field,v(-900,2310,[0,'#d5dee6'],[.46,'#f8fafb'],[.59,'#f8fafb'],[.76,'#d4dce0'],[1,'#eef2f4']));
 soft(2320,1470,2820,206,'#182337a1','#24304755','#36415100');
 soft(2550,1517,2375,111,'#0b1222aa','#0b152066','#29333f00');
 for(const x of [rear,front]){
   soft(x,1523,537,48,'#07101dfc','#14203270','#242b3900');
   soft(x,1685,369,307,'#35435329','#44516116','#53606a00');
   soft(x,1522,238,17,'#02050cff','#02050cda','#02050c00');
 }
 const shell='M54 803 Q47 750 68 668 Q77 613 106 564 L134 540 161 471 Q171 450 216 452 C315 454 476 426 567 410 C820 337 1045 89 1566 28 C1810 -2 2374 -17 2640 23 C2988 74 3213 246 3562 504 C3933 546 4510 566 4792 685 Q4867 709 4905 775 Q4940 847 4945 972 L4931 1077 4948 1170 4933 1234 4949 1268 Q4959 1303 4894 1312 L4551 1352 847 1356 136 1253 Q16 1231 5 1153 L17 1087 14 981 18 906 54 803Z';
 const door='M2306 199 Q2305 59 2417 59 C2865 54 3089 222 3413 467 Q3653 648 3681 818 Q3710 944 3716 1125 L3713 1181 Q3713 1326 3572 1326 L2594 1326 Q2440 1326 2419 1145 Q2375 825 2339 595Z';
 const windowRear='M1038 484 C1097 381 1255 223 1482 141 C1676 76 1992 53 2255 58 L2294 524 1014 510 Q1005 503 1038 484Z';

 // Panel contours, highlights and metal flake.
 const silver=v(384,1360,[0,'#a2aab2'],[.074,'#f5f7f8'],[.163,'#bec6ce'],[.21,'#a1a6ac'],[.238,'#c4cbd1'],[.319,'#f7f9fa'],[.38,'#d3dae0'],[.53,'#b5bec7'],[.78,'#879099'],[.84,'#e0e4e7'],[.9,'#747a81'],[.95,'#9da5aa'],[1,'#363e44']);
 paint(shell,silver,'#545b65',3);
 c.save();c.clip(path(shell));
 soft(4800,786,638,513,'#eaedf2be','#e8eef04a','#f1f5f700');
 soft(320,720,679,405,'#ffffff88','#fbffff40','#fafafa00');
 paint('M-11 449 Q888 291 998 85 L2242 -160 2922 -130 3635 524 3146 572 2250 498 711 517Z',grad(1544,76,1570,514,...['#dee4e8','#a1a9b2','#bac0c7','#99a0ac','#f2f3f6']));
 paint('M463 438 Q1590 -185 2407 12 C1566 -25 1174 204 897 445Z',h(442,1143,'#aeb3bb','#d9dde1','#c8ced422'));
 paint('M597 403 C908 296 1055 95 1556 31 Q1212 81 911 293Z',grad(903,247,919,278,...chrome));
 line('M1083 180 C1529 -37 2363 -20 2695 31 Q3024 94 3547 505','#ffffffc7',6);
 line('M586 407 Q1088 190 1210 125','#59616c',3);
 paint('M3599 526 C3934 598 4620 594 4867 741 Q4639 603 3573 502Z',v(506,756,'#747e89','#e7edf0','#b8bfc7','#79838b'));
 line('M3656 553 Q4516 614 4857 740','#ffffffae',5);
 line('M3793 632 Q4279 661 4676 783','#414a58',3);
 line('M3832 646 Q4314 671 4649 780','#ffffffcd',5);
 paint('M56 824 C606 837 571 824 1128 874 Q1338 862 1393 814 C1970 627 2427 708 3123 683 Q3645 655 3994 829 C3509 707 2415 687 1651 785 Q1164 972 911 930Z',v(673,947,'#e0e8ea08','#ffffff64','#fff0'));
 paint('M1302 1152 C1830 1109 2429 1115 3164 1054 Q3472 1015 3898 1169 C2831 1089 2244 1292 1302 1152Z',v(1054,1213,'#ffffff00','#ffffff50','#ffffffe6','#747e8944'));
 line('M136 571 Q770 499 1461 565 T2287 546','#616975',3);
 line('M304 583 Q784 511 1400 575 T2291 555','#ffffffbf',6);
 line('M84 723 Q602 690 925 879','#ffffff8a',11);
 line('M96 727 C306 940 329 943 899 997','#585e68',3);
 line('M80 732 C306 948 323 949 904 1005','#f5f7f8',3);
 // Draw a clipped doorway after the far-side dashboard, then the posed 3D
 // objects. Preserve a continuous optical outline along the A and B pillars.
 paint(door,v(48,1307,'#323b44','#242c35','#181e27','#111821','#080f18'),ink,53);
 line(door,'#e1e4e8',38);line(door,'#7b838d',29);line(door,'#292f36',17);
 paint(windowRear,v(48,516,'#26303b','#39434c','#222a34','#47515c'),'#76818b',33);
 line(windowRear,'#f6fbff',23);line(windowRear,'#5f656d',11);line(windowRear,ink,6);
 c.save();c.clip(path(windowRear));
 paint('M1233 530 Q1225 392 1321 320 C1580 146 2007 97 2238 134 Q2325 241 2281 516Z',v(84,487,'#575e66','#727a80','#525960'),'#171d21',11);
 paint('M1258 554 Q1257 442 1300 387 L1360 386 Q1381 388 1381 418 L1381 450 1500 548Z',v(373,550,'#232a32','#39434a'));
 paint('M2255 127 Q2137 139 2143 270 L2152 444 2040 532 2280 555Z',v(182,522,'#21282e','#32383e'));
 paint('M1474 80 1554 80 1571 527 1499 527Z',h(1474,1571,'#0c141c','#434a51','#101316','#1e272d'));
 paint('M2142 24 2257 21 2301 556 2183 554Z',h(2158,2277,'#151c23','#2c313b','#080b0e'));
 paint('M944 346 Q1421 86 2233 56 L2218 148 Q1651 209 919 477Z',v(64,509,'#ffffff22','#ffffff04'));
 c.restore();
 line('M1009 519 C1076 746 1617 838 1645 1202 L1651 1259 2366 1260 Q2420 973 2299 527',ink,4);
 line('M1020 527 C1090 740 1625 838 1654 1198 L1657 1254 2362 1255','#edf1f4',3);
 paint('M2369 1264 3782 1263 3819 1376 1465 1392 1478 1251Z',v(1255,1362,'#8c949b','#cad3da','#edf4f7','#737a80','#32373f'));
 paint('M1680 1323 Q1814 1297 2117 1306 L2449 1312 Q2516 1314 2511 1330Z',v(1302,1336,...chrome));
 line('M1602 1350 3825 1349',ink,21);
 // Flush handle with broad satin highlight and a dark finger recess.
 soft(1876,672,134,53,'#18202fb8','#17233800');
 paint('M1749 651 Q1765 617 1979 640 Q2013 645 2017 664 Q2005 697 1793 685 Q1752 684 1749 651Z',v(630,693,...chrome),'#29313a',4);
 line('M1771 649 Q1902 640 1990 663','#fff',5);
 const fuel=new Path2D();fuel.roundRect(701,561,258,153,49);line(fuel,'#fff',10);line(fuel,'#282f35',4);
 // Crystal rear lamps, integrated bumper vent and diffuser.
 paint('M17 588 C197 604 398 560 447 602 Q471 630 405 655 L180 718 Q105 741 42 691Z',v(589,738,'#101722','#360f15','#a01022','#660e18','#271519'),ink,8);
 paint('M36 623 Q81 633 114 665 L135 680 Q176 641 206 642 L410 622 405 639 209 664 146 706 Q81 710 36 655Z','#fa1324');
 line('M57 644 Q128 727 199 651 L382 630','#ff8384',9);
 line('M86 603 371 608','#d2e1f4',6);
 paint('M-15 1071 Q211 1199 989 1258 L981 1370 45 1338 -48 1233Z',v(1077,1308,'#2e343b','#0b0f14','#343b42','#080c0f'));
 paint('M-4 982 98 1000 Q134 1005 121 1028 L-8 1010Z','#a91627',ink,4);
 paint('M29 1131 Q78 1134 113 1213 Q35 1204 29 1131Z',ink,'#dce3e9',13);
 // Front LED optics, bumper vents and shadow underneath the grille.
 paint('M4500 783 Q4516 731 4704 754 L4882 787 4857 938 Q4655 915 4536 813Z',v(741,927,'#101820','#758598','#2e3740','#101419'),ink,10);
 for(const x of [4627,4731]){
   oval(x,820+(x-4627)*.29,37,37,'#171c24','#8796a5',6);
   oval(x+5,820+(x-4627)*.29,22,28,v(786,876,'#040a12','#506b8a','#121c24'),'#bdd6eb',5);
 }
 line('M4535 777 Q4789 768 4837 810 L4835 889','#c2e8ff',25);
 line('M4535 777 Q4789 768 4837 810 L4835 889',glint,14);
 paint('M4902 777 Q4868 931 4962 1057 L4992 764Z',ink,'#747d85',11);
 for(let i=0;i<10;i++)line('M4895 '+(808+i*22)+'h81','#adb5ba',6);
 paint('M4603 1301 Q4671 1069 4755 1050 L4956 1070 4954 1303Z',v(1053,1287,'#344355','#101418','#1d2530','#090e16'),'#52565a',9);
 for(let i=0;i<6;i++)line('M'+(4754-i*14)+' '+(1106+i*26)+'h216','#4a525b',7);
 line('M4943 1079 Q4751 1039 4688 1256 Q4688 1287 4921 1276','#ced5dc',15);
 line('M4933 1094 Q4753 1054 4704 1245','#fefefe',6);
 line('M4818 934 Q4684 904 4536 978','#333e48',3);
 for(const x of [351,4652])oval(x,x<420?1003:1020,11,11,'#c4c8ca','#33373a',2.5);
 // Wheel housings and light-catching stamped fender lips.
 for(const x of [rear,front]){
   c.save();c.translate(x,axle);
   const arch='M-419 240 L-419 -8 C-415 -239 -254 -416 0 -416 Q390 -413 419 -8 L426 240Z';
   paint(arch,v(-418,208,'#e5eaef','#b1b9c1','#838c93','#41474e'));
   line('M-419 -1 C-415 -239 -254 -416 0 -416 Q390 -413 419 -8','#ffffffa0',6);
   paint('M-383 244 L-383 -6 A383 383 0 0 1 383 -6 L383 244Z','#15191f','#393e43',11);
   c.restore();
 }
 c.restore();
 for(const x of [rear,front]){
  c.save();c.translate(x,axle);
  circ(341,radial(341,[0,'#191e24'],[.72,'#151719'],[.86,'#31333a'],[.94,'#292c31'],[1,'#0d1115']));
  for(let i=0;i<128;i++){c.rotate(Math.PI/64);line('M13 318 5 337 5 341','#12171c',4)}
  for(const r of [271,277,304,315])circ(r,null,'#11141a',3);
  circ(259,grad(-86,-261,46,261,...chrome),ink,6);
  circ(243,ink,'#d1d6d9',7);
  circ(194,grad(-80,-161,50,205,'#232931','#656a70','#252a2e'),'#45494e',8);
  for(let i=0;i<84;i++){c.rotate(Math.PI/42);oval(5,177,3,3,ink);oval(-9,160,3,3,ink)}
  paint('M-184 -113 Q-228 -12 -194 81 L-132 78 -126 -84Z',v(-128,75,'#777e85','#a5afbb','#4e555b'),ink,5);
  for(let i=0;i<5;i++){c.rotate(Math.PI*.4);
    for(const k of [-1,1]){
      c.save();c.scale(k,1);
      paint('M-3 -52 L25 -94 68 -246 97 -236 58 -64 41 -30Z',h(0,75,'#63686e','#343840','#10151c'),ink,6);
      paint('M0 -54 65 -239 78 -234 29 -55 17 -29Z',grad(6,-48,82,-239,'#b4babf','#fafbfb','#8a8e92','#ffffff'));
      line('M22 -63 73 -236','#edeef0',4);
      c.restore()
    }
    oval(0,-56,11,12,ink,'#84888b',4);
  }
  circ(43,grad(-42,-42,42,42,...chrome));circ(35,ink);circ(26,null,'#d0d4d5',3);
  for(let i=0;i<3;i++){c.rotate(Math.PI*2/3);paint('M-5 2 0 -27 5 2Z','#eef1f3')}
  c.restore();
 }
 c.save(); c.clip(path(door));
 paint(door,v(83,1278,'#13161d','#41454a','#242933','#151a22','#141a22','#080f19'));
 paint('M2333 144 Q2732 -13 3087 224 Q3239 317 3483 561 L2334 554Z',v(120,551,'#aab4ba','#ecf2f4'),'#090d12',20);
 line('M2360 628 Q2999 708 3365 618','#677682',12);
 line('M2360 638 Q2999 718 3365 628','#b1e2fb',4);
 line('M2360 872 Q3192 942 3427 853','#728594',10);
 paint('M3466 636 Q3530 537 3741 618 L3748 937 3446 938 3267 756 3306 635Z',v(540,949,'#0d1317','#5a646e','#17222b','#373e44','#090f14'),'#0f1820',8);
 line('M3454 722 3671 695','#ced9e1',8);
 line('M3435 735 3690 721','#6bc5e5',4);
 c.save();c.resetTransform();c.drawImage(canvas,0,0);c.restore();
 paint('M3601 935 L3740 881 3760 1220 3630 1283 Q3747 1132 3601 935Z',h(3608,3725,'#030a0f','#303740'));
 c.restore();
 line(door,'#0e131b',10);
 line('M2461 1284 Q2500 1335 2590 1336 L3591 1336 Q3718 1336 3725 1194','#d9e6f4',4);
 return out.toDataURL('image/png');
};

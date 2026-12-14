import {residentModel} from './resident-model.js';
// Ground-level view of the same road geometry and event snapshot as the map.
import * as T from 'three';
import {tiers,ornaments,bulbs,donationBulbs,bulbBoost} from '../../docs/village/town/tree-trimmings.js';
import {snowBanks,bankSize} from '../../docs/village/town/bough-snow.js';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';

const mat = color => new T.MeshStandardMaterial({color,roughness:1,flatShading:true});
const glow = color => new T.MeshBasicMaterial({color});
const colorways = {fir:[0x215649,0xb5c8ad],peach:[0xcf8f72,0xb67968],coral:[0xa13243,0xe1baa3]};

function mesh(group, geometry, material, x,y,z) {
  const obj=new T.Mesh(geometry,material);
  obj.position.set(x,y,z);group.add(obj);
  return obj;
}
function texture(size,paint) {
  const sheet=document.createElement('canvas');sheet.width=sheet.height=size;
  paint(sheet.getContext('2d'),size);
  const map=new T.CanvasTexture(sheet);map.colorSpace=T.SRGBColorSpace;return map;
}
export async function createLane(town,route,planters,bed,maskAtDepth,segments,roadsideImage,width=1024) {
  const {world}=route;
  const renderer=new T.WebGLRenderer({alpha:false,antialias:true,powerPreference:'low-power'});
  renderer.setSize(width,width*9/16,false);
  renderer.domElement.id='street-camera';renderer.domElement.setAttribute('aria-hidden','true');
  renderer.domElement.style.removeProperty('display');renderer.domElement.hidden=true;
  const scene=new T.Scene(), camera=new T.PerspectiveCamera(51,16/9,.035,42);
  scene.background=new T.Color(0x322b30); scene.fog=new T.FogExp2(0x322b30,.069);
  const ambient=new T.HemisphereLight(0xffe6c9,0x665350,.80);scene.add(ambient);
  const moon=new T.DirectionalLight(0xffdbb4,1.20);moon.position.set(-4,8,-4);scene.add(moon);
  const pine=mat(0x254238), pineTip=mat(0x395347),wood=mat(0x463630);
  const cone=new T.ConeGeometry(1,1,11),cube=new T.BoxGeometry(1,1,1);
  // Overlapping boughs break the silhouette into irregular, drooping tips.
  // Keep their crown envelope aligned with the shared ornament positions.
  function spruceTier(level){
    const xyz=[],rgb=[],sectors=13-level,green=new T.Color();
    function triangle(a,b,c,shade){
      green.setHex(shade);
      xyz.push(...a,...b,...c);
      for(let i=0;i<3;i++)rgb.push(green.r,green.g,green.b);
    }
    function polar(a,y,r){return [Math.cos(a)*r,y,Math.sin(a)*r];}
    const tau=Math.PI*2;
    for(let i=0;i<sectors;i++){
      const mid=tau*(i+.48)/sectors;
      const a=tau*(i-.13)/sectors,b=tau*(i+1.13)/sectors;
      const jitter=Math.sin(i*7.13+level*2.9);
      const tip=polar(mid,-.48+.045*jitter,1+.052*jitter);
      const left=polar(a,-.35+.028*jitter,.83);
      const right=polar(b,-.34-.024*jitter,.84);
      const ridge=polar(mid,-.26,.53), summit=polar(mid,.50,.014);
      triangle(left,ridge,tip,0x36503d);triangle(tip,ridge,right,0x2c4637);
      triangle(left,summit,ridge,0x344e3d);triangle(ridge,summit,right,0x294837);
      triangle(left,tip,right,0x233a30);
      // Fine side shoots catch small pools of light without a noisy needle texture.
      for(const side of [-1,1]){
        const root=polar(mid+side*.10,-.24,.53);
        const shoulder=polar(mid+side*.16,-.29,.66);
        const bud=polar(mid+side*.23,-.37+.025*jitter,.84);
        triangle(root,shoulder,bud,side<0?0x3b5441:0x304c39);
      }
    }
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
    geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3));geo.computeVertexNormals();
    return geo;
  }
  const firBranches=new T.MeshStandardMaterial({emissive:0x0c1d16,vertexColors:true,roughness:1,flatShading:true,side:T.DoubleSide});
  function fir(x,z,h,trimmed=false){
    const trunk=mesh(scene,cube,wood,x,h*.12,z);trunk.scale.set(h*.054,h*.24,h*.054);
    tiers.forEach(({middle,height,radius},i)=>{
      const crown=mesh(scene,trimmed?spruceTier(i):cone,trimmed?firBranches:i%2?pineTip:pine,x,h*middle,z);
      crown.scale.set(h*radius,h*height,h*radius);crown.rotation.y=i*.57;
    });
  }
  const [tx,tz]=world(town.tree),treeHeight=3.9;
  fir(tx,tz,treeHeight,true);
  for(let i=0;i<45;i++) fir(11+(i%4)*1.5, -19+i*.89,1.4+(i*7%13)*.11);
  const snowMap=texture(128,()=>{});
  snowMap.wrapS=snowMap.wrapT=T.RepeatWrapping;
  const tint=new T.Color(0xc7c0b3);
  // Sample the same projected snowbanks as the overhead view, including intersections.
  const bankMap=new T.Texture(roadsideImage);
  bankMap.needsUpdate=true;
  const [ox,oy]=route.map([0,0]), [xx,xy]=route.map([1,0]), [zx,zy]=route.map([0,1]);
  const bankProjection=new T.Matrix3().set(
    (xx-ox)/town.width,(zx-ox)/town.width,ox/town.width,
    (oy-xy)/town.height,(oy-zy)/town.height,1-oy/town.height,0,0,1);
  function snowSurface(material,amount,receiver='plain'){
    material.onBeforeCompile=shader=>{
      shader.uniforms.snowMap={value:snowMap};
      shader.uniforms.snowTint={value:tint};
      shader.vertexShader='varying vec2 vSnowGround;\n'+shader.vertexShader.replace('#include <worldpos_vertex>',
        '#include <worldpos_vertex>\nvSnowGround=(modelMatrix*vec4(transformed,1.)).xz*.72;');
      let weight=amount.toFixed(2);
      if(receiver==='bank'){
        shader.uniforms.bankMap={value:bankMap};
        shader.uniforms.bankProjection={value:bankProjection};
        shader.fragmentShader='uniform sampler2D bankMap; uniform mat3 bankProjection;\n'+shader.fragmentShader;
        weight+='*texture2D(bankMap,(bankProjection*vec3(vSnowGround/.72,1.)).xy).a';
      }
      shader.fragmentShader='varying vec2 vSnowGround; uniform sampler2D snowMap; uniform vec3 snowTint;\n'+
        shader.fragmentShader.replace('#include <color_fragment>',
          '#include <color_fragment>\ndiffuseColor.rgb=mix(diffuseColor.rgb,snowTint,texture2D(snowMap,vSnowGround).a*'+weight+');');
    };
    material.customProgramCacheKey=()=>receiver+amount;
  }
  // Snow gets its own edge, shadow and thickness. Needle materials stay green.
  const powder=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide});
  const branchBanks=snowBanks.map(({center,vertices,shades,delay})=>{
    const geometry=new T.BufferGeometry(),coords=[],colors=[];
    for(const [index,v] of vertices.entries()){
      coords.push(...v.map((n,j)=>(n-center[j])*treeHeight));
      const tone=shades[Math.floor(index/3)];
      const color=new T.Color().setRGB(.64*tone,.63*tone,.60*tone);
      colors.push(color.r,color.g,color.b);
    }
    geometry.setAttribute('position',new T.Float32BufferAttribute(coords,3));
    geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    const bank=mesh(scene,geometry,powder,tx+center[0]*treeHeight,center[1]*treeHeight,tz+center[2]*treeHeight);
    return {bank,delay};
  });
  snowSurface(pine,.42);
  snowSurface(pineTip,.60);
  const plazaBulbs=[],sprig=new T.ConeGeometry(.66,1,5);
  for(const piece of planters){
    const material=piece.bulb?glow(piece.color):mat(piece.color);
    if(piece.snow)snowSurface(material,.72);
    const item=mesh(scene,piece.sprig?sprig:cube,material,piece.x,piece.y+piece.h/2,piece.z);
    item.scale.set(piece.w,piece.h,piece.d);
    if(piece.bulb)plazaBulbs.push(item);
  }
  // Batch faces by snow coverage; stone sides remain darker than their caps.
  const surfaces=new Map();
  for(const face of [...bed.floor,...bed.stones.flatMap(stone=>stone.faces)]){
    if(!surfaces.has(face.snow))surfaces.set(face.snow,{positions:[],colors:[]});
    const {positions,colors}=surfaces.get(face.snow),color=new T.Color(face.color);
    for(let i=1;i<face.points.length-1;i++){
      for(const vertex of [face.points[0],face.points[i+1],face.points[i]]){
        positions.push(...vertex);colors.push(color.r,color.g,color.b);
      }
    }
  }
  for(const [coverage,{positions,colors}] of surfaces){
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    geometry.computeVertexNormals();
    const material=new T.MeshStandardMaterial({vertexColors:true,roughness:1,side:T.DoubleSide});
    if(coverage)snowSurface(material,coverage);
    mesh(scene,geometry,material,0,0,0);
  }
  const yard=mat(0x766458);
  snowSurface(yard,.83);
  const base=mesh(scene,new T.PlaneGeometry(85,85),yard,0,-.013,0);base.rotation.x=-Math.PI/2;
  const paving=texture(256,(c,n)=>{
    c.fillStyle='#564943';c.fillRect(0,0,n,n);
    const colors=['#77685b','#7b6c60','#827266','#71665d','#817166'];
    for(let row=0;row<16;row++)for(let i=-1;i<8;i++){
      c.fillStyle=colors[Math.abs((i*17+row*13+i*row)%5)];
      c.fillRect(i*32+(row%2)*16, row*16+1,31,15);
    }
  });
  paving.wrapS=paving.wrapT=T.RepeatWrapping;paving.repeat.set(1.4,1.4);paving.anisotropy=4;
  const paver=new T.MeshStandardMaterial({map:paving,roughness:1});
  snowSurface(paver,.95,'bank');
  const roadSegments=town.endingRoads.map(pair=>pair.map(world));
  const deposits=[];
  function crossesRoad(x,z,own){
    return roadSegments.some(segment=>{
      if(segment===own)return false;
      const [[a,b],[c,d]]=segment, dx=c-a,dz=d-b;
      const t=Math.max(0,Math.min(1,((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz)));
      return Math.hypot(x-a-t*dx,z-b-t*dz)<.30;
    });
  }
  for(const segment of roadSegments){
    const [[x,z],[ex,ez]]=segment;
    if(Math.min(x,ex)>12 || Math.max(x,ex)<route.at(0)[0]-2 || Math.min(z,ez)>16 || Math.max(z,ez)<-9) continue;
    const length=Math.hypot(ex-x,ez-z);
    const dx=(ex-x)/length,dz=(ez-z)/length;
    for(const side of [-1,1]){
      for(let along=.14;along<length;along+=.21+.062*Math.sin(along*7+x)){
        const cx=x+along*dx,cz=z+along*dz;
        const drift=.5+.25*Math.sin(4*cx+1.2*cz)+.25*Math.sin(5*cz-1.8*cx);
        const offset=side*(.335+.014*Math.sin(along*13+x+z));
        const bx=cx-offset*dz,bz=cz+offset*dx;
        if(drift>.17 && !crossesRoad(bx,bz,segment))
          deposits.push({x:bx,z:bz,angle:-Math.atan2(dz,dx),drift});
      }
    }
    const polygon=new T.PlaneGeometry(length+.02,.76);
    const uv=polygon.attributes.uv;
    for(let i=0;i<uv.count;i++)uv.setX(i,uv.getX(i)*length/.76);
    const street=mesh(scene,polygon,paver,(x+ex)/2,.001,(z+ez)/2);
    street.rotation.order='YXZ';street.rotation.x=-Math.PI/2;street.rotation.y=-Math.atan2(ez-z,ex-x);
  }
  // Shallow windrows sit on top of the flagstones and leave crossings open.
  const mound=new T.SphereGeometry(1,9,4,0,2*Math.PI,0,Math.PI/2);
  const shades=[],normals=mound.attributes.normal;
  for(let i=0;i<normals.count;i++){
    const shade=new T.Color(0x8c8176).lerp(new T.Color(0xccc6ba),normals.getY(i));
    shades.push(shade.r,shade.g,shade.b);
  }
  mound.setAttribute('color',new T.Float32BufferAttribute(shades,3));
  const banks=new T.InstancedMesh(mound,new T.MeshBasicMaterial({vertexColors:true}),deposits.length);
  const bankStamp=new T.Object3D();
  scene.add(banks);
  function settleRoads(depth){
    banks.visible=depth>0;
    if(!depth)return;
    deposits.forEach(({x,z,angle,drift},i)=>{
      const size=depth*(.42+.66*drift);
      bankStamp.position.set(x,.002,z);bankStamp.rotation.y=angle;
      bankStamp.scale.set(.25*Math.sqrt(size),(.012+.024*drift)*size,(.075+.085*drift)*size);
      bankStamp.updateMatrix();banks.setMatrixAt(i,bankStamp.matrix);
    });
    banks.instanceMatrix.needsUpdate=true;banks.computeBoundingSphere();
  }
  // Store intensity independently from colour, including the nearly transparent rim.
  const size=64,falloff=new Uint8Array(size*size*4);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const r=Math.hypot(x+.5-size/2,y+.5-size/2)/(size/2);
    const alpha=Math.round(255*Math.max(0,1-r)**3);
    falloff.set([255,255,255,alpha],(y*size+x)*4);
  }
  const halo=new T.DataTexture(falloff,size,size);
  halo.magFilter=halo.minFilter=T.LinearFilter;halo.needsUpdate=true;
  const glowSprite=new T.SpriteMaterial({map:halo,color:0xffdf9d,transparent:true,depthWrite:false,blending:T.AdditiveBlending});
  const poolMat=new T.MeshBasicMaterial({map:halo,color:0xffcd87,transparent:true,opacity:.62,depthWrite:false});
  const treePoint=p=>new T.Vector3(tx+p.x*treeHeight,p.y*treeHeight,tz+p.z*treeHeight);
  const cord=new T.LineBasicMaterial({color:0x544738});
  const wiring=bulbs.map(treePoint);
  scene.add(new T.Line(new T.BufferGeometry().setFromPoints(wiring),cord));
  const bauble=new T.SphereGeometry(.060,12,8);
  const bowShape=new T.Shape();
  bowShape.moveTo(0,0);bowShape.bezierCurveTo(-.23,.17,-.23,-.12,0,0);
  bowShape.bezierCurveTo(.23,-.12,.23,.17,0,0);
  bowShape.lineTo(.11,-.18);bowShape.lineTo(.05,-.16);bowShape.lineTo(.03,-.20);
  bowShape.lineTo(0,-.03);bowShape.lineTo(-.08,-.18);bowShape.lineTo(-.10,-.14);
  bowShape.lineTo(-.14,-.15);bowShape.closePath();
  const bow=new T.ShapeGeometry(bowShape);
  const decorations=[];
  const ornamentHalo=new T.SpriteMaterial({map:halo,color:0xffcc85,transparent:true,opacity:.65,depthWrite:false,blending:T.AdditiveBlending});
  for(const p of ornaments){
    const color=p.bow?'#bd353c':p.color;
    const material=new T.MeshStandardMaterial({color,emissive:color,emissiveIntensity:0,
      metalness:.22,roughness:.36,side:T.DoubleSide});

    const obj=new T.Mesh(p.bow?bow:bauble,material);
    obj.position.copy(treePoint(p));obj.rotation.y=Math.PI/2-p.angle;obj.rotateZ(p.tilt);obj.scale.setScalar(p.scale);
    scene.add(obj);
    const knot=mesh(scene,bauble,material,obj.position.x,obj.position.y+(p.bow?0:.059),obj.position.z);
    knot.position.x+=.016*Math.cos(p.angle);knot.position.z+=.016*Math.sin(p.angle);
    knot.scale.setScalar((p.bow?.45:.29)*p.scale);
    const reflection=new T.Sprite(ornamentHalo);
    reflection.position.copy(obj.position);
    reflection.position.x+=.045*Math.cos(p.angle);reflection.position.z+=.045*Math.sin(p.angle);
    reflection.position.y+=.022*p.scale;reflection.scale.setScalar((p.bow?.32:.22)*p.scale);
    scene.add(reflection);
    const nearest=wiring.reduce((best,v,i)=>v.distanceToSquared(obj.position)<wiring[best].distanceToSquared(obj.position)?i:best,0);
    decorations.push({material,nearest,reflection});
  }
  // Glass capsules supply a solid, occluded core. Only the optical halo
  // faces the camera. Both use the same continuous, seekable dimmer values.
  const globes=new T.InstancedMesh(new T.SphereGeometry(1,10,8),glow(0xffffff),bulbs.length);
  const bulbMatrix=new T.Object3D(),lampColor=new T.Color();
  wiring.forEach((v,i)=>{
    bulbMatrix.position.copy(v);
    bulbMatrix.rotation.z=.3*Math.sin(i*2.3);
    const radius=.012+.003*(1+Math.sin(i*1.63));
    bulbMatrix.scale.set(radius,radius*1.42,radius);bulbMatrix.updateMatrix();
    globes.setMatrixAt(i,bulbMatrix.matrix);
  });
  scene.add(globes);
  const bulbGeo=new T.BufferGeometry().setFromPoints(wiring);
  const radiance=new T.Float32BufferAttribute(new Float32Array(3*wiring.length),3);
  bulbGeo.setAttribute('color',radiance);
  const halos=new T.Points(bulbGeo,new T.PointsMaterial({map:halo,size:.53,vertexColors:true,
    transparent:true,depthWrite:false,blending:T.AdditiveBlending}));
  scene.add(halos);
  // Short-range pools give the snow and metal nearby actual diffuse and
  // specular response. Opposite sides of the tree retain their shadows.
  const branchLights=Array.from({length:8},(_,i)=>{
    const at=Math.floor((i+.4)/8*wiring.length);
    const lamp=new T.PointLight(0xffbb72,0,1.15,2);
    lamp.position.copy(wiring[at]);
    lamp.position.x+=(lamp.position.x-tx)*.18;
    lamp.position.z+=(lamp.position.z-tz)*.18;
    lamp.position.y+=.075;scene.add(lamp);return {lamp,at};
  });
  const gains=new Float32Array(wiring.length);
  const lampMetal=mat(0x3b3730), lamps=[];
  for(const l of town.lamps){
    const [x,z]=world(l.base);
    if(x<route.at(0)[0]-5||x>9||z< -7||z>15)continue;
    const pole=mesh(scene,cube,lampMetal,x,.29,z);pole.scale.set(.021,.58,.021);
    const glass=mesh(scene,new T.CylinderGeometry(.037,.027,.073,6),mat(0xe2b27a),x,.61,z);
    mesh(scene,new T.ConeGeometry(.058,.047,6),lampMetal,x,.667,z);
    const aura=new T.Sprite(glowSprite);aura.position.set(x,.61,z);aura.scale.setScalar(.36);scene.add(aura);
    const pool=mesh(scene,new T.PlaneGeometry(1.15,1.15),poolMat,x,.008,z);
    pool.rotation.x=-Math.PI/2;lamps.push({aura,pool,glass,step:l.step??1});
  }
  const patch=new T.PlaneGeometry(1,1);
  function groundPatch(parent,x,z,w,d,material){
    const tile=mesh(parent,patch,material,x,.014,z);
    tile.rotation.x=-Math.PI/2;tile.scale.set(w,d,1);return tile;
  }
  const strips=segments.map(s=>({...s,center:world([s.x,s.y])})).filter(({center:[x,z]})=>
    x>=route.at(0)[0]-4 && x<10 && z>=-9 && z<=16);
  const spill=poolMat.clone();spill.opacity=.21;
  const litStreet=new T.InstancedMesh(patch,spill,strips.length);
  const stamp=new T.Object3D();
  strips.forEach(({center:[x,z],transform},i)=>{
    const along=world([transform[4]+transform[0],transform[5]+transform[1]]);
    stamp.position.set(x,.009,z);stamp.scale.set(1.12,.67,1);
    stamp.rotation.set(-Math.PI/2,-Math.atan2(along[1]-z,along[0]-x),0,'YXZ');
    stamp.updateMatrix();litStreet.setMatrixAt(i,stamp.matrix);
  });
  scene.add(litStreet);
  const loader=new GLTFLoader(), cache=new Map();
  function model(url){
    if(!cache.has(url))cache.set(url,loader.loadAsync(url).then(g=>g.scene).catch(error=>{
      cache.delete(url);throw error;
    }));
    return cache.get(url);
  }
  let figures,loadingFigures;
  function loadResidents(){
    loadingFigures??=Promise.all(['longpuffer','duffle'].map(name=>model('lane/'+name+'.glb')))
      .then(models=>{figures=models;}).catch(error=>{loadingFigures=null;throw error;});
    return loadingFigures;
  }
  const walkers=[];
  const walkFrustum=new T.Frustum(), viewProjection=new T.Matrix4();
  const walkBounds=new T.Sphere(new T.Vector3(),.29);
  const buildings=[];
  const jobs=[];
  for(const [index,b] of town.buildings.entries()){
    const [x,z,dx,dz]=b.frontage??[...world(b.p),0,1];
    if(x<route.at(0)[0]-2 || x>7 || z< -9 || z>16) continue;
    jobs.push(model('../assets/venues/models/'+b.venue+'.glb?v=3').then(original=>{
      const obj=original.clone(true), finishes=[], [roof,wall]=colorways[b.colorway]??colorways.coral;
      obj.traverse(child=>{
        if(!child.isMesh)return;
        const m=child.material=child.material.clone();
        if(m.name==='roof')m.color.setHex(roof);
        if(m.name==='wall')m.color.setHex(wall);
        if(m.name==='ground'||m.name==='roof')snowSurface(m,m.name==='roof'?.78:.6);
        if(['glass','petals','goldglass','berryglass','ivoryglass'].includes(m.name))
          finishes.push({m,name:m.name,base:m.color.clone()});
      });
      obj.rotation.y=Math.atan2(dx,dz);obj.scale.setScalar(b.scale??1);
      obj.position.set(x,.012,z);scene.add(obj);
      const lights=new T.Group();scene.add(lights);
      groundPatch(lights,x+dx*.54,z+dz*.54,dx?1.05:.85,dz?1.05:.85,poolMat);
      if(!b.venue.includes('garden')) {
        const eaves=new T.Box3().setFromObject(obj), h=Math.min(.62,(eaves.max.y-.015)*.76);
        for(let i=0;i<7;i++){
          const offset=(i-3)*.071, bulb=new T.Sprite(glowSprite);
          bulb.position.set(x+dx*.42+dz*offset,h,z+dz*.42-dx*offset);
          bulb.scale.setScalar(.049);lights.add(bulb);
        }
      }
      buildings.push({obj,lights,index,step:b.lightStep??1,finishes});
    }));
  }
  const trailMaterial=glow(0xe0a86d);
  const trails=route.paths.map(path=>{
    const strips=path.legs.map(leg=>{
      const strip=mesh(scene,cube,trailMaterial,leg.a[0],.014,leg.a[1]);
      strip.rotation.y=-Math.atan2(leg.dz,leg.dx);
      return strip;
    });
    const tip=new T.Sprite(glowSprite);tip.scale.setScalar(.20);scene.add(tip);
    const pool=groundPatch(scene,0,0,.52,.52,poolMat);
    return {path,strips,tip,pool};
  });
  let lastDepth=-1;
  let signature='';
  function draw(shot,state,residents){
    const key=[state.guests,state.sales,state.gifts].join('/');
    if(signature!==key){
      signature=key;
      litStreet.count=strips.filter(s=>s.start<=state.sales).length;
      const snow=Math.min(1,state.gifts/150);
      if(snow!==lastDepth){
        settleRoads(snow);
        for(const {bank,delay} of branchBanks){
          const size=bankSize(snow,delay);bank.visible=size>0;bank.scale.setScalar(size);
        }
        const c=snowMap.image.getContext('2d');c.clearRect(0,0,128,128);
        c.fillStyle=maskAtDepth(snow);c.fillRect(0,0,128,128);snowMap.needsUpdate=true;lastDepth=snow;
      }
      for(const {obj,lights,index,step,finishes} of buildings){
        obj.visible=index<state.guests;
        const lit=state.sales>=step;lights.visible=lit && obj.visible;
        for(const {m,name,base} of finishes){
          m.color.copy(base);m.emissive.setHex(0);
          if(lit)m.emissive.setHex(name==='glass'?0xffda9c:0xc28a56);
        }
      }
      for(const l of lamps){
        l.aura.visible=l.pool.visible=state.sales>=l.step;
        l.glass.material.emissive.setHex(l.aura.visible?0xffd494:0);
      }
    }
    ambient.intensity=.8*(1-shot.shade*.98);
    moon.intensity=1.2*(1-shot.shade);
    const litCount=donationBulbs(state.gifts);
    for(let i=0;i<wiring.length;i++){
      const gain=gains[i]=i<litCount?.32+1.48*bulbBoost(i,litCount,shot.strand):0;
      // Unpowered glass stays dark. A warming filament shifts from amber to cream.
      lampColor.setRGB(.045+gain*.95,.035+gain*(.32+.54*gain),.023+gain*(.10+.48*gain));
      globes.setColorAt(i,lampColor);
      const output=gain*(.8+.16*Math.sin(i*1.63));
      radiance.setXYZ(i,output,output*.52,output*.18);
    }
    globes.instanceColor.needsUpdate=true;radiance.needsUpdate=true;
    for(const {lamp,at} of branchLights)lamp.intensity=.48*gains[at];
    for(const {material,nearest,reflection} of decorations){
      const gain=gains[nearest];
      material.emissiveIntensity=.27*gain;
      reflection.visible=gain>.01;
      reflection.scale.setScalar(.10*gain);
    }
    for(const bulb of plazaBulbs)bulb.visible=state.sales>0 || shot.burst>0;
    for(const {path,strips,tip,pool} of trails){
      const distance=path.total*path.progress(shot.seconds*1000);
      path.legs.forEach((leg,i)=>{
        const extent=Math.max(0,Math.min(distance,leg.end)-leg.start),strip=strips[i];
        strip.visible=extent>0;
        strip.position.set(leg.a[0]+leg.dx*extent/2,.014,leg.a[1]+leg.dz*extent/2);
        strip.scale.set(extent,.002,.016);
      });
      const [x,z]=path.at(distance);
      tip.visible=pool.visible=distance>0;
      tip.position.set(x,.028,z);pool.position.set(x,.012,z);
    }
    const d=route.total*shot.thread;
    const lastLeg=route.legs.at(-1);
    const approach=shot.reduced?0:Math.max(0,(d-lastLeg.start)/(lastLeg.end-lastLeg.start));
    const eyeDistance=shot.reduced?route.total*.5:d-1.55-.65*approach;
    let [eyeX,eyeZ]=route.at(eyeDistance);
    const target=route.at(Math.max(0,eyeDistance)+1.65);
    camera.position.set(eyeX,.52,eyeZ);
    camera.lookAt(target[0],.27+.40*approach,target[1]);
    const fov=51+10*approach;
    if(camera.fov!==fov){camera.fov=fov;camera.updateProjectionMatrix();}
    camera.updateMatrixWorld();
    walkFrustum.setFromProjectionMatrix(viewProjection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    for(const r of residents){
      walkBounds.center.set(r.x,.2,r.z);
      const nearby=Math.hypot(r.x-eyeX,r.z-eyeZ)<16 && walkFrustum.intersectsSphere(walkBounds);
      if(!figures || (!nearby && !walkers[r.id]))continue;
      if(!walkers[r.id]){
        const walker=residentModel(figures[r.id%2],r.id);
        const group=new T.Group();group.add(walker.obj);scene.add(group);
        group.scale.setScalar(r.scale);
        walkers[r.id]={...walker,group};
      }
      const {group,stride}=walkers[r.id];
      group.visible=nearby;
      if(group.visible){
        group.position.set(r.x,.023+.008*Math.abs(r.swing),r.z);
        group.rotation.y=Math.atan2(r.dx,r.dz);
        stride(r.swing);
      }
    }
    for(const w of walkers.slice(residents.length))if(w)w.group.visible=false;
    renderer.render(scene,camera);

  }
  await Promise.all(jobs);
  return {draw,loadResidents,canvas:renderer.domElement};
}

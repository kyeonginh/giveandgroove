import * as T from 'three';

// A folded brass shell with warm inset lamps on both faces.
export function treeTopper(){
  const star=new T.Group(), points=[], colors=[], pinholes=[];
  const rim=Array.from({length:10},(_,i)=>{
    const a=Math.PI*(.5+i/5),r=i%2?.17:.39;
    return [r*Math.cos(a),r*Math.sin(a)];
  });
  const brass=new T.Color();
  function facet(a,b,c,tint,centerTint=tint){
    points.push(...a,...b,...c);
    brass.setHex(tint);
    const core=new T.Color(centerTint);
    colors.push(core.r,core.g,core.b,brass.r,brass.g,brass.b,brass.r,brass.g,brass.b);
  }
  for(let i=0;i<10;i++){
    const a=rim[i],b=rim[(i+1)%10];
    facet([...a,.033],[...b,.033],[...b,-.033],0xad773d);
    facet([...a,.033],[...b,-.033],[...a,-.033],0xcda265);
    for(const side of [1,-1]){
      const center=[0,0,.135*side];
      facet(center,[...a,.033*side],[...b,.033*side],i%2?0xffde92:0xffbc5a,i%2?0xfffbe5:0xfff3be);
      if(i%2===0){
        for(const f of [.28,.52,.75])
          pinholes.push([a[0]*f,a[1]*f,(.139-.102*f)*side]);
      }
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(points,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geometry.computeVertexNormals();
  const shell=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,fog:false,toneMapped:false});
  star.add(new T.Mesh(geometry,shell));
  const lamps=new T.InstancedMesh(new T.SphereGeometry(.012,6,4),new T.MeshBasicMaterial({color:0xffefd0}),pinholes.length);
  pinholes.forEach((p,i)=>lamps.setMatrixAt(i,new T.Matrix4().makeTranslation(...p)));
  star.add(lamps);
  return {star,shell};
}

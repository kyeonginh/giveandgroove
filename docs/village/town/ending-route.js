// Ground units are the same coordinates used by the frontage and road fixtures.
export function endingRoute(town){
  const basis=new Map(town.roads.map(r=>[String(r.cell),r.p]));
  const o=basis.get('0,0'), u=basis.get('1,0').map((v,i)=>v-o[i]), v=basis.get('0,1').map((n,i)=>n-o[i]);
  const det=u[0]*v[1]-u[1]*v[0];
  const world=([x,y])=>[((x-o[0])*v[1]-(y-o[1])*v[0])/det,(u[0]*(y-o[1])-u[1]*(x-o[0]))/det];
  const map=([x,z])=>[o[0]+x*u[0]+z*v[0],o[1]+x*u[1]+z*v[1]];
  const junctions=town.endingRoads.flat().map(world);
  const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
  const paths=[
    [[-12.97,8.73],[-8.65,8.73],[-8.65,5.82],[-9.80,5.82],[-9.80,2.91],[-8.43,2.91],[-8.43,0]],
    [[-8,-17.46],[-8,-14.55],[-2.89,-14.55],[-2.89,-11.64],[-1.37,-11.64],[-1.37,-8.73],[-2.36,-8.73],[-2.36,-5.82],[.35,-5.82],[.35,-2.91]],
    [[18.26,-2.91],[13.94,-2.91],[13.94,0],[2.92,0]],
    [[8,17.46],[8,14.55],[9.59,14.55],[9.59,11.64],[4.49,11.64],[4.49,8.73],[1.17,8.73],[1.17,5.82],[1.21,5.82],[1.21,2.91]]
  ].map((corners,i)=>{
    // Snap each turn to a real junction. The final segment crosses the open plaza.
    const stops=corners.map(target=>junctions.reduce((a,b)=>distance(a,target)<distance(b,target)?a:b));
    stops.push(world(town.tree));
    let total=0;
    const legs=stops.slice(1).map((b,i)=>{
      const a=stops[i],length=distance(a,b),start=total;
      total+=length;
      return {a,b,start,end:total,dx:(b[0]-a[0])/length,dz:(b[1]-a[1])/length};
    });
    function at(d){
      const leg=legs.find(l=>d<l.end)??legs.at(-1);
      const along=Math.max(0,Math.min(d,total)-leg.start);
      return [leg.a[0]+leg.dx*along,leg.a[1]+leg.dz*along];
    }
    const begin=[3000,3030,3060,3090][i],end=[6450,6630,6810,7000][i];
    const progress=ms=>Math.min(1,Math.max(0,(ms-begin)/(end-begin)));
    return {at,total,legs,progress};
  });
  return {...paths[0],paths,map,world};
}

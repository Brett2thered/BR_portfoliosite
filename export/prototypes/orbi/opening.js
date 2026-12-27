import * as THREE from 'three';

export const REVEAL = 3.2;
export const ROLL = 4.1;
export const END = 4.65;

// Each vertex carries a polar angle, longitude and dot radius. Trail vertices
// use earlier samples of the same motion, so the trace follows the head in 3D.
const project = `
  attribute vec3 trace;
  uniform float clock, opacity, pixels;
  uniform vec4 frame;
  varying float light;
  varying vec4 disc;

  mat2 turn(float a){
    float c=cos(a),s=sin(a);
    return mat2(c,s,-s,c);
  }

  void main(){
    float t=clock-trace.x;
    float band=position.x;
    float yaw=-.28+.17*sin(3.1*t)+.98*smoothstep(-.1,.86,t)
              -1.34*smoothstep(.93,1.82,t)+.88*smoothstep(1.92,2.86,t);
    float pitch=.17-.41*smoothstep(.02,.92,t)+.66*smoothstep(.86,1.68,t)
                -1.11*smoothstep(1.78,2.75,t)+.77*smoothstep(2.72,3.74,t);
    float settle=1.-smoothstep(3.05,4.06,t);
    float spin=-.32*t-1.42*smoothstep(.85,1.86,t)+.93*smoothstep(2.08,3.18,t);
    float twist=.105*sin(3.7*t-2.9*band)+.19*band*sin(2.65*t);
    float phi=position.y+spin+twist*settle;
    float lat=band*(1.+.045*sin(4.5*t-band*2.4)*settle);
    vec3 n=vec3(sin(lat)*vec2(cos(phi),sin(phi)),cos(lat));
    n.yz=turn(-pitch*settle)*n.yz;
    n.xz=turn(-yaw*settle)*n.xz;

    // Perspective from just outside the sphere. The outer grains occupy a
    // deeper volume than the dots, with their own displacement during a turn.
    float eye=4.2;
    vec3 p=n*trace.y;
    float zoom=sqrt(eye*eye-1.)/(eye-p.z);
    vec2 projected=p.xy*zoom;
    float facing=(n.z*eye-1.)/length(vec3(0.,0.,eye)-n);
    float visible=smoothstep(-.03,.14,facing);
    light=opacity*trace.z*visible*(1.-smoothstep(3.77,4.24,clock));
    gl_Position=vec4(frame.xy+projected*frame.zw,0.,1.);
    gl_PointSize=1.;

    #ifdef DISC
      // A contraction travels from the pole to the equator. On the return
      // sweep the near rows swell and the distant rows flatten to slivers.
      float phase=t-.19*band;
      float pinch=smoothstep(.28,.89,phase)*(1.-smoothstep(.92,1.46,phase));
      float crest=smoothstep(1.08,1.6,phase)*(1.-smoothstep(2.62,3.18,phase));
      float size=position.z*(1.-.72*pinch)*(1.+.14*sin(4.7*t-3.8*band));
      size*=1.+crest*.45*smoothstep(.24,.95,facing);
      float radius=pixels*size*zoom;
      float squeeze=max(.105,facing);
      if(band==0.){radius=.074*pixels;squeeze=.92;light*=.52;}
      disc=vec4(length(n.xy)>.0001?normalize(n.xy):vec2(1.,0.),squeeze,radius);
      gl_PointSize=2.*radius+3.;
    #endif
    #ifdef GRAIN
      gl_PointSize=clamp(.006*pixels*zoom,.9,2.6);
    #endif
  }`;

const ink = `
  varying float light;
  varying vec4 disc;
  void main(){
    float a=light;
    #ifdef DISC
      vec2 d=(gl_PointCoord-.5)*vec2(1.,-1.)*(2.*disc.w+3.);
      vec2 local=vec2(dot(d,disc.xy)/disc.z,dot(d,vec2(-disc.y,disc.x)));
      float edge=length(local)-disc.w;
      float aa=max(.62,.63*fwidth(edge));
      #ifdef RING
        edge=abs(edge)-.45;
      #endif
      a*=1.-smoothstep(-aa,aa,edge);
    #endif
    gl_FragColor=vec4(1.,1.,1.,a);
  }`;

export function createOpening(){
  const root=new THREE.Scene(), camera=new THREE.Camera();
  const uniforms={clock:{value:0},opacity:{value:1},pixels:{value:1},frame:{value:new THREE.Vector4()}};
  const options={transparent:true,depthWrite:false,depthTest:false,uniforms};
  const backdrop=new THREE.Mesh(new THREE.PlaneGeometry(2,2),new THREE.ShaderMaterial({
    ...options,
    vertexShader:'void main(){gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:'uniform float opacity;void main(){gl_FragColor=vec4(0.,0.,0.,opacity);}'
  }));
  backdrop.frustumCulled=false;
  root.add(backdrop);

  function layer(vertices,defines,lines=false){
    const geometry=new THREE.BufferGeometry();
    const data=new THREE.InterleavedBuffer(new Float32Array(vertices),6);
    geometry.setAttribute('position',new THREE.InterleavedBufferAttribute(data,3,0));
    geometry.setAttribute('trace',new THREE.InterleavedBufferAttribute(data,3,3));
    const material=new THREE.ShaderMaterial({...options,defines,vertexShader:project,fragmentShader:ink});
    const mesh=lines?new THREE.LineSegments(geometry,material):new THREE.Points(geometry,material);
    mesh.frustumCulled=false;
    mesh.renderOrder=root.children.length;
    root.add(mesh);
  }

  // Fixed seed keeps the particles and filament lengths stable across replays.
  let seed=521;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const dots=[], hairs=[], grains=[];
  // Offset adjacent rows so the largest heads stay separate at full scale.
  const bands=[
    [.20,10,.017,0],[.38,10,.031,.12],[.55,20,.041,0],[.765,10,.055,.148],
    [1.005,10,.071,-.135],[1.26,10,.084,.15],[1.51,10,.043,-.135]
  ];
  for(const [lat,count,radius,offset] of bands){
    for(let i=0;i<count;i++){
      const angle=Math.PI*(.5+2*i/count)+offset;
      const dot=[lat,angle,radius];
      dots.push(...dot,0,1,.97);
      hairs.push(...dot,0,1,.44,...dot,0,1.08+.27*random(),0);
      const duration=.11+.16*random();
      for(let j=0;j<12;j++){
        for(const s of [j/12,(j+1)/12]){
          hairs.push(...dot,duration*s,1,.65*(1-s));
        }
      }
    }
  }
  for(let i=0;i<3100;i++){
    const lat=Math.acos(1.-random()*.94);
    grains.push(lat,random()*Math.PI*2,0,random()*.09,.9+.43*random(),.22*random()**2);
  }
  layer(grains,{GRAIN:1});
  layer(hairs,{},true);
  layer(dots,{DISC:1});
  layer([0,0,0,0,1,1],{DISC:1,RING:1});

  const shell=new THREE.Vector3();
  const {smoothstep,lerp}=THREE.MathUtils;
  return {
    draw(renderer,t,width,height,pcam,position){
      const seat=smoothstep(t,REVEAL,4.02);
      let radius=Math.min(width,height)*(.275+.023*Math.sin(4.2*t-.25));
      if(t>=REVEAL){
        const depth=-shell.copy(position).applyMatrix4(pcam.matrixWorldInverse).z;
        shell.copy(position).project(pcam);
        radius=lerp(radius,.5*height*pcam.projectionMatrix.elements[5]/Math.sqrt(depth*depth-1),seat);
      }
      uniforms.clock.value=t;
      uniforms.pixels.value=radius*renderer.getPixelRatio();
      uniforms.frame.value.set(shell.x*seat,shell.y*seat,2*radius/width,2*radius/height);
      uniforms.opacity.value=1-smoothstep(t,REVEAL,END);
      renderer.autoClear=false;
      renderer.render(root,camera);
      renderer.autoClear=true;
    },
    dispose(){
      for(const child of root.children){child.geometry.dispose();child.material.dispose();}
    }
  };
}

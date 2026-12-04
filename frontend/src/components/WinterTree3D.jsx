import {useEffect,useRef} from 'react';
import * as THREE from 'three';

export default function WinterTree3D({lit,gifts=[],onGift,onEnergy,awakening=false}) {
  const host=useRef(null);
  const lights=useRef([]);
  const glows=useRef([]);
  const illumination=useRef(null);
  const render=useRef(()=>{});
  const spin=useRef(()=>{});
  const callback=useRef(onGift);
  callback.current=onGift;
  const energyAction=useRef(onEnergy);
  energyAction.current=onEnergy;
  useEffect(()=>{
    const node=host.current;
    const renderer=new THREE.WebGLRenderer({alpha:true,antialias:false});
    renderer.setPixelRatio(1);
    renderer.setClearColor(0,0);
    node.appendChild(renderer.domElement);
    const scene=new THREE.Scene();
    const camera=new THREE.PerspectiveCamera(32,1,.1,40);
    camera.position.set(0,1.86,8.6);
    camera.lookAt(0,1.86,0);
    const tree=new THREE.Group();
    scene.add(tree);
    const geometry=new THREE.BoxGeometry(1,1,1);
    const materials=[0x1e3932,0x294b3b,0x365845,0x173028].map(color=>new THREE.MeshLambertMaterial({color}));
    const wood=new THREE.MeshLambertMaterial({color:0x69503c});
    const bulbMaterial=new THREE.MeshBasicMaterial({color:0x73664e});
    const colors=[0xff6859,0xffe262,0x65f9b6,0x69bfff,0xda86ff];
    const bulbMaterials=colors.map(color=>new THREE.MeshBasicMaterial({color}));
    const glowCanvas=document.createElement('canvas');
    glowCanvas.width=64;glowCanvas.height=64;
    const context=glowCanvas.getContext('2d');
    const gradient=context.createRadialGradient(32,32,0,32,32,32);
    gradient.addColorStop(0,'rgba(255,255,255,.8)');
    gradient.addColorStop(.22,'rgba(255,255,255,.35)');
    gradient.addColorStop(1,'rgba(255,255,255,0)');
    context.fillStyle=gradient;
    context.fillRect(0,0,64,64);
    const glowTexture=new THREE.CanvasTexture(glowCanvas);
    const glowMaterials=colors.map(color=>new THREE.SpriteMaterial({
      map:glowTexture,color,transparent:true,opacity:0,depthWrite:false,
      blending:THREE.AdditiveBlending,
    }));
    function block(x,y,z,size,material){
      const mesh=new THREE.Mesh(geometry,material);
      mesh.position.set(x,y,z);
      mesh.scale.setScalar(size);
      tree.add(mesh);
      return mesh;
    }
    const trunk=block(0,.36,0,.26,wood);
    trunk.position.y=.55;
    trunk.scale.set(.29,.9,.29);
    const metal=new THREE.MeshLambertMaterial({color:0x42484b});
    const trim=new THREE.MeshLambertMaterial({color:0x9e9279});
    const red=new THREE.MeshLambertMaterial({color:0xb34f3d});
    const cableMaterial=new THREE.MeshLambertMaterial({color:0x665943});
    const floorMaterial=new THREE.MeshLambertMaterial({color:0x232827});
    block(0,.04,0,1,metal).scale.set(.88,.14,.26);
    block(0,.04,0,1,metal).scale.set(.26,.14,.88);
    const shadowGeometry=new THREE.CircleGeometry(.88,24);
    const shadowMaterial=new THREE.MeshBasicMaterial({color:0x000000,transparent:true,opacity:.25,depthWrite:false});
    const shadow=new THREE.Mesh(shadowGeometry,shadowMaterial);
    shadow.rotation.x=-Math.PI/2;
    shadow.position.y=-.013;
    tree.add(shadow);
    const buttonBase=block(1.3,.1,.72,1,metal);
    buttonBase.scale.set(.58,.22,.48);
    block(1.3,.225,.72,1,trim).scale.set(.5,.04,.4);
    const buttonGeometry=new THREE.CylinderGeometry(.17,.19,.08,16);
    const button=new THREE.Mesh(buttonGeometry,red);
    button.position.set(1.3,.285,.72);
    tree.add(button);
    const cableCurve=new THREE.CatmullRomCurve3([
      new THREE.Vector3(.16,.3,0),new THREE.Vector3(.3,.07,.12),
      new THREE.Vector3(.58,.025,.27),new THREE.Vector3(.9,.025,.54),
      new THREE.Vector3(1.12,.06,.72),
    ]);
    const cableGeometry=new THREE.TubeGeometry(cableCurve,24,.018,5,false);
    tree.add(new THREE.Mesh(cableGeometry,cableMaterial));
    const foliageStart=tree.children.length;
    for(let tier=0;tier<5;tier++){
      const radius=6-tier;
      const y=.66+tier*.49;
      for(let layer=0;layer<3;layer++){
        const edge=radius-layer;
        for(let x=-edge;x<=edge;x++){
          for(let z=-edge;z<=edge;z++){
            if(x*x+z*z>(edge+.3)**2)continue;
            block(x*.17,y+layer*.17,z*.17,.18,materials[Math.abs(x*3+z+tier)%4]);
            if(layer===0&&x*x+z*z>(edge-1)**2&&(x+z)%2===0)
              block(x*.18,y-.09,z*.18,.12,materials[(Math.abs(x+z)+tier)%4]);
          }
        }
      }
      for(let index=0;index<8;index++){
        const angle=index*Math.PI/4+tier*.43;
        const mesh=block(Math.cos(angle)*radius*.18,y+.1,Math.sin(angle)*radius*.18,.095,bulbMaterials[(index+tier)%5]);
        mesh.userData.bright=colors[(index+tier)%5];
        lights.current.push(mesh);
        const halo=new THREE.Sprite(glowMaterials[(index+tier)%5]);
        halo.position.copy(mesh.position);
        halo.scale.set(.46,.46,1);
        tree.add(halo);
        glows.current.push(halo);
      }
    }
    const starMaterial=new THREE.MeshBasicMaterial({color:0xc4ad75});
    block(0,3.2,0,.15,starMaterial);
    block(0,3.37,0,.12,starMaterial);
    block(-.15,3.2,0,.1,starMaterial);
    block(.15,3.2,0,.1,starMaterial);
    for(const part of tree.children.slice(foliageStart)){
      part.position.x*=1.2;
      part.position.z*=1.2;
      part.position.y=.36+(part.position.y-.36)*1.12+.35;
      part.scale.multiplyScalar(1.12);
    }
    const giftMaterials=[0xb55249,0x527e71,0x8265a0,0x4f82a1,0xbd9853,0xa56086,0x7c974f,0xb67746].map(color=>new THREE.MeshLambertMaterial({color}));
    const ribbon=new THREE.MeshLambertMaterial({color:0xf6d68e});
    const giftMeshes=[];
    gifts.forEach((gift,index)=>{
      const perRing=16;
      const ring=Math.floor(index/perRing)%3;
      const tier=Math.floor(index/(perRing*3));
      // Reserve a clear sector around the switch at x=1.3, z=.72.
      const angle=1.12+(index%perRing)*(Math.PI*2-1.25)/(perRing-1)+tier*.025;
      const radius=.8+ring*.33;
      const giftY=.16+tier*.25;
      const x=Math.cos(angle)*radius,z=Math.sin(angle)*radius;
      let hash=0;
      for(const character of gift.id)hash=(hash*31+character.charCodeAt(0))>>>0;
      const mesh=block(x,giftY,z,.25,giftMaterials[hash%giftMaterials.length]);
      mesh.userData.gift=gift;
      giftMeshes.push(mesh);
      block(x,giftY,z,.26,ribbon).scale.set(.035,.26,.26);
      block(x,giftY,z,.26,ribbon).scale.set(.26,.26,.035);
    });
    const ambient=new THREE.AmbientLight(0xb1bec5,.32);
    scene.add(ambient);
    const side=new THREE.DirectionalLight(0xffd8a0,.28);
    side.position.set(-4,3,2);
    scene.add(side);
    const rim=new THREE.DirectionalLight(0xffe1b4,.16);
    rim.position.set(4,2,-2);
    scene.add(rim);
    const festive=[
      {color:0xff5268,position:[-.9,1.5,1.1]},
      {color:0x55bfff,position:[.85,2.25,1]},
      {color:0x69f3ad,position:[0,.8,1.15]},
    ].map(({color,position})=>{
      const lamp=new THREE.PointLight(color,0,3.5,2);
      lamp.position.set(...position);tree.add(lamp);return lamp;
    });
    illumination.current={ambient,festive};
    render.current=()=>{
      const bounds=node.getBoundingClientRect();
      renderer.setSize(Math.max(1,Math.round(bounds.width/2)),Math.max(1,Math.round(bounds.height/2)),false);
      camera.aspect=bounds.width/Math.max(1,bounds.height);
      camera.updateProjectionMatrix();
      renderer.render(scene,camera);
    };
    let spinFrame;
    spin.current=()=>{
      cancelAnimationFrame(spinFrame);
      if(window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;
      const start=performance.now(),angle=tree.rotation.y;
      const frame=now=>{
        const progress=Math.min(1,(now-start)/1700);
        const ease=1-Math.pow(1-progress,3);
        tree.rotation.y=angle+Math.PI*2*ease;
        renderer.render(scene,camera);
        if(progress<1)spinFrame=requestAnimationFrame(frame);
        else tree.rotation.y=angle;
      };
      spinFrame=requestAnimationFrame(frame);
    };
    const resize=new ResizeObserver(()=>render.current());
    resize.observe(node);
    let drag=null;
    let releaseTimer;
    const raycaster=new THREE.Raycaster();
    const down=event=>{
      if(event.button!==0)return;
      drag={id:event.pointerId,x:event.clientX,start:event.clientX};
      node.setPointerCapture(event.pointerId);
    };
    const move=event=>{
      if(drag?.id!==event.pointerId)return;
      tree.rotation.y+=(event.clientX-drag.x)*.012;
      drag.x=event.clientX;
      render.current();
    };
    const up=event=>{
      if(drag?.id!==event.pointerId)return;
      if(Math.abs(event.clientX-drag.start)<6){
        const box=node.getBoundingClientRect();
        raycaster.setFromCamera(new THREE.Vector2((event.clientX-box.left)/box.width*2-1,1-(event.clientY-box.top)/box.height*2),camera);
        const hit=raycaster.intersectObjects([button,buttonBase,...giftMeshes])[0];
        if(hit?.object===button||hit?.object===buttonBase){
          button.position.y=.25;
          button.material.color.set(0xff2029);
          render.current();
          clearTimeout(releaseTimer);
          releaseTimer=setTimeout(()=>{
            button.position.y=.285;
            button.material.color.set(0xb34f3d);
            render.current();
          },180);
          energyAction.current?.();
        }
        else if(hit)callback.current?.(hit.object.userData.gift);
      }
      drag=null;
    };
    const key=event=>{
      if(!['ArrowLeft','ArrowRight'].includes(event.key))return;
      event.preventDefault();tree.rotation.y+=event.key==='ArrowLeft'?-.2:.2;render.current();
    };
    node.addEventListener('pointerdown',down);
    node.addEventListener('pointermove',move);
    node.addEventListener('pointerup',up);
    node.addEventListener('lostpointercapture',up);
    node.addEventListener('keydown',key);
    render.current();
    return()=>{
      resize.disconnect();
      cancelAnimationFrame(spinFrame);
      spin.current=()=>{};
      clearTimeout(releaseTimer);
      node.removeEventListener('pointerdown',down);
      node.removeEventListener('pointermove',move);
      node.removeEventListener('pointerup',up);
      node.removeEventListener('lostpointercapture',up);
      node.removeEventListener('keydown',key);
      geometry.dispose();
      glowTexture.dispose();
      glowMaterials.forEach(material=>material.dispose());
      buttonGeometry.dispose();
      cableGeometry.dispose();
      shadowGeometry.dispose();
      shadowMaterial.dispose();
      [metal,trim,red,cableMaterial,floorMaterial].forEach(material=>material.dispose());
      [...materials,...bulbMaterials,...giftMaterials,ribbon,wood,bulbMaterial,starMaterial].forEach(material=>material.dispose());
      renderer.dispose();
      node.replaceChildren();
      lights.current=[];
      glows.current=[];
      illumination.current=null;
      render.current=()=>{};
    };
  },[gifts.length]);
  useEffect(()=>{
    for(const bulb of lights.current)bulb.material.color.set(lit?bulb.userData.bright:0x504635);
    for(const halo of glows.current)halo.material.opacity=lit?.95:0;
    if(illumination.current){
      illumination.current.ambient.intensity=lit?.4:.32;
      for(const lamp of illumination.current.festive)lamp.intensity=lit?2.6:0;
    }
    render.current();
  },[lit,gifts.length]);
  useEffect(()=>{if(awakening)spin.current();},[awakening]);
  return <div className="winter-tree-3d" ref={host} tabIndex={0} role="group" aria-label="Вращай ёлку пальцем или стрелками. Нажми подарок, чтобы узнать автора."/>;
}

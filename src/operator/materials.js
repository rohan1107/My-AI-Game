import * as T from 'three'
import { noise, rng } from '../alpine.js'
import { colors } from '../common.js'
import { mapId } from '../map.js'

// Linear multipliers for the five print dyes, from deepest ink to unprinted
// base cloth. The studio exporter uses the same swatches as the renderer.
export const dyes=[
  [[.068,.076,.084],[.17,.21,.24],[.46,.49,.47],[.83,.89,.88],[1.29,1.34,1.36]],
  [[.09,.061,.043],[.3,.2,.103],[.62,.423,.235],[.95,.7,.417],[1.28,1.03,.687]],
  [[.037,.045,.029],[.121,.083,.048],[.17,.219,.089],[.38,.391,.212],[.754,.659,.403]]
]

// R is a multi-scale mountain camouflage print, G is woven ripstop, B is
// irregular powder caught at the tops of folds. All three use the same UVs.
export function uniformTexture(){
  const size=512, pixels=new Uint8Array(size*size*4), random=rng(1003)
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const u=x+noise(x*.043,y*.05)*18, v=y+noise(x*.054,y*.031)*16
    const field=.48*noise(u*.018,v*.031)+.27*noise(u*.041,v*.066)+
      .17*noise(u*.118,v*.092)+.08*noise(u*.2,v*.24)
    const flecks=noise(x*.135,y*.21)
    const print=field<.315||flecks<.065?0:field<.413?64:field<.501?128:field<.598?192:255
    const grain=random(), thread=((x+y)%4===0?14:0)+(x%10===0||y%10===0?16:0)
    const ice=.51*noise(x*.12,y*.19)+.32*grain+.17*noise(x*.84,y*.84)
    pixels.set([print,121+78*grain+thread+noise(x*.034,y*.035)*41,255*ice,255],(x+y*size)*4)
  }
  const texture=new T.DataTexture(pixels,size,size)
  texture.wrapS=texture.wrapT=T.RepeatWrapping
  texture.magFilter=T.LinearFilter
  texture.minFilter=T.LinearMipmapLinearFilter
  texture.generateMipmaps=true
  texture.needsUpdate=true
  return texture
}

export function operatorMaterials(){
  const data=uniformTexture()
  return colors.map((color,index)=>{
    const material=new T.MeshStandardMaterial({
      vertexColors:true, roughness:.86, envMapIntensity:.48,
      name:'Field uniform '+index
    })
    // The map renderer releases all three squad materials together. The
    // shared texture lives in a shader uniform outside standard material maps.
    if(index===0)material.addEventListener('dispose',()=>data.dispose())
    material.onBeforeCompile=shader=>{
      shader.uniforms.kitTexture={value:data}
      shader.uniforms.squadTape={value:new T.Color(color)}
      shader.uniforms.alpine={get value(){return mapId===0?1:0}}
      const inks=dyes.map(palette=>palette.flat())
      shader.uniforms.dyes={get value(){return inks[mapId]}}
      const varyings='varying vec2 printUV; varying float surface; varying float upness;'
      shader.vertexShader='attribute float kit; '+varyings+'\n'+shader.vertexShader
        .replace('#include <begin_vertex>',`
          #include <begin_vertex>
          surface=kit;
          printUV=uv;
          upness=normal.y;
        `)
      shader.fragmentShader=varyings+'\nuniform vec3 squadTape, dyes[5]; uniform float alpine; uniform sampler2D kitTexture;\n'+shader.fragmentShader
        .replace('#include <color_fragment>',`
          #include <color_fragment>
          vec3 weave=texture2D(kitTexture,printUV).rgb;
          float camo=1.-step(.5,abs(surface-1.));
          float hard=1.-step(.5,abs(surface-2.));
          float optics=1.-step(.5,abs(surface-3.));
          float tape=1.-step(.5,abs(surface-4.));
          float skin=step(4.5,surface);
          float printIndex=weave.r*4.;
          int layer=min(3,int(printIndex));
          vec3 ink=mix(dyes[layer],dyes[layer+1],printIndex-float(layer));
          diffuseColor.rgb*=mix(vec3(1.),ink,camo);
          diffuseColor.rgb*=mix(.18+weave.g,1.,max(skin,max(hard,optics)));
          float snow=alpine*(1.-skin)*smoothstep(.66,.89,weave.b)*smoothstep(.4,.96,upness);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.73,.8,.94),snow*(1.-optics)*.82);
          diffuseColor.rgb=mix(diffuseColor.rgb,squadTape,tape);
        `)
        .replace('#include <roughnessmap_fragment>',`
          #include <roughnessmap_fragment>
          roughnessFactor=mix(.92-.1*weave.g,.4,hard);
          roughnessFactor=mix(roughnessFactor,.13,optics);
          roughnessFactor=mix(roughnessFactor,.69,skin);
        `)
        .replace('#include <metalnessmap_fragment>',`
          #include <metalnessmap_fragment>
          metalnessFactor=.56*hard+.42*optics;
        `)
        .replace('#include <opaque_fragment>',`
          float rim=pow(1.-saturate(dot(normal,normalize(vViewPosition))),3.);
          outgoingLight+=diffuseColor.rgb*(.13+rim*.41+tape*.51);
          outgoingLight+=vec3(.043,.052,.062)*rim*(1.-hard);
          #include <opaque_fragment>
        `)
    }
    return material
  })
}

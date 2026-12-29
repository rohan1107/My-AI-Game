import * as T from 'three'
import { noise, rng } from '../alpine.js'
import { colors } from '../common.js'

// R is a multi-scale mountain camouflage print, G is woven ripstop, B is
// irregular powder caught at the tops of folds. All three use the same UVs.
export function uniformTexture(){
  const size=512, pixels=new Uint8Array(size*size*4), random=rng(1003)
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const u=Math.floor(x/4), v=Math.floor(y/4)
    const field=.51*noise(u*.087,v*.093)+.26*noise(u*.18,v*.21)+
      .15*noise(u*.54,v*.43)+.08*noise(u*1.8,v*1.5)
    const print=field<.32?33:field<.415?71:field<.488?127:field<.605?182:239
    const grain=random(), thread=((x+y)%4===0?14:0)+(x%10===0||y%10===0?16:0)
    const ice=.51*noise(x*.12,y*.19)+.32*grain+.17*noise(x*.84,y*.84)
    pixels.set([print,147+59*grain+thread,255*ice,255],(x+y*size)*4)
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
      vertexColors:true, roughness:.86, envMapIntensity:.55,
      name:'Winter uniform '+index
    })
    material.onBeforeCompile=shader=>{
      shader.uniforms.kitTexture={value:data}
      shader.uniforms.squadTape={value:new T.Color(color)}
      const varyings='varying vec2 printUV; varying float surface; varying float upness;'
      shader.vertexShader='attribute float kit; '+varyings+'\n'+shader.vertexShader
        .replace('#include <begin_vertex>',`
          #include <begin_vertex>
          surface=kit;
          printUV=uv;
          upness=normal.y;
        `)
      shader.fragmentShader=varyings+'\nuniform vec3 squadTape; uniform sampler2D kitTexture;\n'+shader.fragmentShader
        .replace('#include <color_fragment>',`
          #include <color_fragment>
          vec3 weave=texture2D(kitTexture,printUV).rgb;
          float camo=1.-step(.5,abs(surface-1.));
          float hard=1.-step(.5,abs(surface-2.));
          float optics=1.-step(.5,abs(surface-3.));
          float tape=step(3.5,surface);
          vec3 ink=mix(vec3(.18,.21,.24),vec3(1.34,1.36,1.38),weave.r);
          diffuseColor.rgb*=mix(vec3(1.),ink,camo);
          diffuseColor.rgb*=mix(.18+weave.g,1.,max(hard,optics));
          float snow=smoothstep(.59,.84,weave.b)*smoothstep(.32,.96,upness);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.73,.8,.94),snow*(1.-optics)*.82);
          diffuseColor.rgb=mix(diffuseColor.rgb,squadTape,tape);
        `)
        .replace('#include <roughnessmap_fragment>',`
          #include <roughnessmap_fragment>
          roughnessFactor=mix(.92-.1*weave.g,.4,hard);
          roughnessFactor=mix(roughnessFactor,.13,optics);
        `)
        .replace('#include <metalnessmap_fragment>',`
          #include <metalnessmap_fragment>
          metalnessFactor=.56*hard+.42*optics;
        `)
        .replace('#include <opaque_fragment>',`
          float rim=pow(1.-saturate(dot(normal,normalize(vViewPosition))),3.);
          outgoingLight+=diffuseColor.rgb*(.17+rim*.63+tape*.51);
          outgoingLight+=vec3(.065,.081,.10)*rim*(1.-hard);
          #include <opaque_fragment>
        `)
    }
    return material
  })
}

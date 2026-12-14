import * as THREE from '../vendor/three-0.187.0/three.module.js';

// Local fibres follow the geometry during page turns. Only the miniature sets
// receive this finish. Keep the print, glass, polished eyes and metal intact.
export function finishPaper(group) {
  group.traverse(mesh => {
    if (!mesh.isMesh) return;
    for (const mat of [].concat(mesh.material)) {
      if (!mat?.isMeshStandardMaterial || mat.transparent || mat.map ||
        mat.roughness < .58 || mat.metalness > .28 || mat.userData.bookPaper) continue;
      mat.userData.bookPaper = true;
      const previous = mat.onBeforeCompile;
      mat.customProgramCacheKey = () => 'bookSurface-v1' + previous.toString();
      mat.onBeforeCompile = function(shader, renderer) {
        previous.call(this, shader, renderer);
        shader.vertexShader = 'varying vec3 vStock;\n' + shader.vertexShader.replace('#include <begin_vertex>',
          '#include <begin_vertex>\nvStock = position;');
        shader.fragmentShader = `
          varying vec3 vStock;
          float fleck(vec3 v) {
            vec3 p = fract(v * vec3(.1031,.1030,.0973));
            p += dot(p, p.yzx + 33.33);
            return fract((p.x + p.y) * p.z);
          }
          float fibre(vec3 p) {
            vec3 i = floor(p);
            vec3 t = smoothstep(vec3(0.),vec3(1.), fract(p));
            return mix(mix(fleck(i),fleck(i+vec3(1,0,0)),t.x),
              mix(fleck(i+vec3(0,1,0)),fleck(i+vec3(1,1,0)),t.x),t.y);
          }
        ` + shader.fragmentShader.replace('#include <color_fragment>', `
          #include <color_fragment>
          vec3 pulp = vec3(vStock.x + vStock.z*.57, vStock.y - vStock.z*.72, .31);
          float a = fibre(pulp*vec3(13.,27.,1.)) - .5;
          float b = fibre(pulp*vec3(55.,145.,1.)) - .5;
          float visibility = 1. - smoothstep(.006, .025, length(fwidth(pulp)));
          diffuseColor.rgb *= 1. + a*.104 + b*.148*visibility;
        `).replace('#include <opaque_fragment>', `
          float bevel = pow(1. - max(dot(normal, normalize(vViewPosition)), 0.), 3.);
          outgoingLight += diffuseColor.rgb * vec3(.17, .145, .105) * bevel;
          #include <opaque_fragment>
        `);
      };
    }
  });
}

// The contact pass reconstructs local shape from the same depth buffer as the
// printed scene. No extra draws of rigged characters or duplicate shadow meshes.
export function contactLight(renderer) {
  const gl = renderer.getContext();
  const capable = renderer.extensions.has('EXT_color_buffer_float') &&
    renderer.capabilities.maxSamples >= 2 && (navigator.deviceMemory ?? 8) > 2 &&
    !matchMedia('(pointer:coarse)').matches;
  if (!capable) return null;
  const samples = Math.min(4, renderer.capabilities.maxSamples);
  // The opaque scene is tone-mapped once. No subsequent pass reads its alpha.
  const packed = gl.getInternalformatParameter(gl.RENDERBUFFER,gl.R11F_G11F_B10F,gl.SAMPLES)?.includes(samples);
  const target = new THREE.WebGLRenderTarget(1, 1, {
    ...(packed ? { format:THREE.RGBFormat, type:THREE.UnsignedInt101111Type } : { type:THREE.HalfFloatType }),
    samples,
    minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
    depthTexture: new THREE.DepthTexture(1, 1, THREE.UnsignedIntType),
  });
  const size = new THREE.Vector2();
  const viewScale = new THREE.Vector2(), offset = new THREE.Vector2(), pixel = new THREE.Vector2();
  const scene = new THREE.Scene(), camera = new THREE.OrthographicCamera(-1,1,1,-1,0,1);
  const material = new THREE.ShaderMaterial({
    uniforms:{
      source:{value:target.texture}, depthMap:{value:target.depthTexture},
      viewScale:{value:viewScale}, offset:{value:offset}, pixel:{value:pixel},
      nearPlane:{value:.1},farPlane:{value:60},
      toWorld:{value:new THREE.Matrix4()}, reading:{value:0},
    },
    depthTest:false,depthWrite:false,
    vertexShader:`
      varying vec2 vUv;
      void main(){vUv=uv; gl_Position=vec4(position.xy,0.,1.);}
    `,
    fragmentShader:`
      uniform sampler2D source;
      uniform highp sampler2D depthMap;
      uniform vec2 viewScale, offset, pixel;
      uniform float nearPlane, farPlane, reading;
      uniform mat4 toWorld;
      varying vec2 vUv;
      vec3 viewPoint(vec2 uv) {
        float d = texture2D(depthMap,uv).x;
        float z = nearPlane * farPlane / (farPlane - d * (farPlane - nearPlane));
        return vec3((uv - offset) * viewScale, -1.) * z;
      }
      vec3 gradientAt(vec3 p, vec2 stepUV) {
        vec3 a = viewPoint(vUv + stepUV) - p;
        vec3 b = p - viewPoint(vUv - stepUV);
        return abs(a.z) < abs(b.z) ? a : b;
      }
      void main() {
        vec3 color = texture2D(source,vUv).rgb;
        vec3 p = viewPoint(vUv);
        float seed = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711056,.00583715))));
        float angle = seed * 1.57;
        vec2 dir = vec2(cos(angle),sin(angle));
        vec3 local = (toWorld * vec4(p, 1.)).xyz - vec3(13.5,1.87,1.3);
        float walls = smoothstep(1.95, 3.25, -local.z);
        float desk = max(smoothstep(2.8, 3.74, abs(local.x)), smoothstep(2.07,3.3, local.z));
        float coc = reading * max(walls, desk * .72);
        // Beyond the tilt-shift transition only 1/13 of the centre sample
        // survives. Skip its 16 depth taps and keep the blur spiral's phase.
        if (coc < .44) {
          vec3 dx = gradientAt(p, vec2(pixel.x,0.));
          vec3 dy = gradientAt(p, vec2(0.,pixel.y));
          vec3 n = normalize(cross(dx,dy));
          float radius = .178;
          vec2 reach = radius / (-p.z * viewScale);
          float contact = 0.;
          for(int i=0;i<12;i++){
            float scale = .105 + float(i)*.073;
            vec2 uv = vUv + dir * reach * scale;
            vec3 q = viewPoint(uv) - p;
            float d2 = dot(q,q) + .00003;
            float facing = max(0., dot(n,q)*inversesqrt(d2) - .095);
            contact += facing * max(0.,1.-d2/(radius*radius*1.7));
            dir = mat2(-.737369,.67549,-.67549,-.737369) * dir;
          }
          color *= 1. - min(.52,contact*.156) * vec3(.87,.96,1.);
        } else {
          dir = mat2(-.8652083,-.50141,.50141,-.8652083) * dir;
        }
        if (reading > .001) {
          if (coc > .05) {
            vec2 disc = min(vec2(6.), vec2(.0067/pixel.y)) * pixel * coc;
            vec3 sum = color;
            float weight = 1.;
            // Reject foreground taps so book edges never bleed into the wall.
            for (int i=0; i<12; ++i) {
              vec2 tap = vUv + disc * dir * sqrt((float(i)+.5)/12.);
              float dz = viewPoint(tap).z - p.z;
              float w = 1. - smoothstep(.14, .64, dz);
              sum += texture2D(source,tap).rgb * w;
              weight += w;
              dir = mat2(-.737369,.67549,-.67549,-.737369) * dir;
            }
            color = mix(color, sum/weight, smoothstep(.05,.44,coc));
          }
          float rim = smoothstep(1.75,4.0,length(local.xz * vec2(.94,1.1)));
          color *= mix(vec3(1.035,1.027,1.022),vec3(.76,.81,.88),rim*reading);
          vec3 lamp = local - vec3(-3.03,.77,-1.57);
          color += vec3(.25,.125,.031) * exp(-1.9*dot(lamp,lamp))*reading;
        }
        color *= 1.04 - .18*dot(vUv-.5,vUv-.5);
        gl_FragColor = vec4(color,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor.rgb += (seed - .5)*.012;
      }
    `,
  });
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(2,2),material);
  screen.frustumCulled = false;
  scene.add(screen);
  let ready = false;
  let failed = false;
  function render(world, lens, reading = 0) {
    if (failed) return renderer.render(world,lens);
    renderer.getDrawingBufferSize(size);
    if (target.width !== size.x || target.height !== size.y) {
      target.setSize(size.x, size.y);
      ready = false;
    }
    const m = lens.projectionMatrix.elements;
    viewScale.set(2/m[0], 2/m[5]);
    offset.set(.5 - .5*m[8], .5 - .5*m[9]);
    pixel.set(1/size.x,1/size.y);
    material.uniforms.nearPlane.value = lens.near;
    material.uniforms.farPlane.value = lens.far;
    renderer.setRenderTarget(target);
    if (!ready && gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE) {
      failed = true;
      renderer.setRenderTarget(null);
      target.dispose();
      return renderer.render(world,lens);
    }
    ready = true;
    try { renderer.render(world,lens); }
    finally { renderer.setRenderTarget(null); }
    material.uniforms.toWorld.value.copy(lens.matrixWorld);
    material.uniforms.reading.value = reading;
    renderer.render(scene,camera);
  }
  // Compile the linear offscreen variant used by the contact pass. The
  // renderer binds the programs synchronously, then polls readiness.
  function compile(page, lens, world) {
    const previous = renderer.getRenderTarget();
    try {
      if (!failed) renderer.setRenderTarget(target);
      return renderer.compileAsync(page, lens, world);
    } finally { renderer.setRenderTarget(previous); }
  }
  return {render,compile,dispose(){target.dispose();screen.geometry.dispose();material.dispose();}};
}

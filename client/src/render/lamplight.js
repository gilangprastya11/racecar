// Street lamps and signs light every car and wall they reach, without a real light for each of them.
import * as THREE from 'three';
import { beamLight, CONES, GLOWS } from './beams.js';

const C = THREE.ShaderChunk;
C.lights_pars_begin += /* glsl */ `
  #if defined(USE_FOG) && !defined(NO_LAMPLIGHT)
    uniform vec4 coneAt[${CONES}], coneWay[${CONES}], coneColor[${CONES}], glowAt[${GLOWS}], glowColor[${GLOWS}]; uniform float beamsOn[1];
  #endif`;
C.lights_fragment_end += /* glsl */ `
  #if defined(USE_FOG) && defined(RE_Direct) && !defined(NO_LAMPLIGHT)
    if (beamsOn[0] > 0.5) {
      vec3 spot = cameraPosition + (vec4(vSeen, 0.0) * viewMatrix).xyz; IncidentLight lamp; lamp.visible = true;
      for (int i = 0; i < ${CONES}; i++) {
        if (coneColor[i].a < 0.5) continue;
        vec3 d = spot - coneAt[i].xyz; float len = length(d); if (len > coneAt[i].w * 1.6) continue;
        d /= len; float edge = smoothstep(coneWay[i].w - 0.12, mix(coneWay[i].w, 1.0, 0.5), dot(d, coneWay[i].xyz));
        lamp.direction = (viewMatrix * vec4(-d, 0.0)).xyz;
        lamp.color = coneColor[i].rgb * edge * 3.2 / (1.0 + len * len * 0.03) * smoothstep(coneAt[i].w * 1.6, coneAt[i].w * 0.7, len);
        RE_Direct(lamp, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
      }
      vec3 up1 = (vec4(geometryNormal, 0.0) * viewMatrix).xyz, tinted = vec3(0.0);
      for (int i = 0; i < ${GLOWS}; i++) {
        vec3 d = glowAt[i].xyz - spot; float far2 = dot(d, d) + glowAt[i].w * glowAt[i].w;
        tinted += glowColor[i].rgb * max(dot(d, up1) / sqrt(far2) * 0.6 + 0.4, 0.0) * 9.0 / (far2 + 3.0) * smoothstep(700.0, 200.0, far2);
      }
      reflectedLight.indirectDiffuse += tinted * material.diffuseColor;
    }
  #endif`;
for (const name of ['standard', 'physical'])
  for (const [k, value] of Object.entries(beamLight)) THREE.ShaderLib[name].uniforms[k] = { value };

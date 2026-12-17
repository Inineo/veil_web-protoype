import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import gsap from 'gsap';

function traceHandPath(ctx) {
  ctx.beginPath();
  // Start bottom-left of forearm
  ctx.moveTo(285, 1240);
  // Left forearm curving smoothly to wrist
  ctx.bezierCurveTo(328, 1085, 360, 965, 364, 870);
  // Left palm (pinky side) - slightly fuller palm
  ctx.bezierCurveTo(356, 795, 336, 728, 318, 665);

  // Pinky finger (more natural length & angle, closer to ring finger)
  ctx.bezierCurveTo(265, 608, 212, 548, 178, 502);
  ctx.bezierCurveTo(162, 480, 188, 456, 210, 476);
  ctx.bezierCurveTo(256, 518, 310, 566, 355, 598);

  // Webbing between pinky & ring
  ctx.quadraticCurveTo(368, 604, 370, 588);

  // Ring finger
  ctx.bezierCurveTo(348, 495, 322, 395, 304, 328);
  ctx.bezierCurveTo(298, 298, 338, 286, 352, 314);
  ctx.bezierCurveTo(378, 382, 405, 478, 426, 550);

  // Webbing between ring & middle
  ctx.quadraticCurveTo(436, 560, 446, 548);

  // Middle finger (tallest)
  ctx.bezierCurveTo(450, 440, 456, 318, 460, 240);
  ctx.bezierCurveTo(462, 206, 506, 206, 510, 240);
  ctx.bezierCurveTo(516, 318, 520, 440, 522, 548);

  // Webbing between middle & index
  ctx.quadraticCurveTo(532, 560, 544, 548);

  // Index finger
  ctx.bezierCurveTo(572, 462, 604, 365, 626, 300);
  ctx.bezierCurveTo(638, 270, 678, 282, 670, 314);
  ctx.bezierCurveTo(648, 388, 622, 488, 602, 578);

  // Webbing between index & thumb (natural saddle curve)
  ctx.bezierCurveTo(616, 635, 636, 695, 676, 704);
  ctx.bezierCurveTo(702, 710, 728, 688, 752, 654);

  // Thumb (closer & more balanced proportion)
  ctx.bezierCurveTo(776, 622, 804, 594, 836, 584);
  ctx.bezierCurveTo(866, 574, 886, 600, 868, 628);
  ctx.bezierCurveTo(846, 660, 824, 695, 798, 732);

  // Outer thumb & thenar eminence curving down to wrist
  ctx.bezierCurveTo(768, 778, 724, 822, 674, 872);
  ctx.bezierCurveTo(638, 908, 614, 960, 596, 1025);
  ctx.bezierCurveTo(578, 1090, 564, 1158, 550, 1240);

  ctx.closePath();
}

function renderBlurredMask(width, height, blurPx, drawFn) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, width, height);
  ctx.save();
  if (blurPx > 0) {
    ctx.filter = `blur(${blurPx}px)`;
  }
  ctx.scale(width / 1000, height / 1200);
  drawFn(ctx);
  ctx.restore();
  return ctx.getImageData(0, 0, width, height).data;
}

/**
 * Packs 3 true Gaussian blur levels + anatomical contact map into RGBA channels:
 * - R: sharp contact (4px blur)
 * - G: medium diffusion (22px blur)
 * - B: heavy frosted mist (56px blur)
 * - A: contact pressure map (fingertips & lower palm heel = 1.0, forearm = 0.0)
 */
function createHandTexture() {
  const width = 512;
  const height = 640;

  const drawSolidHand = (ctx) => {
    traceHandPath(ctx);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
  };

  // Sharp, medium, and heavy Gaussian blurs (restoring dreamy zoom-in blur transition)
  const sharpData = renderBlurredMask(width, height, 2.5, drawSolidHand);
  const medData = renderBlurredMask(width, height, 14, drawSolidHand);
  const heavyData = renderBlurredMask(width, height, 28, drawSolidHand);

  // Contact map: fingertips + outer thumb + heel of palm press closest to glass
  const contactData = renderBlurredMask(width, height, 22, (ctx) => {
    const spots = [
      // Pinky, ring, middle, index, thumb tips
      [192, 488, 56, 1.0],
      [325, 310, 58, 1.0],
      [485, 230, 62, 1.0],
      [648, 300, 60, 1.0],
      [848, 602, 62, 1.0],
      // Upper & lower heel of palm
      [505, 760, 135, 0.72],
      [470, 625, 115, 0.45],
    ];

    spots.forEach(([cx, cy, r, strength]) => {
      const g = ctx.createRadialGradient(cx, cy, r * 0.1, cx, cy, r);
      g.addColorStop(0, `rgba(255,255,255,${strength})`);
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    });
  });

  const packed = new Uint8Array(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    const idx = i * 4;
    packed[idx] = sharpData[idx + 3];
    packed[idx + 1] = medData[idx + 3];
    packed[idx + 2] = heavyData[idx + 3];
    packed[idx + 3] = contactData[idx + 3];
  }

  const texture = new THREE.DataTexture(packed, width, height, THREE.RGBAFormat);
  texture.flipY = true;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

const vertexShader = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position, 1.0);
  }
`;

const fragmentShader = /* glsl */ `
  precision highp float;

  varying vec2 vUv;

  uniform sampler2D uHandMap;
  uniform vec2 uResolution;
  uniform vec2 uHandOffset;
  uniform float uHandScale;
  uniform float uHandRotation;
  uniform float uZoom;

  vec2 toHandUv(vec2 screenUv, vec2 handAspect) {
    vec2 p = screenUv - vec2(0.5, 0.0);
    p.x *= uResolution.x / uResolution.y;

    p -= uHandOffset;

    float c = cos(uHandRotation);
    float s = sin(uHandRotation);
    vec2 pivot = vec2(0.0, 0.45);
    p -= pivot;
    p = mat2(c, -s, s, c) * p;
    p += pivot;

    p /= uHandScale;

    vec2 uv;
    uv.x = p.x / handAspect.x + 0.5;
    uv.y = p.y / handAspect.y;
    return uv;
  }

  void main() {
    // Slimmer horizontal aspect so the hand and palm aren't wide/fat
    vec2 handAspect = vec2(0.64, 0.96);
    vec2 uv = toHandUv(vUv, handAspect);

    if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) {
      gl_FragColor = vec4(0.0);
      return;
    }

    vec4 data = texture2D(uHandMap, uv);
    float sharpMask = data.r;
    float medMask = data.g;
    float heavyMask = data.b;
    float contact = data.a;

    // Arm naturally recedes backward from the glass toward the bottom
    float armDepth = smoothstep(0.02, 0.52, uv.y);

    // Previous dreamy blur transition on zoom with slightly better visibility at rest
    float proximity = mix(0.28, 0.94, uZoom);
    float localSharpness = clamp(contact * (0.55 + 0.45 * uZoom) + mix(0.08, 0.35, uZoom), 0.0, 1.0);
    localSharpness *= armDepth;

    // Smoothly blend between heavy mist -> medium diffusion -> sharp contact
    float wSharp = smoothstep(0.42, 0.95, localSharpness);
    float wMed = smoothstep(0.08, 0.58, localSharpness) * (1.0 - wSharp);
    float wHeavy = 1.0 - wSharp - wMed;

    float silhouette = sharpMask * wSharp + medMask * wMed + heavyMask * wHeavy;

    // Natural conical fade along the forearm
    float bottomFade = smoothstep(0.02, 0.38, uv.y);
    float alpha = silhouette * mix(0.82, 0.96, uZoom) * mix(0.35, 1.0, bottomFade);

    // Subtle warm skin-shadow tint at the sharpest contact points (like backlit frosted glass)
    vec3 mistColor = vec3(0.11, 0.115, 0.125);
    vec3 contactColor = vec3(0.06, 0.025, 0.02);
    vec3 color = mix(mistColor, contactColor, wSharp * (0.5 + 0.5 * proximity));

    gl_FragColor = vec4(color, alpha);
  }
`;

export default function FrostedHand3D({ onZoomChange }) {
  const mountRef = useRef(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    const renderer = new THREE.WebGLRenderer({
      alpha: true,
      antialias: true,
      powerPreference: 'high-performance',
    });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.appendChild(renderer.domElement);

    const handTexture = createHandTexture();

    const uniforms = {
      uHandMap: { value: handTexture },
      uResolution: { value: new THREE.Vector2(window.innerWidth, window.innerHeight) },
      uHandOffset: { value: new THREE.Vector2(0, -0.06) },
      uHandScale: { value: 1.05 },
      uHandRotation: { value: 0 },
      uZoom: { value: 0 },
    };

    const material = new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader,
      uniforms,
      transparent: true,
      depthWrite: false,
    });

    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
    scene.add(quad);

    const state = {
      targetX: 0,
      targetY: -0.06,
      targetRot: 0,
      proximity: 0,
      isPressed: false,
    };

    let scrollTimeout = null;
    let animFrameId = null;
    const clock = new THREE.Clock();

    const applyProximity = (target, duration = 0.5) => {
      const clamped = Math.max(0, Math.min(1, target));
      onZoomChange?.(clamped, duration);

      gsap.to(state, {
        proximity: clamped,
        duration,
        ease: clamped > 0.5 ? 'power3.out' : 'sine.inOut',
        overwrite: 'auto',
      });
    };

    const handleMouseMove = (e) => {
      const aspect = window.innerWidth / window.innerHeight;
      const normX = e.clientX / window.innerWidth - 0.5;
      const normY = e.clientY / window.innerHeight - 0.5;

      state.targetX = normX * aspect * 0.65;
      state.targetY = normY < -0.15 ? -0.06 - (normY + 0.15) * 0.28 : -0.06;
      state.targetRot = -normX * 0.22;
    };

    const handlePointerDown = (e) => {
      state.isPressed = true;
      clearTimeout(scrollTimeout);
      if (e.clientY < window.innerHeight * 0.35) {
        state.targetY = 0.04;
      }
      applyProximity(1, 0.45);
    };

    const handlePointerUp = () => {
      state.isPressed = false;
      state.targetY = -0.06;
      applyProximity(0, 1.2);
    };

    const handleWheel = () => {
      if (state.proximity < 1) {
        applyProximity(1, 0.45);
      }
      clearTimeout(scrollTimeout);
      scrollTimeout = setTimeout(() => {
        if (!state.isPressed) {
          applyProximity(0, 1.4);
        }
      }, 700);
    };

    const handleResize = () => {
      renderer.setSize(window.innerWidth, window.innerHeight);
      uniforms.uResolution.value.set(window.innerWidth, window.innerHeight);
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
    window.addEventListener('wheel', handleWheel, { passive: true });
    window.addEventListener('resize', handleResize);

    const renderLoop = () => {
      const t = clock.getElapsedTime();

      const tremorX = state.proximity > 0.5 ? (Math.random() - 0.5) * 0.008 : 0;
      const breathingY = Math.sin(t * 1.4) * 0.012;

      uniforms.uHandOffset.value.x +=
        (state.targetX + tremorX - uniforms.uHandOffset.value.x) * 0.12;
      uniforms.uHandOffset.value.y +=
        (state.targetY + breathingY - uniforms.uHandOffset.value.y) * 0.12;
      uniforms.uHandRotation.value +=
        (state.targetRot - uniforms.uHandRotation.value) * 0.1;

      uniforms.uZoom.value = state.proximity;
      uniforms.uHandScale.value = 1.05 + state.proximity * 0.24;

      renderer.render(scene, camera);
      animFrameId = requestAnimationFrame(renderLoop);
    };

    renderLoop();

    return () => {
      cancelAnimationFrame(animFrameId);
      clearTimeout(scrollTimeout);
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
      window.removeEventListener('wheel', handleWheel);
      window.removeEventListener('resize', handleResize);
      handTexture.dispose();
      material.dispose();
      quad.geometry.dispose();
      renderer.dispose();
      if (container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [onZoomChange]);

  return <div ref={mountRef} className="pointer-events-none absolute inset-0" />;
}

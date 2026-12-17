import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import gsap from 'gsap';
import handRefImg from '../assets/hand_ref.png';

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
  drawFn(ctx, width, height);
  ctx.restore();
  return ctx.getImageData(0, 0, width, height).data;
}

/**
 * Packs 3 true Gaussian blur levels from the exact reference silhouette + contact map:
 * - R: sharp contact (2.5px blur)
 * - G: medium diffusion (14px blur)
 * - B: heavy frosted mist (28px blur)
 * - A: contact pressure map (fingertips & palm = 1.0, mid-fingers & forearm = softer)
 */
function createHandTextureFromImage(img) {
  const width = 512;
  const height = 640;

  const drawRefHand = (ctx, w, h) => {
    ctx.drawImage(img, 0, 0, w, h);
  };

  const sharpData = renderBlurredMask(width, height, 2.0, drawRefHand);
  const medData = renderBlurredMask(width, height, 8.0, drawRefHand);
  const heavyData = renderBlurredMask(width, height, 18.0, drawRefHand);

  // Contact map aligned to the exact fingertips & palm of hand_ref.png (in 1000x1200 space)
  const contactData = renderBlurredMask(width, height, 22, (ctx, w, h) => {
    ctx.scale(w / 1000, h / 1200);
    const spots = [
      // Thumb, Index, Middle, Ring, Pinky tips
      [125, 705, 68, 1.0],
      [255, 255, 68, 1.0],
      [435, 145, 70, 1.0],
      [624, 200, 68, 1.0],
      [815, 375, 64, 1.0],
      // Subtle mid-finger presence so fingers aren't overly blurred
      [300, 390, 58, 0.72],
      [455, 310, 60, 0.72],
      [605, 350, 58, 0.72],
      [740, 480, 55, 0.72],
      // Dominant palm & heel of palm
      [510, 680, 185, 0.98],
      [535, 815, 160, 0.88],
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

function createPalmWipeImage(img) {
  const canvas = document.createElement('canvas');
  canvas.width = img.width;
  canvas.height = img.height;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0);

  // Fade the arm out through its silhouette instead of cutting it with a rectangle.
  ctx.globalCompositeOperation = 'destination-in';
  const wristFade = ctx.createLinearGradient(0, img.height * 0.72, 0, img.height * 0.90);
  wristFade.addColorStop(0, 'rgba(0, 0, 0, 1)');
  wristFade.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = wristFade;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.globalCompositeOperation = 'source-over';
  return canvas;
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
  uniform sampler2D uWipeMap;
  uniform float uHasMap;
  uniform vec2 uResolution;
  uniform vec2 uHandOffset;
  uniform float uHandScale;
  uniform float uHandRotation;
  uniform float uZoom;
  uniform float uTime;

  float hash21(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
      mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
      f.y
    );
  }

  vec3 N13(float p) {
    vec3 p3 = fract(vec3(p) * vec3(0.1031, 0.11369, 0.13787));
    p3 += dot(p3, p3.yzx + 19.19);
    return fract(vec3((p3.x + p3.y) * p3.z, (p3.x + p3.z) * p3.y, (p3.y + p3.z) * p3.x));
  }

  float N(float t) {
    return fract(sin(t * 12345.564) * 7658.76);
  }

  float Saw(float b, float t) {
    return smoothstep(0.0, b, t) * smoothstep(1.0, b, t);
  }

  // Returns vec3(refractX, refractY, trailMask) for sliding drops on glass
  vec3 dropLayer(vec2 uv, float t) {
    vec2 UV = uv;
    vec2 a = vec2(6.0, 1.0);
    // One taller vertical cell gives falling drops a longer path before the edge.
    vec2 grid = vec2(a.x * 2.0, a.y);
    vec2 id = floor(uv * grid);

    float colShift = N(id.x);
    uv.y += colShift;
    id = floor(uv * grid);
    vec3 n = N13(id.x * 35.2 + id.y * 2376.1);
    float activeDrop = step(0.62, n.z);

    vec2 st = fract(uv * grid) - vec2(0.5, 0.0);
    float x = n.x - 0.5;
    float y = UV.y * 20.0;
    float wiggle = sin(y + sin(y));
    x += wiggle * (0.5 - abs(x)) * (n.z - 0.5);
    x *= 0.7;

    float heldPhase = fract(t * 0.55 + n.z);
    float heldArrival = smoothstep(0.0, 0.12, heldPhase);
    float heldY = mix(0.62, 0.12, heldArrival);
    float heldFade = smoothstep(0.0, 0.035, heldPhase)
      * (1.0 - smoothstep(0.78, 0.94, heldPhase));
    float continuousMode = step(0.5, n.y);
    float slidePhase = fract(t * 0.9 + n.x);
    float slideY = 0.62 - slidePhase * 0.52;
    float slideFade = smoothstep(0.0, 0.06, slidePhase)
      * (1.0 - smoothstep(0.70, 0.90, slidePhase));
    y = mix(heldY, slideY, continuousMode);
    float motionFade = mix(heldFade, slideFade, continuousMode);
    vec2 p = vec2(x, y);

    float d = length((st - p) * a.yx);
    float mainDrop = smoothstep(0.36, 0.0, d) * activeDrop * motionFade;

    float r = smoothstep(1.0, y, st.y);
    float cd = abs(st.x - x);
    float trail = smoothstep(0.24 * r, 0.13 * r * r, cd);
    float trailFront = smoothstep(-0.02, 0.02, st.y - y);
    trail *= trailFront * r * r * activeDrop * motionFade;

    float droplets = max(mainDrop, trail * 0.65);
    vec2 offs = (st - p) * mainDrop * 2.1 + vec2(st.x - x, 0.0) * trail * 0.5;
    return vec3(offs, droplets);
  }

  // Beads rest on the glass, slide with a short trail, fade, then respawn elsewhere.
  vec3 staticDrops(vec2 uv, float t, float scale, float density) {
    // Use fewer, taller rows so drops can travel farther before reaching a cell edge.
    // The distance correction below keeps the original bead size and shape.
    float verticalScale = scale * 0.32;
    uv *= vec2(scale, verticalScale);
    vec2 id = floor(uv);
    vec2 gv = fract(uv) - 0.5;
    vec3 n0 = N13(id.x * 107.45 + id.y * 3543.654);
    float ti = fract(t * 0.18 + n0.z);
    float cycle = floor(t * 0.18 + n0.z);
    vec3 n = N13(id.x * 107.45 + id.y * 3543.654 + cycle * 31.7);

    // Keep the original, clearly visible bead shape within each glass cell.
    vec2 p = vec2((n.x - 0.5) * 0.54, mix(0.08, 0.28, n.y));
    float slidePhase = clamp((ti - 0.15) / 0.45, 0.0, 1.0);
    float dripProgress = slidePhase * slidePhase;
    // Keep the bead inside its taller row until it fades, avoiding a hard grid cut.
    float dripY = -dripProgress * 0.5;
    float wiggleX = sin(dripProgress * 8.0 + n.x * 6.28) * 0.022 * dripProgress;
    vec2 dropPos = p + vec2(wiggleX, dripY);

    float d = length((gv - dropPos) * vec2(1.0, 0.8 * scale / verticalScale));
    float size = mix(0.07, 0.23, n.z);
    float drop = smoothstep(size, 0.0, d);
    // Fade the bead before the next randomly placed bead appears; static drops have no trail.
    float fade = 1.0 - smoothstep(0.62, 0.78, ti);
    // Alternate active cells to keep beads spaced apart; offset the second layer's pattern.
    float layerOffset = step(16.0, scale);
    float spacingCell = mod(id.x + id.y + layerOffset, 2.0);
    float spacingMask = step(0.5, spacingCell);
    float exists = step(density, fract(n.x * 17.3 + n.y * 11.9))
      * step(0.28, n.z) * spacingMask;
    float mask = drop * fade * exists;
    vec2 offs = (gv - dropPos) * drop * 3.2 * fade * exists;
    return vec3(offs, mask);
  }

  float rainStreaks(vec2 uv, float t) {
    vec2 st = uv;
    st.x += st.y * 0.08;
    st.x *= 160.0;
    float col = floor(st.x);
    vec3 n = N13(col * 91.7);
    float speed = 1.9 + n.x * 1.2;
    float y = fract(st.y * 2.4 + t * speed + n.y);
    float line = smoothstep(0.28, 0.0, abs(fract(st.x) - 0.5)) * smoothstep(0.0, 0.12, y) * smoothstep(0.32, 0.12, y);
    return line * step(0.90, n.z);
  }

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
    vec2 aspectUv = (vUv - 0.5) * vec2(uResolution.x / uResolution.y, 1.0);
    float t = uTime * 0.45;

    // Moving drop layers are active with sparse lane filtering; rain streaks stay paused.
    float dropTime = uTime * 0.18;
    vec3 drops1 = dropLayer(aspectUv * 1.35, dropTime);
    vec3 drops2 = dropLayer(aspectUv * 2.15 + 1.37, dropTime * 1.18);
    // Compensate for the taller rows so the on-screen bead count stays familiar.
    vec3 sDrops1 = staticDrops(aspectUv, t, 12.0, 0.35);
    vec3 sDrops2 = staticDrops(aspectUv + 0.41, t * 0.85, 22.0, 0.50);

    // Smooth rubbed-condensation trail from uWipeMap + fine horizontal wipe streaks
    float rawWipe = texture2D(uWipeMap, vUv).r;
    float rubbed = smoothstep(0.03, 0.72, rawWipe);
    float hStreaks = noise(vec2(vUv.x * 8.0, vUv.y * 34.0));
    float streakPattern = 0.88 + 0.12 * hStreaks;
    float rubPattern = mix(1.0, streakPattern, rubbed);
    float rubbedEffective = clamp(rubbed * rubPattern, 0.0, 1.0);
    float dropStay = 1.0 - rubbedEffective * 0.92;

    // Keep moving drops and resting beads on independent refraction/mask channels.
    vec2 dropLayerRefract = (drops1.xy * 0.95 + drops2.xy * 0.7) * dropStay;
    float dropLayerMask = clamp(drops1.z * 0.9 + drops2.z * 0.65, 0.0, 1.0) * dropStay;
    vec2 staticDropRefract = (sDrops1.xy * 0.65 + sDrops2.xy * 0.45) * dropStay;
    float staticDropMask = clamp(sDrops1.z * 0.5 + sDrops2.z * 0.35, 0.0, 1.0) * dropStay;
    vec2 rainRefract = dropLayerRefract + staticDropRefract;
    float wetMask = clamp(dropLayerMask + staticDropMask, 0.0, 1.0);
    float streak = rainStreaks(aspectUv, uTime * 0.55);

    vec2 handAspect = vec2(0.76, 0.96);
    vec2 uv = toHandUv(vUv, handAspect) + rainRefract * 0.032;

    float handAlpha = 0.0;
    vec3 handColor = vec3(0.055, 0.058, 0.065);

    if (uHasMap > 0.5 && uv.x >= 0.0 && uv.x <= 1.0 && uv.y >= 0.0 && uv.y <= 1.0) {
      vec4 data = texture2D(uHandMap, uv);
      float sharpMask = data.r;
      float medMask = data.g;
      float heavyMask = data.b;
      float contact = data.a;

      // Arm naturally recedes backward from the glass toward the bottom
      float armDepth = smoothstep(0.06, 0.46, uv.y);

      // Wet trails & rubbed path clear condensation blur over the hand (still softly frosted)
      float wetClarity = wetMask * 0.22 + rubbedEffective * 0.62;
      float proximity = mix(0.32, 1.0, uZoom);
      float localSharpness = clamp(contact * (0.55 + 0.45 * uZoom) + mix(0.10, 0.42, uZoom) + wetClarity, 0.0, 1.0);
      localSharpness *= armDepth;

      // Smoothly blend between heavy mist -> medium diffusion -> sharp contact
      float wSharp = smoothstep(0.38, 0.88, localSharpness);
      float wMed = smoothstep(0.08, 0.54, localSharpness) * (1.0 - wSharp);
      float wHeavy = 1.0 - wSharp - wMed;

      float silhouette = sharpMask * wSharp + medMask * wMed + heavyMask * wHeavy;

      // Natural conical fade along the lower wrist/forearm reaching 0.0 cleanly before texture edge
      float bottomFade = smoothstep(0.04, 0.28, uv.y);
      handAlpha = silhouette * mix(0.84, 1.0, uZoom) * bottomFade;

      // Deep, near-black shadow at contact points so it feels pressed against the glass
      vec3 mistColor = vec3(0.055, 0.058, 0.065);
      vec3 contactColor = vec3(0.008, 0.006, 0.008);
      handColor = mix(mistColor, contactColor, clamp(wSharp * 0.85 + proximity * 0.35, 0.0, 1.0));
    }

    // Visible water bead lensing & specular glint + cool condensation mist cleared where rubbed
    float staticDropEdge = smoothstep(0.002, 0.035, length(staticDropRefract));
    float staticDropGlint = smoothstep(0.001, 0.024, staticDropRefract.y) * staticDropEdge;
    float staticDropShadow = smoothstep(0.001, 0.024, -staticDropRefract.y) * staticDropEdge;
    float dropLayerEdge = smoothstep(0.01, 0.10, length(dropLayerRefract));
    float dropLayerGlint = smoothstep(0.006, 0.06, dropLayerRefract.y) * dropLayerEdge;
    float dropLayerShadow = smoothstep(0.006, 0.06, -dropLayerRefract.y) * dropLayerEdge;

    // Cool translucent condensation mist on the glass that clears away with horizontal streaks where rubbed
    float mistFilm = 0.22 * (1.0 - rubbedEffective * 0.99);

    vec3 glassColor = handColor;
    float glassAlpha = handAlpha;

    float dropGlint = max(staticDropGlint, dropLayerGlint);
    vec3 dropletTone = mix(vec3(0.09, 0.11, 0.14), vec3(1.0, 1.0, 1.0), max(dropGlint, streak));
    float staticDropAlpha = staticDropShadow * 0.42 + staticDropGlint * 0.72 + staticDropMask * 0.42;
    float dropLayerAlpha = dropLayerShadow * 0.34 + dropLayerGlint * 0.56 + dropLayerMask * 0.12;
    float dropletAlpha = staticDropAlpha + dropLayerAlpha + streak * 0.12;

    vec3 finalColor = mix(glassColor, dropletTone, clamp(dropletAlpha * (1.0 - handAlpha * 0.3), 0.0, 1.0));
    finalColor = mix(finalColor, vec3(0.84, 0.87, 0.90), mistFilm * (1.0 - handAlpha * 0.85));
    float finalAlpha = clamp(glassAlpha + dropletAlpha * (1.0 - glassAlpha * 0.4) + mistFilm * (1.0 - glassAlpha * 0.85), 0.0, 1.0);

    gl_FragColor = vec4(finalColor, finalAlpha);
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

    // Offscreen wipe/drip canvas (256px tall for smooth gradients without quantization)
    const wipeCanvas = document.createElement('canvas');
    wipeCanvas.height = 256;
    wipeCanvas.width = Math.max(256, Math.round(256 * (window.innerWidth / window.innerHeight)));
    const wipeCtx = wipeCanvas.getContext('2d');
    wipeCtx.fillStyle = '#000000';
    wipeCtx.fillRect(0, 0, wipeCanvas.width, wipeCanvas.height);

    const wipeTexture = new THREE.CanvasTexture(wipeCanvas);
    wipeTexture.minFilter = THREE.LinearFilter;
    wipeTexture.magFilter = THREE.LinearFilter;

    const uniforms = {
      uHandMap: { value: null },
      uWipeMap: { value: wipeTexture },
      uHasMap: { value: 0 },
      uResolution: { value: new THREE.Vector2(window.innerWidth, window.innerHeight) },
      uHandOffset: { value: new THREE.Vector2(0, -0.06) },
      uHandScale: { value: 1.05 },
      uHandRotation: { value: 0 },
      uZoom: { value: 0 },
      uTime: { value: 0 },
    };

    let handTexture = null;
    let palmWipeImage = null;
    const pageRoot = container.closest('.veil-page');
    const handTextEntries = [];
    let handMaskSvg = null;
    let isDisposed = false;
    const img = new Image();
    img.src = handRefImg;
    img.onload = () => {
      if (isDisposed) return;
      handTexture = createHandTextureFromImage(img);
      palmWipeImage = createPalmWipeImage(img);
      if (pageRoot) {
        const svgNS = 'http://www.w3.org/2000/svg';
        const defs = document.createElementNS(svgNS, 'svg');
        defs.setAttribute('aria-hidden', 'true');
        Object.assign(defs.style, {
          position: 'fixed',
          left: '0',
          top: '0',
          width: '1px',
          height: '1px',
          overflow: 'hidden',
          pointerEvents: 'none',
        });
        const defsNode = document.createElementNS(svgNS, 'defs');
        const maskImageUrl = palmWipeImage.toDataURL();

        pageRoot.querySelectorAll('[data-hand-text]').forEach((node, index) => {
          const mask = document.createElementNS(svgNS, 'mask');
          const maskId = `veil-hand-text-mask-${index}`;
          mask.setAttribute('id', maskId);
          mask.setAttribute('maskUnits', 'userSpaceOnUse');
          mask.setAttribute('maskContentUnits', 'userSpaceOnUse');
          mask.setAttribute('mask-type', 'alpha');

          const image = document.createElementNS(svgNS, 'image');
          image.setAttribute('href', maskImageUrl);
          image.setAttribute('preserveAspectRatio', 'none');
          mask.appendChild(image);
          defsNode.appendChild(mask);
          handTextEntries.push({ node, mask, image, maskId });
          node.style.setProperty('--hand-silhouette-mask', `url(#${maskId})`);
        });

        defs.appendChild(defsNode);
        pageRoot.appendChild(defs);
        handMaskSvg = defs;
      }
      uniforms.uHandMap.value = handTexture;
      uniforms.uHasMap.value = 1;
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
    let frameCount = 0;
    let prevOffsetX = 0;
    let prevOffsetY = -0.06;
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
      wipeCanvas.width = Math.max(256, Math.round(256 * (window.innerWidth / window.innerHeight)));
      wipeCtx.fillStyle = '#000000';
      wipeCtx.fillRect(0, 0, wipeCanvas.width, wipeCanvas.height);
      wipeTexture.needsUpdate = true;
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
    window.addEventListener('wheel', handleWheel, { passive: true });
    window.addEventListener('resize', handleResize);

    const renderLoop = () => {
      const t = clock.getElapsedTime();
      uniforms.uTime.value = t;

      const tremorX = state.proximity > 0.5 ? (Math.random() - 0.5) * 0.008 : 0;
      const breathingY = Math.sin(t * 1.4) * 0.012;

      uniforms.uHandOffset.value.x +=
        (state.targetX + tremorX - uniforms.uHandOffset.value.x) * 0.085;
      uniforms.uHandOffset.value.y +=
        (state.targetY + breathingY - uniforms.uHandOffset.value.y) * 0.085;
      uniforms.uHandRotation.value +=
        (state.targetRot - uniforms.uHandRotation.value) * 0.075;

      uniforms.uZoom.value = state.proximity;
      uniforms.uHandScale.value = 0.96 + state.proximity * 0.14;

      // Track the shader hand silhouette as an SVG alpha mask for the white text overlay.
      if (handTextEntries.length > 0) {
        const viewportHeight = window.innerHeight;
        const handWidth = 0.76 * viewportHeight * uniforms.uHandScale.value;
        const handHeight = 0.96 * viewportHeight * uniforms.uHandScale.value;
        const handLeft = window.innerWidth * 0.5
          + uniforms.uHandOffset.value.x * viewportHeight - handWidth * 0.5;
        const handTop = viewportHeight * (1 - uniforms.uHandOffset.value.y - 0.96 * uniforms.uHandScale.value);
        const pivotX = window.innerWidth * 0.5 + uniforms.uHandOffset.value.x * viewportHeight;
        const pivotY = viewportHeight * (1 - uniforms.uHandOffset.value.y - 0.45);
        const rotation = (-uniforms.uHandRotation.value * 180) / Math.PI;

        handTextEntries.forEach(({ node, mask, image }) => {
          const rect = node.getBoundingClientRect();
          mask.setAttribute('x', '0');
          mask.setAttribute('y', '0');
          mask.setAttribute('width', `${rect.width}`);
          mask.setAttribute('height', `${rect.height}`);
          image.setAttribute('x', `${handLeft - rect.left}`);
          image.setAttribute('y', `${handTop - rect.top}`);
          image.setAttribute('width', `${handWidth}`);
          image.setAttribute('height', `${handHeight}`);
          image.setAttribute(
            'transform',
            `rotate(${rotation} ${pivotX - rect.left} ${pivotY - rect.top})`
          );
        });
      }

      // Slowly re-condense rubbed mist without dropping downward (step every 4 frames avoids 8-bit stuck quantization)
      frameCount += 1;
      if (frameCount % 4 === 0) {
        wipeCtx.globalCompositeOperation = 'source-over';
        wipeCtx.fillStyle = 'rgba(0, 0, 0, 0.02)';
        wipeCtx.fillRect(0, 0, wipeCanvas.width, wipeCanvas.height);
      }

      // Stamp hand-matched silhouette + horizontal drag streaks onto condensation map when pressing/moving
      if (state.proximity > 0.25 && uniforms.uHasMap.value > 0.5 && palmWipeImage) {
        const ch = wipeCanvas.height;
        const cw = wipeCanvas.width;
        const handW = 0.72 * ch;
        const handH = 0.91 * ch;
        const pivotY = -0.45 * ch;

        const currX = cw * 0.5 + uniforms.uHandOffset.value.x * ch;
        const currY = ch - uniforms.uHandOffset.value.y * ch;
        const dx = (uniforms.uHandOffset.value.x - prevOffsetX) * ch;
        const dy = (uniforms.uHandOffset.value.y - prevOffsetY) * ch;

        wipeCtx.save();
        wipeCtx.globalAlpha = Math.min(0.45, state.proximity * 0.34);
        wipeCtx.filter = 'blur(2px)';
        wipeCtx.translate(currX, currY);
        wipeCtx.translate(0, pivotY);
        wipeCtx.rotate(-uniforms.uHandRotation.value);
        wipeCtx.translate(0, -pivotY);
        wipeCtx.scale(uniforms.uHandScale.value, uniforms.uHandScale.value);
        wipeCtx.drawImage(palmWipeImage, -handW * 0.5, -handH, handW, handH);

        // Draw subtle horizontal wipe streaks along finger/palm tracks when dragged horizontally
        if (Math.abs(dx) > 0.35 || Math.abs(dy) > 0.35) {
          const streakOffsets = [
            [-0.25, -0.78, 0.95],
            [0.12, -0.82, 0.72],
            [0.0, -0.52, 0.5],
          ];
          wipeCtx.filter = 'blur(0.8px)';
          wipeCtx.globalAlpha = Math.min(0.8, state.proximity * 0.8);
          wipeCtx.lineWidth = 0.8;
          wipeCtx.lineCap = 'round';
          streakOffsets.forEach(([ox, oy, opacity]) => {
            const sx = ox * handW;
            const sy = oy * handH;
            wipeCtx.strokeStyle = `rgba(255, 255, 255, ${Math.min(0.65, state.proximity * opacity * 0.72).toFixed(2)})`;
            wipeCtx.beginPath();
            wipeCtx.moveTo(sx - dx * 1.8, sy + dy * 0.45);
            wipeCtx.lineTo(sx, sy);
            wipeCtx.stroke();
          });
        }
        wipeCtx.restore();
      }
      prevOffsetX = uniforms.uHandOffset.value.x;
      prevOffsetY = uniforms.uHandOffset.value.y;
      wipeTexture.needsUpdate = true;

      renderer.render(scene, camera);
      animFrameId = requestAnimationFrame(renderLoop);
    };

    renderLoop();

    return () => {
      isDisposed = true;
      cancelAnimationFrame(animFrameId);
      clearTimeout(scrollTimeout);
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
      window.removeEventListener('wheel', handleWheel);
      window.removeEventListener('resize', handleResize);
      handMaskSvg?.remove();
      if (handTexture) handTexture.dispose();
      wipeTexture.dispose();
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

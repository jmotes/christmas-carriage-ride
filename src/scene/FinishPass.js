import * as THREE from 'three';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { uniforms } from '../core/uniforms.js';
import {
  CONTACT_SHADING_GLSL,
  FILM_GRADE_GLSL,
  FULLSCREEN_VERTEX_GLSL,
  HAZE_GLSL,
  SHADING_BLUR_GLSL,
} from './finishGlsl.js';

const BLOOM_STRENGTH = 0.34;
const BLOOM_RADIUS = 0.72;
// Brightness above which things glow.
const BLOOM_THRESHOLD = 0.9;
const EXPOSURE = 2.2;

// Real sizes are set by `resize`.
const makeTarget = (options) =>
  new THREE.WebGLRenderTarget(4, 4, {
    type: THREE.HalfFloatType,
    depthBuffer: false,
    ...options,
  });

const fullscreenMaterial = (fragmentShader, materialUniforms) =>
  new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: materialUniforms,
    vertexShader: FULLSCREEN_VERTEX_GLSL,
    fragmentShader,
  });

/**
 * Draws the scene and finishes the picture: contact shading, haze, bloom and film grade.
 * `samples` is the number of antialiasing samples; `ao` turns the contact shading on.
 */
export class FinishPass {
  constructor(renderer, { samples = 4, ao = true } = {}) {
    this.renderer = renderer;
    this.hasContactShading = ao;

    this.sceneTarget = makeTarget({ depthBuffer: true, samples });
    this.sceneTarget.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
    this.shadingTarget = makeTarget({ type: THREE.UnsignedByteType });
    this.shadingScratchTarget = makeTarget({ type: THREE.UnsignedByteType });
    this.hazeTarget = makeTarget();

    this.screenCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.screen = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
    this.screen.frustumCulled = false;

    this.bloom = new UnrealBloomPass(
      new THREE.Vector2(4, 4),
      BLOOM_STRENGTH,
      BLOOM_RADIUS,
      BLOOM_THRESHOLD,
    );
    this.bloom.renderToScreen = false;
    this.makeMaterials();
  }

  makeMaterials() {
    // Shared by the two passes that read depth
    this.depthUniforms = {
      depthMap: { value: this.sceneTarget.depthTexture },
      inverseProjection: { value: new THREE.Matrix4() },
      pixelSize: { value: new THREE.Vector2() },
    };
    this.contactShading = fullscreenMaterial(CONTACT_SHADING_GLSL, {
      ...this.depthUniforms,
      projectionScale: { value: 1 },
    });
    this.shadingBlur = fullscreenMaterial(SHADING_BLUR_GLSL, {
      shading: { value: null },
      pixelStep: { value: new THREE.Vector2() },
    });
    this.haze = fullscreenMaterial(HAZE_GLSL, {
      ...this.depthUniforms,
      picture: { value: this.sceneTarget.texture },
      shading: { value: this.shadingTarget.texture },
      cameraToWorld: { value: new THREE.Matrix4() },
    });
    this.filmGrade = fullscreenMaterial(FILM_GRADE_GLSL, {
      picture: { value: this.hazeTarget.texture },
      time: uniforms.time,
      aspect: { value: 1 },
      exposure: { value: EXPOSURE },
    });
  }

  resize(width, height, pixelRatio) {
    const pixelWidth = Math.round(width * pixelRatio);
    const pixelHeight = Math.round(height * pixelRatio);
    this.sceneTarget.setSize(pixelWidth, pixelHeight);
    this.hazeTarget.setSize(pixelWidth, pixelHeight);
    // Contact shading is soft, so half size is enough
    this.shadingTarget.setSize(pixelWidth >> 1, pixelHeight >> 1);
    this.shadingScratchTarget.setSize(pixelWidth >> 1, pixelHeight >> 1);
    this.bloom.setSize(pixelWidth, pixelHeight);
    this.depthUniforms.pixelSize.value.set(1 / pixelWidth, 1 / pixelHeight);
    this.filmGrade.uniforms.aspect.value = width / height;
  }

  /**
   * Draws one frame to the screen.
   */
  render(scene, camera) {
    const { renderer } = this;
    renderer.setRenderTarget(this.sceneTarget);
    renderer.render(scene, camera);

    this.depthUniforms.inverseProjection.value.copy(camera.projectionMatrixInverse);
    this.contactShading.uniforms.projectionScale.value = camera.projectionMatrix.elements[5] * 0.5;
    this.haze.uniforms.cameraToWorld.value.copy(camera.matrixWorld);

    // The passes below have no use for shadows
    const { autoUpdate } = renderer.shadowMap;
    renderer.shadowMap.autoUpdate = false;
    if (this.hasContactShading) {
      this.drawPass(this.contactShading, this.shadingTarget);
      this.blurShading(this.shadingTarget, this.shadingScratchTarget, 1, 0);
      this.blurShading(this.shadingScratchTarget, this.shadingTarget, 0, 1);
    } else {
      this.clearShading();
    }
    this.drawPass(this.haze, this.hazeTarget);
    this.bloom.render(renderer, null, this.hazeTarget, 0, false);
    this.drawPass(this.filmGrade, null);
    renderer.shadowMap.autoUpdate = autoUpdate;
  }

  // Draws one material over the whole target, or the screen when `target` is null.
  drawPass(material, target) {
    this.screen.material = material;
    this.renderer.setRenderTarget(target);
    this.renderer.render(this.screen, this.screenCamera);
  }

  blurShading(from, to, stepX, stepY) {
    const { shading, pixelStep } = this.shadingBlur.uniforms;
    shading.value = from.texture;
    pixelStep.value.set(stepX / this.shadingTarget.width, stepY / this.shadingTarget.height);
    this.drawPass(this.shadingBlur, to);
  }

  // White means no shading anywhere.
  clearShading() {
    this.renderer.setRenderTarget(this.shadingTarget);
    this.renderer.setClearColor(0xffffff, 1);
    this.renderer.clear();
    this.renderer.setClearColor(0, 1);
  }
}
